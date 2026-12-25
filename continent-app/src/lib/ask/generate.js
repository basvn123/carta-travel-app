/*
 * Ask Viantra, stage 5: the written answer (T556). One door, two open-model
 * back ends, taken in this order:
 *
 *   1. on device   the traveller's own browser (WebGPU, lib/ask/onDevice.js,
 *                  T557), once they switched it on and the model is ready:
 *                  private, no quota, works offline
 *   2. Workers AI  /api/ask/answer, an open model on Viantra's Cloudflare
 *                  account inside the free daily Neurons
 *
 * Either way the text streams through verify.js: a sentence shows only once
 * it is finished and passes the check, and the whole answer is withdrawn
 * when too much of it fails. When neither back end can write (off, capped,
 * offline) the facts answer simply stays; the reason is returned so the
 * panel can say it in one line.
 *
 *   writeAnswer(pack, { knownPlaces, cards, type, onSentence, signal, onDevice, token })
 *   token: () => the signed-in traveller's access token or null, asked for only
 *   when the guests' share of the day is used up.
 *   cards (T1101, E6): the cards on screen, [{id, city}] in order. A sentence
 *   naming a place without a card, or a figure from another place's note, is
 *   dropped; a text that reorders a ranking is withdrawn (agree.js).
 *   steady: onSentence fires only for a sentence that stays, and an answer that
 *   goes wrong half way keeps what was shown (release.js, flag ask-stream).
 *     -> { state: 'done'|'partial'|'withdrawn'|'cap'|'off'|'error'|'aborted',
 *          sentences, backend, cached, leftOut, why, firstMs }
 *   why: the checkers' reasons for what was left out, for the counters
 *   (lib/ai/quality.js takes the word before the colon and nothing else).
 */
import { systemPrompt, userPrompt, wirePack } from './context.js';
import { isOn } from '../flags.js';
import { splitSentences, makeChecker, WITHDRAW, ASK_CITED_NOTES_LIVE } from './verify.js';
import { makeAgreement } from './agree.js';
import { createRelease } from './release.js';

const ENDPOINT = '/api/ask/answer';
/** Waiting longer than this for the first piece gives up on the server. */
export const FIRST_TOKEN_MS = 12000;

/**
 * One request for the written answer. It carries no account. Only when the
 * server says the guests' share or this address's share of the day is used up
 * (`guests`, `visitor`) does a signed-in traveller's token go along, once, so
 * an account and a Pass still get their answer. `check` asks for the bot
 * check, off today.
 */
async function askServer(pack, signal, token) {
  const post = (extra = {}) => fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...extra },
    body: JSON.stringify(wirePack(pack)),
    signal,
  });
  const reasonOf = async (res) => {
    try { return JSON.parse((await res.text()).split('data:')[1] || '{}').reason || 'error'; } catch { return 'error'; }
  };
  const extra = {};
  let proved = false;
  let res = await post();
  // At most one retry for each of the two reasons.
  for (let i = 0; i < 2 && (!res.ok || !res.body); i++) {
    const reason = await reasonOf(res);
    // Off, no account travels at all (flag ask-share, docs/owner/ai.md AI-14).
    if ((reason === 'guests' || reason === 'visitor') && !extra.authorization && isOn('ask-share')) {
      const jwt = await Promise.resolve(token?.()).catch(() => null);
      if (!jwt) return { res, reason };
      extra.authorization = `Bearer ${jwt}`;
      // The check's token works once; from here its cookie speaks for it.
      delete extra['x-bot-check'];
    } else if (reason === 'check' && !proved) {
      proved = true;
      const got = await import('./botCheck.js').then((m) => m.botToken()).catch(() => null);
      if (!got) return { res, reason };
      extra['x-bot-check'] = got;
    } else return { res, reason };
    res = await post(extra);
  }
  return { res, reason: res.ok && res.body ? null : await reasonOf(res) };
}

async function* serverStream(pack, signal, token) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FIRST_TOKEN_MS);
  const stop = () => ctl.abort();
  signal?.addEventListener('abort', stop);
  let res;
  let reason;
  try {
    ({ res, reason } = await askServer(pack, ctl.signal, token));
  } catch {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    throw Object.assign(new Error('offline'), { reason: signal?.aborted ? 'aborted' : 'error' });
  }
  if (reason) {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    // The day's words are used up, whoever's share it was: the panel says it one way.
    const said = { nocap: 'off', guests: 'cap', visitor: 'cap' }[reason] || reason;
    throw Object.assign(new Error(reason), { reason: said });
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let first = true;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (first) { clearTimeout(timer); first = false; }
      buf += dec.decode(value, { stream: true });
      const events = buf.split('\n\n');
      buf = events.pop();
      for (const ev of events) {
        const data = ev.split('\n').find((l) => l.startsWith('data:'));
        if (!data) continue;
        if (ev.startsWith('event: done')) { yield { done: true, meta: JSON.parse(data.slice(5)) }; continue; }
        if (ev.startsWith('event: error')) throw Object.assign(new Error('stream'), { reason: 'error' });
        try {
          const t = JSON.parse(data.slice(5)).t;
          // Never `|| ''`: a piece of 0 is a digit, not nothing.
          yield { t: t == null ? '' : String(t) };
        } catch { /* a torn event */ }
      }
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/** Write, check and stream one answer. Never throws. */
export async function writeAnswer(pack, { knownPlaces = [], onSentence = () => {}, signal, onDevice = null, cards = null, type = null, token = null, steady = false } = {}) {
  const t0 = Date.now();
  const check0 = makeChecker(pack, knownPlaces, { citedNotes: ASK_CITED_NOTES_LIVE });
  const agree = cards ? makeAgreement(pack, cards, knownPlaces) : null;
  const check = (sent) => {
    const r = check0(sent);
    if (!r.ok || !agree) return r;
    const a = agree.sentence(sent);
    return a.ok ? r : { ...r, ok: false, why: a.why };
  };
  let text = '';
  let shown = 0;
  let firstMs = null;
  let torn = false;
  let ended = false;
  const sentences = [];
  const failed = [];
  const release = steady ? createRelease({ order: agree ? (list) => agree.order(list, type) : undefined }) : null;
  let backend = null;
  let cached = false;
  const show = (s) => {
    firstMs ??= Date.now() - t0;
    sentences.push(s);
    onSentence(s, sentences.length - 1);
  };
  const feed = (piece, final = false) => {
    text += piece;
    const { sentences: done } = splitSentences(text, final);
    for (; shown < done.length; shown++) {
      const s = check(done[shown]);
      if (!s.ok) failed.push(s);
      if (release) release.push(s).forEach(show);
      else if (s.ok) show(s);
    }
  };
  try {
    if (onDevice?.isReady?.()) {
      backend = 'device';
      await onDevice.generate({ system: systemPrompt(pack.lang, pack.style), user: userPrompt(pack), onToken: feed, signal });
    } else {
      backend = 'server';
      for await (const ev of serverStream(pack, signal, token)) {
        if (ev.done) { cached = !!ev.meta?.cached; torn = !!ev.meta?.cut; ended = true; break; }
        feed(ev.t);
      }
      // A line that closes without saying it is done stopped somewhere in the middle.
      if (!ended) torn = true;
    }
  } catch (e) {
    if (signal?.aborted) return { state: 'aborted', sentences, backend, cached };
    if (!sentences.length) return { state: e.reason === 'cap' ? 'cap' : e.reason === 'off' ? 'off' : 'error', sentences, backend, cached };
    torn = true;
  }
  // The last sentence may end without a mark; close it and check it too. Not
  // when the line broke: half a sentence can end in half a figure ("from 8").
  if (!torn) feed(/[.!?]\s*(\[\d+\]\s*)*$/.test(text.trim()) ? '' : '.', true);
  const why = failed.flatMap((s) => s.why);
  if (release) {
    const end = release.end();
    end.released.forEach(show);
    return { state: end.state, sentences, backend, cached, failed, leftOut: end.leftOut, why: end.why, reordered: end.why.includes('reordered'), firstMs };
  }
  const withdrawn = !sentences.length || failed.length / shown > WITHDRAW;
  const reordered = !!agree && !agree.order(sentences, type);
  if (withdrawn || reordered) {
    return { state: 'withdrawn', sentences: [], backend, cached, failed, reordered, leftOut: shown, why: reordered ? [...why, 'reordered'] : why, firstMs };
  }
  return { state: 'done', sentences, backend, cached, leftOut: failed.length, why, firstMs };
}

/*
 * The add row (K1 trip overview, phase 3; comp v2 section 5, direction A
 * "hold to talk, right on the card", the owner's pick on 2026-12-10): Add a
 * cost with its plus on one line, then a round mic and a round camera, no
 * words under them. It stands on My trips' live trip card and pinned on the
 * trip's Costs tab, the same row in both.
 *
 *   plus     onAdd(): the add sheet
 *   mic      hold to talk. Speech starts inside the pointerdown itself: iOS
 *            Safari refuses a start from an effect (analysis.md point 3).
 *            While held, the row is a terracotta pill with a live wave (it
 *            grows when the recogniser hears sound) and a cream mic under the
 *            thumb; the words float above with the parsed chips (amount,
 *            kind, who paid). Slide left to cancel. Let go: what was
 *            understood, with Change and Save. A quick tap says to hold.
 *            Nothing heard, a blocked mic, Dictation off, no microphone, no
 *            connection: a short notice above the row, and the mic pulses
 *            once. A browser without speech shows no mic.
 *   camera   the camera opens inside the tap (capture="environment"); the
 *            receipt is read on the phone (ocr.js), then a sheet shows the
 *            total, the kind and the place to confirm: Again, or Save.
 *
 *   people            the trip's people (useTripCosts'), for who paid
 *   onSave(draft)     keep it: the trip's Costs saves it and shows it on top
 *   onEdit(draft, heard)  finish it in the add sheet (Change, Type it)
 *   className, style, testId, data-*   the row's place (the card's slot, the tab's pin)
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../../i18n/index.jsx';
import { Button } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { haptic } from '../../../lib/haptics.js';
import { tokenMs } from '../../../lib/motion.js';
import { ME } from '../../../lib/spend/model.js';
import { parseSpeech, parseReceipt } from '../../../lib/spend/parse.js';
import { Sheet } from './SpendSheets.jsx';
import { CamGlyph, CheckGlyph, MicGlyph } from './icons.jsx';
import { formatIn, personName } from './parts.jsx';
import { newDraft, speechDraft, withAmount } from './drafts.js';
import { speechRecognition, speechNoticeSeen, markSpeechNoticeSeen, listen, speechErrKind, troubleKeys } from './device.js';
import { putReceipt, reencode } from './receiptStore.js';
import '../../../styles/72-spend.css';
import '../../../styles/73-costs.css';
import '../../../styles/75-add-row.css';

// Shorter than this between press and release is a tap: it says to hold.
const TAP_MS = 280;
// A slide this far left arms the cancel.
const CANCEL_PX = 72;
// After the release the recogniser sends its last words; past this it is over.
const END_WAIT_MS = 5000;
// The wave's bars: their resting heights (percent), drawn once.
const BARS = [96, 70, 30, 44, 18, 62, 70, 40, 70, 24, 62, 24, 36, 18, 50, 44, 82, 24, 44, 30, 66, 30];
// Notices that stay until closed (the reader acts on them); the rest go by themselves.
const STAYS = new Set(['blocked', 'dictation', 'privacy']);

export function AddRow({ people = [], onAdd, onSave, onEdit, className = '', style, testId, ...rest }) {
  const { t, lang } = useI18n();
  const hasMic = !!speechRecognition();
  const [voice, setVoice] = useState(null); // { phase: 'hold' | 'wait' | 'done' | 'which', text, loud, cancel, draft, which }
  const [note, setNote] = useState(null); // { kind, text }
  const [pulse, setPulse] = useState(0);
  const [scan, setScan] = useState(null); // { state: 'reading' | 'done' | 'failed', url, progress, photoId, lines, pick, place, currency, open }
  const rootRef = useRef(null);
  const holdRef = useRef(null);
  const fileRef = useRef(null);
  const rec = useRef(null);
  const hold = useRef(null);
  const used = useRef(false);
  const noteTimer = useRef(0);
  const endTimer = useRef(0);
  const byId = useCallback((id) => people.find((p) => p.id === id), [people]);

  /* ── Notices ── */
  const clearNote = useCallback(() => { clearTimeout(noteTimer.current); setNote(null); }, []);
  const showNote = useCallback((kind, text = '') => {
    clearTimeout(noteTimer.current);
    setNote({ kind, text, n: Date.now() });
    if (kind !== 'privacy') setPulse((n) => n + 1);
    if (!STAYS.has(kind)) noteTimer.current = setTimeout(() => setNote(null), tokenMs('--dur-note', 4000));
  }, []);
  useEffect(() => () => {
    clearTimeout(noteTimer.current);
    clearTimeout(endTimer.current);
    if (hold.current) hold.current.dead = true;
    hold.current = null;
    rec.current?.abort();
  }, []);

  /* ── Hold to talk ── */
  const stopRec = (how) => {
    const r = rec.current;
    rec.current = null;
    if (r) r[how]();
  };
  // What the recogniser gave, once the finger is up (or it failed while held).
  const finish = useCallback((h) => {
    if (h.dead) return;
    clearTimeout(endTimer.current);
    if (hold.current === h) hold.current = null;
    if (h.cancel || h.quick) { setVoice(null); return; }
    if (speechErrKind(h.err) !== 'nothing') { setVoice(null); showNote(speechErrKind(h.err)); return; }
    if (!h.text) { setVoice(null); showNote('nothing'); return; }
    const got = speechDraft(h.text, lang, people);
    if (!got) { setVoice(null); showNote('noAmount', h.text); return; }
    setVoice({ phase: got.which ? 'which' : 'done', text: h.text, draft: got.draft, which: got.which });
  }, [lang, people, showNote]);

  const start = (x) => {
    clearNote();
    // A session still running (its last words on their way) is dropped whole.
    if (hold.current) hold.current.dead = true;
    clearTimeout(endTimer.current);
    stopRec('abort');
    const h = { t0: performance.now(), x0: x, cancel: false, up: false, quick: false, ended: false, text: '', err: null };
    hold.current = h;
    setVoice({ phase: 'hold', text: '', loud: false, cancel: false });
    // Inside the gesture: no await, no state read before this line.
    rec.current = listen(lang, {
      onText: (text) => {
        if (h.dead) return;
        h.text = text;
        setVoice((v) => (v && (v.phase === 'hold' || v.phase === 'wait') ? { ...v, text, loud: true } : v));
      },
      onSound: () => { if (!h.dead && !h.up) setVoice((v) => (v?.phase === 'hold' ? { ...v, loud: true } : v)); },
      onEnd: (text, err) => {
        if (h.ended || h.dead) return;
        h.ended = true;
        if (text) h.text = text;
        h.err = err;
        if (rec.current && hold.current === h) rec.current = null;
        if (h.cancel || h.quick) return;
        // An error while still held (a blocked mic answers at once) ends the hold.
        if (h.up || err) finish(h);
        else setVoice((v) => (v?.phase === 'hold' ? { ...v, loud: false } : v));
      },
    });
  };
  const release = () => {
    const h = hold.current;
    if (!h || h.up) return;
    h.up = true;
    if (h.cancel || performance.now() - h.t0 < TAP_MS) {
      if (!h.cancel) h.quick = true;
      hold.current = null;
      stopRec('abort');
      setVoice(null);
      if (h.quick) showNote('hint');
      return;
    }
    haptic('tick');
    if (h.ended) { finish(h); return; }
    setVoice((v) => (v ? { ...v, phase: 'wait', loud: false, cancel: false } : v));
    stopRec('stop');
    endTimer.current = setTimeout(() => { if (!h.ended) { h.ended = true; finish(h); } }, END_WAIT_MS);
  };
  const slide = (x) => {
    const h = hold.current;
    if (!h || h.up) return;
    const dx = Math.min(0, x - h.x0);
    holdRef.current?.style.setProperty('--qa-dx', `${dx}px`);
    const armed = dx < -CANCEL_PX;
    if (armed !== h.cancel) {
      h.cancel = armed;
      setVoice((v) => (v ? { ...v, cancel: armed } : v));
    }
  };
  const press = (x) => {
    used.current = true;
    // The speech notice once, before the first word (as the Costs tab's Say it).
    if (!speechNoticeSeen()) { showNote('privacy'); return false; }
    start(x);
    return true;
  };
  const micHandlers = {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (press(e.clientX)) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* no capture: the up still lands on the button */ } }
    },
    onPointerMove: (e) => slide(e.clientX),
    onPointerUp: release,
    // The system took the touch (a permission prompt): as if let go.
    onPointerCancel: release,
    onContextMenu: (e) => e.preventDefault(),
    onKeyDown: (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(0); }
    },
    onKeyUp: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release(); } },
    // A click with no press before it (a screen reader's double tap): say to hold.
    onClick: () => { if (used.current) { used.current = false; return; } showNote('hint'); },
  };

  // A tap outside the row or Escape puts what floats away.
  const floating = Boolean(note) || voice?.phase === 'done' || voice?.phase === 'which';
  useEffect(() => {
    if (!floating) return undefined;
    const away = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) { setVoice(null); clearNote(); } };
    const esc = (e) => { if (e.key === 'Escape') { setVoice(null); clearNote(); } };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc); };
  }, [floating, clearNote]);

  const live = useMemo(() => (voice?.text && (voice.phase === 'hold' || voice.phase === 'wait') ? parseSpeech(voice.text, lang, people) : null), [voice, lang, people]);
  const paidWord = (payer, today) => {
    const p = byId(payer || ME);
    if (!p || p.me) return t(today ? 'qa.youPaidToday' : 'cst.youPaid');
    const name = personName(t, p, people);
    return today ? t('qa.namePaidToday', { name }) : t('cst.namePaid', { name });
  };
  const keep = (draft) => { setVoice(null); onSave?.(draft); };
  const change = (draft, heard) => { setVoice(null); onEdit?.(draft, heard); };

  /* ── Scan ── */
  const pickPhoto = () => fileRef.current?.click();
  useEffect(() => () => { if (scan?.url) URL.revokeObjectURL(scan.url); }, [scan?.url]);
  const gotFile = async (file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const mine = (x) => x?.url === url;
    setScan({ state: 'reading', url, progress: 0, photoId: null, lines: [], open: false });
    let blob = file;
    try { blob = await reencode(file); } catch { /* keep the original for reading */ }
    let photoId = null;
    try { photoId = await putReceipt(blob); } catch { /* no store (private mode): the cost keeps no photo */ }
    setScan((x) => (mine(x) ? { ...x, photoId } : x));
    try {
      const { readReceiptText } = await import('./ocr.js');
      const text = await readReceiptText(blob, (status, progress) => setScan((x) => (mine(x) && x.state === 'reading' ? { ...x, progress } : x)));
      const r = parseReceipt(text);
      setScan((x) => (mine(x) ? { ...x, ...r, state: r.lines.length && r.total != null ? 'done' : 'failed', pick: r.total } : x));
    } catch {
      setScan((x) => (mine(x) ? { ...x, state: 'failed', lines: [] } : x));
    }
  };
  const scanDraft = (s) => {
    const line = s.lines?.[s.pick];
    const place = s.place || '';
    return newDraft({
      src: 'scan', cat: parseSpeech(place, lang, []).cat || 'food', amount: line ? String(line.cents / 100) : '',
      currency: s.currency || 'EUR', desc: place, noteOpen: !!place, photoId: s.photoId,
    });
  };

  /* ── What floats above the row ── */
  let float = null;
  if (voice && (voice.phase === 'hold' || voice.phase === 'wait')) {
    const chips = [];
    if (live?.amount != null) {
      chips.push(['amt', formatIn(live.amount, live.currency || 'EUR')]);
      if (live.cat) chips.push(['cat', t(`sp.cat_${live.cat}`)]);
      chips.push(['who', paidWord(live.payer, false)]);
    }
    const others = people.filter((p) => !p.me);
    float = (
      <div className="qa-bub" data-qa="heard" key="heard">
        {voice.text
          ? <p className="qa-said">{voice.text}</p>
          : <p className="qa-said is-quiet">{others[0]?.name ? t('sp.sayHint', { name: others[0].name }) : t('sp.sayHintSolo')}</p>}
        {chips.length > 0 && (
          <div className="qa-chips">{chips.map(([k, label]) => <span key={k} className="qa-chip" data-chip={k}>{label}</span>)}</div>
        )}
      </div>
    );
  } else if (voice?.phase === 'which') {
    float = (
      <div className="qa-bub" data-qa="which" key="which">
        <p className="qa-said">{t('sp.which')}</p>
        <div className="qa-chips">
          {voice.which.map((a) => (
            <Pressable key={a} className="qa-chip is-pick" haptic="tick"
              onClick={() => setVoice((v) => ({ ...v, phase: 'done', draft: withAmount(v.draft, a, lang) }))}>
              {formatIn(a, voice.draft.currency)}
            </Pressable>
          ))}
        </div>
      </div>
    );
  } else if (voice?.phase === 'done') {
    const d = voice.draft;
    float = (
      <div className="qa-bub is-done" data-qa="understood" key="done">
        <div className="qa-rc">
          <b className="qa-amt">{formatIn(Number(d.amount), d.currency)}</b>
          <span className="qa-what"><b>{d.desc || t(`sp.cat_${d.cat}`)}</b><small>{paidWord(d.payer, true)}</small></span>
        </div>
        <div className="qa-acts">
          <Pressable className="qa-ghost" haptic="tick" onClick={() => change(d, voice.text)}>{t('qa.change')}</Pressable>
          <Pressable className="qa-go" haptic="confirm" onClick={() => keep(d)}>{t('qa.save')}</Pressable>
        </div>
      </div>
    );
  } else if (note) {
    const OWN = { hint: ['qa.hold', ''], noAmount: ['qa.noAmount', note.text], privacy: ['', t('sp.speechNotice')] };
    const [title, sub] = OWN[note.kind] || troubleKeys(note.kind).map((k, i) => (i ? t(k) : k));
    const typeIt = ['noAmount', 'noMic', 'offline', 'failed'].includes(note.kind);
    float = (
      <div className={`qa-note is-${note.kind}`} data-qa="note" data-note={note.kind} key={note.n}>
        <span className="qa-note-mic" aria-hidden="true"><MicGlyph size={20} /></span>
        <span className="qa-note-t">
          {title && <b>{t(title)}</b>}
          {sub && <small>{sub}</small>}
          {note.kind === 'privacy' && (
            <Pressable className="qa-go is-sm" haptic="tick" onClick={() => { markSpeechNoticeSeen(); showNote('hint'); }}>{t('qa.gotIt')}</Pressable>
          )}
          {typeIt && (
            <Pressable className="qa-ghost is-sm" haptic="tick"
              onClick={() => { clearNote(); change(newDraft({ src: 'mic', desc: note.kind === 'noAmount' ? note.text : '' }), note.kind === 'noAmount' ? note.text : ''); }}>
              {t('sp.typeIt')}
            </Pressable>
          )}
        </span>
        {STAYS.has(note.kind) && note.kind !== 'privacy' && (
          <Pressable className="qa-x" aria-label={t('a11y.close')} haptic="tick" onClick={clearNote}><HouseIcon.close size={16} /></Pressable>
        )}
      </div>
    );
  }

  const holding = voice?.phase === 'hold';
  const s = scan;
  const scanLine = s?.state === 'done' ? s.lines[s.pick] : null;
  return (
    <div className={`qa-slot ${className}`.trim()} style={style} data-testid={testId} ref={rootRef} {...rest}>
      <div className={`qa${holding ? ' is-holding' : ''}${voice?.cancel ? ' is-cancel' : ''}`} data-qa="row">
        <div className="qa-float" role="status" aria-live="polite">{float}</div>
        <div className="qa-row">
          <Button variant="primary" className="qa-add" haptic="tick" iconStart={<HouseIcon.plus size={20} />} onClick={onAdd} data-qa="add">{t('cst.add')}</Button>
          {hasMic && (
            <Pressable className="qa-disc qa-mic" aria-label={t('cst.sayIt')} data-cost="mic" {...micHandlers}>
              {/* A new ring for each notice, so the pulse plays once each time. */}
              {pulse > 0 && <span key={pulse} className="qa-ring" aria-hidden="true" />}
              <MicGlyph size={22} />
            </Pressable>
          )}
          <Pressable className="qa-disc" aria-label={t('cst.scan')} haptic="tick" onClick={pickPhoto} data-cost="scan">
            <CamGlyph size={22} />
          </Pressable>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden data-qa="file"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; gotFile(f); }} />
        </div>
        {holding && (
          <div className="qa-hold" ref={holdRef} aria-hidden="true">
            <span className="qa-slide"><HouseIcon.back size={14} />{voice.cancel ? t('qa.cancelNow') : t('qa.cancel')}</span>
            <span className={`qa-wave${voice.loud ? ' is-loud' : ''}`}>
              {BARS.map((h, i) => <i key={i} style={{ '--h': `${h}%`, '--i': i }} />)}
            </span>
            <span className="qa-holdmic"><MicGlyph size={28} /></span>
          </div>
        )}
        {holding && <span className="sr-only" role="status">{t('qa.listening')}</span>}
      </div>
      {s && createPortal(
        <div className="cst-layer qa-layer">
          <Sheet kind="qa-scan" dark label={t('sp.cam')} onClose={() => setScan(null)}>
            <div className="qa-scan" data-state={s.state}>
              <div className="qa-shot"><img src={s.url} alt={t('sp.receipt')} /></div>
              <div className="qa-scan-foot">
                {s.state === 'reading' && (
                  <>
                    <p className="qa-scan-msg" aria-live="polite">{t('sp.reading')}</p>
                    <span className="sp-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((s.progress || 0) * 100)} aria-label={t('sp.reading')}>
                      <i style={{ transform: `scaleX(${s.progress || 0})` }} />
                    </span>
                  </>
                )}
                {s.state === 'failed' && (
                  <>
                    <p className="qa-scan-msg">{t('sp.readFailed')}</p>
                    <div className="qa-acts">
                      <Pressable className="qa-ghost" haptic="tick" onClick={pickPhoto}>{t('sp.tryAgain')}</Pressable>
                      <Pressable className="qa-go" haptic="tick" onClick={() => { const d = scanDraft(s); setScan(null); change(d, ''); }}>{t('sp.typeIt')}</Pressable>
                    </div>
                  </>
                )}
                {s.state === 'done' && scanLine && (
                  <>
                    <div className="qa-chips">
                      <Pressable className="qa-chip is-pick" aria-expanded={!!s.open} aria-label={`${formatIn(scanLine.cents / 100, s.currency)}. ${t('qa.otherLine')}`}
                        haptic="tick" onClick={() => setScan((x) => ({ ...x, open: !x.open }))} data-chip="amt">
                        {formatIn(scanLine.cents / 100, s.currency)}
                      </Pressable>
                      <span className="qa-chip" data-chip="cat">{t(`sp.cat_${scanDraft(s).cat}`)}</span>
                      {s.place && <span className="qa-chip" data-chip="place">{s.place}</span>}
                    </div>
                    {s.open && (
                      <div className="qa-lines" role="group" aria-label={t('qa.otherLine')}>
                        {s.lines.map((l, i) => (
                          <Pressable key={`${i}-${l.cents}`} className={`qa-ln${i === s.pick ? ' is-on' : ''}`} aria-pressed={i === s.pick} haptic="tick"
                            onClick={() => setScan((x) => ({ ...x, pick: i, open: false }))}>
                            <span>{l.label}</span>
                            <b>{i === s.pick && <CheckGlyph size={14} />}{formatIn(l.cents / 100, s.currency)}</b>
                          </Pressable>
                        ))}
                      </div>
                    )}
                    <div className="qa-acts">
                      <Pressable className="qa-ghost" haptic="tick" onClick={pickPhoto}>{t('sp.tryAgain')}</Pressable>
                      <Pressable className="qa-go" haptic="confirm" data-qa="scan-save"
                        onClick={() => { const d = scanDraft(s); setScan(null); keep(d); }}>
                        {t('qa.saveAmount', { amount: formatIn(scanLine.cents / 100, s.currency) })}
                      </Pressable>
                    </div>
                  </>
                )}
              </div>
            </div>
          </Sheet>
        </div>,
        document.body,
      )}
    </div>
  );
}

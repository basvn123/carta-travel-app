import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Chip, IconButton } from '../../components/ui/index.js';
import { ArrowRightIcon, CheckIcon, CloseIcon, CopyIcon, PlusIcon, RedoIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { AiMark } from '../../components/AiMark.jsx';
import { planAnswerText } from '../../lib/aiReport.js';
import { PASSES_ON } from '../../lib/pricing.js';
import { PoiThumb } from '../DayActivityRows.jsx';

/**
 * The Viantra bot as a chat (T899, the owner's plan days board 2026-10-30),
 * in place of the form it was (AiDayPlanModal). It sits beside the day it
 * plans: a column left of the day from 1280 px, over the map from 1024 px,
 * a full-screen sheet on a phone (Ask Viantra's own pattern on Explore).
 *
 * Empty, it greets with the day's facts and three asks that fit this day;
 * they leave once anything is written (ChatGPT, Gemini and Claude keep
 * suggestions to the empty state). Each answer is one sentence and the day
 * as a card, every stop with its time, and one action: Add to Day N. Copy
 * and Try again sit under it, and quick changes only under the newest. No
 * avatar, no persona, no fake typing: the dots show while the planner
 * (Gemini, the plan-day Edge Function) works.
 *
 *   city, dayNumber, dateLabel, dateISO, stopsCount, groupSize
 *   signedIn, onSignIn          the bot needs a free account
 *   preset                      the trip's rhythm (tripSettings dayAiPreset)
 *   onRun(answers)              { ok, plan } | { ok:false, code }
 *   onApply(plan)               the plan onto the day
 *   onFallback(answers)         Viantra's built-in planner
 *   onClose, onOpenPass, entitlement
 *   docked                      beside the day (no focus trap) or a sheet
 *   autoBar                     the auto plan line, shown inside the sheet
 *   dayNames                    the names already on the day (each answer row's tick)
 */
const RETRYABLE = new Set(['ai_busy', 'ai_timeout', 'ai_error', 'network', 'ai_bad_output']);
const FAIL_KEY = {
  auth: 'ai.signIn', no_auth_config: 'ai.signIn', user_cap: PASSES_ON ? 'ai.quotaUser' : 'ai.quotaFree', global_cap: 'ai.quotaGlobal',
  no_ai: 'ai.unavailable', too_few: 'ai.tooFew',
};
// How far (px) the held sheet may grow to show a place whole instead of cutting it.
const FOLD_GROW_MAX = 24;
const NUDGES = ['ai.nudgeMore', 'ai.nudgeFewerSteps', 'ai.nudgeFood', 'ai.nudgeIndoor'];

export function DayBotChat({
  city, dayNumber, dateLabel = '', dateISO = '', stopsCount = 0, groupSize = 2,
  signedIn, onSignIn = null, preset = null, onRun, onApply, onFallback, onClose,
  onOpenPass = null, entitlement = null, docked = false, autoBar = null, dayNames = [],
}) {
  const { t } = useI18n();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(null);
  const [applied, setApplied] = useState(null);
  // Signed out, a tap on send points at the line that says what is needed.
  const [needAccount, setNeedAccount] = useState(false);
  const signInRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const panelRef = useRef(null);
  // Judgement plan B3: the picture's field is a quiet cream pill when the
  // sheet opens, so the sheet's focus starts on its close (no ring after a
  // tap); the field takes the edge once the traveller goes to it.
  const closeRef = useRef(null);
  useFocusTrap(panelRef, onClose, { initialFocusRef: closeRef, enabled: !docked });
  // Judgement plan B3: once the talk starts, the sheet keeps the height it
  // had before it (the day stays in view above it, as in the picture); the
  // talk scrolls inside it. Before that it fits its content.
  const [heldTop, setHeldTop] = useState(null);
  const holdHeight = () => {
    if (docked || heldTop != null) return;
    const head = panelRef.current?.querySelector('.dbot-head');
    if (head) setHeldTop(Math.round(head.getBoundingClientRect().top));
  };

  // Judgement plan B4: the talk opens on the newest request, not the list's
  // end, so the request, the summary and the places read from the top as in
  // the picture; the rest of a long answer is a scroll below.
  // The Fable judgement of the days (fix 1): no place is cut at the fold.
  // The held sheet gives back the strip a half-shown place would take, so
  // the list ends under a whole place and the rest is a scroll away.
  const [fold, setFold] = useState(0);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const users = el.querySelectorAll('.dbot-user');
    const newest = users[users.length - 1];
    if (!newest) { el.scrollTop = el.scrollHeight; return; }
    const pad = parseFloat(getComputedStyle(el).paddingTop) || 0;
    el.scrollTop += newest.getBoundingClientRect().top - el.getBoundingClientRect().top - pad;
    if (docked || heldTop == null) return;
    // The list's height with nothing given back; the places are measured from its top.
    const box = el.getBoundingClientRect();
    const full = box.height + fold;
    const bots = el.querySelectorAll('.dbot-bot');
    const rows = [...(bots[bots.length - 1]?.querySelectorAll('.dbot-row') || [])].map((r) => {
      const b = r.getBoundingClientRect();
      return { top: b.top - box.top, bottom: b.bottom - box.top };
    });
    const cut = rows.find((r) => r.top < full && r.bottom > full);
    const whole = rows.filter((r) => r.bottom <= full).pop();
    // A place cut by a few px gets them (the sheet grows a little, as the
    // picture's two whole places); otherwise the list ends under the last
    // whole place. A list of one tall place keeps its room.
    const need = cut ? Math.ceil(cut.bottom - full) : 0;
    setFold(!cut ? 0 : need <= FOLD_GROW_MAX ? -need : whole ? Math.ceil(full - whole.bottom) : 0);
  }, [msgs, busy, heldTop]); // eslint-disable-line react-hooks/exhaustive-deps -- fold is the effect's own result; the answer and the held height are what change it
  // The quiet row's "More": the other changes, Change something, Copy and Try again.
  const [moreOpen, setMoreOpen] = useState(false);

  const base = {
    vibe: preset?.vibe || 'mix',
    pace: preset?.pace || 'balanced',
    avoidHills: !!preset?.avoidHills,
    date: dateISO,
    groupSize,
    wantEvents: !!preset?.wantEvents,
  };
  const send = async (ask) => {
    const said = ask.trim();
    if (!said || busy) return;
    // Nothing is sent without an account: the words stay in the field and
    // the line under it says why, with the two ways on.
    if (!signedIn) { setText(said); setNeedAccount(true); signInRef.current?.focus(); return; }
    setText('');
    holdHeight();
    setMsgs((m) => [...m, { role: 'user', text: said }]);
    setBusy(true);
    // The first ask plans the day; every later one changes the last plan.
    const answers = plan
      ? { ...base, freeText: preset?.freeText || '', refine: said, prevStops: plan.stops.map((s) => s.name), refineToken: plan.refineToken || null }
      : { ...base, freeText: [preset?.freeText, said].filter(Boolean).join(' ') };
    let res;
    try { res = await onRun(answers); } catch { res = { ok: false, code: 'network' }; }
    setBusy(false);
    entitlement?.refresh?.();
    if (res.ok) {
      setPlan(res.plan);
      setMsgs((m) => [...m, { role: 'bot', plan: res.plan, id: Date.now() }]);
    } else {
      setMsgs((m) => [...m, { role: 'bot', fail: res.code || 'ai_error', ask: said, answers }]);
    }
  };
  // "Fill this day" and Viantra plans every day arrive as a whole ask: the
  // chat starts on it at once, said as the traveller's own first line.
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current || !preset?.autoRun || !signedIn) return;
    autoRan.current = true;
    send(t('bot.s.plan'));
  }, [preset, signedIn]); // eslint-disable-line react-hooks/exhaustive-deps -- one-shot, guarded by autoRan
  const add = (p, id) => { onApply(p); setApplied(id); };
  // The answer goes on the day whole, in place of what is there; on a day
  // that has stops the button says so ("Replace Day 1 with this"). The
  // day's dark Undo line follows either way (DayPlannerTab's applyAiWithUndo).
  const addButton = (p, id, pinned = false) => (
    <Button size={pinned ? 'md' : 'sm'} variant="primary" block={pinned} className="dbot-add" data-replaces={stopsCount > 0 || undefined}
      iconStart={stopsCount > 0 ? <RedoIcon size={15} /> : <PlusIcon size={15} />} onClick={() => add(p, id)}>
      {t(stopsCount > 0 ? 'bot.replace' : 'bot.add', { n: dayNumber })}
    </Button>
  );
  const copy = (p) => {
    const lines = [`${t('bot.sub', { n: dayNumber, city })}`, ...p.stops.map((s) => `${s.arrive || ''} ${s.name}`.trim())];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
  };

  const asks = stopsCount
    ? ['bot.s.dinner', 'bot.s.slower', 'bot.s.rain']
    : ['bot.s.plan', 'bot.s.relaxed', 'bot.s.view'];
  const last = msgs.length - 1;
  const lastPlan = msgs[last]?.plan ? msgs[last] : null;

  return (
    <aside
      ref={panelRef}
      className={`dbot${docked ? ' is-docked' : ' is-sheet'}${heldTop != null ? ' is-held' : ''}`}
      style={heldTop != null ? { '--dbot-top': `${heldTop}px`, '--dbot-fold': `${fold}px` } : undefined}
      aria-label={t('bot.title')}
      role={docked ? 'complementary' : 'dialog'}
      aria-modal={docked ? undefined : 'true'}
    >
      {/* Judgement plan B (the approved "Ask Viantra"): a sheet over the
          day with the speech mark and the name, one line that says what it
          does and that it can be wrong, the conversation, "Or try" and the
          field. The day it plans is read out; the day shows behind the sheet. */}
      <div className="dbot-head">
        <span className="dbot-grab" aria-hidden="true" />
        <span className="dbot-mark" aria-hidden="true"><HouseIcon.ask size={26} /></span>
        <span className="dbot-name">
          <b>{t('bot.title')}</b>
          <small className="sr-only">{t('bot.sub', { n: dayNumber, city })}</small>
        </span>
        <IconButton ref={closeRef} label={t('bot.close')} haptic="tick" onClick={onClose}><CloseIcon size={18} /></IconButton>
      </div>
      <p className="dbot-intro">{t('bot.intro')}</p>
      {/* K1 commit 5c: while Viantra fills several days, the sheet says
          which day it is on, with Stop and Resume (the same AutoPlanBar). */}
      {autoBar}

      <div className="dbot-msgs" ref={listRef} aria-live="polite">
        {!msgs.length && (
          <div className="dbot-hello">
            <h2 className="dbot-hello-h sr-only">{t('bot.hello', { n: dayNumber, city })}</h2>
            <p className="dbot-hello-p">
              {[dateLabel, stopsCount ? t('bot.factsPlanned', { n: stopsCount }) : t('bot.factsEmpty')].filter(Boolean).join('. ')}
            </p>
          </div>
        )}
        {msgs.map((m, i) => {
          if (m.role === 'user') return <p key={i} className="dbot-user">{m.text}</p>;
          if (m.fail) {
            return (
              <div key={i} className="dbot-bot">
                <p>{t(FAIL_KEY[m.fail] || 'ai.error')}</p>
                <div className="dbot-acts">
                  {m.fail === 'user_cap' && onOpenPass && <Button size="sm" variant="primary" onClick={() => onOpenPass('plans')}>{t('pass.seePasses')}</Button>}
                  {RETRYABLE.has(m.fail) && <Button size="sm" variant="secondary" onClick={() => send(m.ask)}>{t('ai.retry')}</Button>}
                  <Button size="sm" variant="secondary" onClick={() => onFallback(m.answers)}>{t('ai.fallback')}</Button>
                </div>
              </div>
            );
          }
          const p = m.plan;
          const done = applied === m.id;
          return (
            <div key={i} className="dbot-bot">
              {p.summary && <p>{p.summary}</p>}
              <div className="dbot-card">
                {/* Judgement plan B2 days 5: the picture draws place rows, no
                    head band; the day and its count are read out. */}
                <div className="dbot-card-h sr-only">
                  <b>{t('bot.card', { n: dayNumber })}</b>
                  <span>{t('bot.cardStops', { n: p.stops.length })}</span>
                </div>
                <ol className="dbot-rows">
                  {p.stops.map((s, k) => {
                    // Judgement plan B4: the picture's tick per place. The
                    // planner adds the whole answer at once, so the mark is
                    // the place's state (on the day or not), not a button:
                    // a filled tick on the day, nothing drawn when not (an
                    // empty ring read as a dead button, the Fable judgement).
                    const on = done || dayNames.includes(s.name);
                    return (
                      <li key={k} className="dbot-row">
                        {/* The catalogue's photo (decorateAiStops), else the kind's mark. */}
                        <span className="dbot-shot" aria-hidden="true"><PoiThumb img={s.img} cat={s.cat} name="" /></span>
                        <span className="dbot-row-txt">
                          <b>{s.name}</b>
                          <small>{s.arrive && <time>{s.arrive}</time>}{s.arrive && s.why ? ', ' : ''}{s.why}</small>
                        </span>
                        <span className="dbot-row-state" data-on={on || undefined} aria-hidden="true">{on && <CheckIcon size={18} />}</span>
                        {on && <span className="sr-only">{t('dayws.added')}</span>}
                      </li>
                    );
                  })}
                </ol>
                {/* Judgement plan B4: one "Add to Day n" under every answer's
                    places; Change something is a row of the quiet row's More. */}
                {/* The Fable judgement of the days (fix 1): the newest
                    answer's Add is pinned over "Or try", in view when the
                    answer arrives; an older answer keeps its own here. */}
                {(done || i !== last) && (
                  <div className="dbot-card-f">
                    {done ? (
                      <Chip kind="status" tone="positive" icon={<CheckIcon size={12} />}>{t('bot.added', { n: dayNumber })}</Chip>
                    ) : addButton(p, m.id)}
                  </div>
                )}
              </div>
              {/* T1215: the summary and the stops' reasons are the model's
                  words. Judgement plan B3: the line stays, small, at the
                  answer's foot. */}
              <AiMark report={{
                feature: 'plan',
                question: [city, msgs[i - 1]?.text].filter(Boolean).join(': '),
                answer: planAnswerText(p),
                model: p.meta?.model || null,
              }} className="dbot-ai" plain />
              {/* Judgement plan B2 days 5: Copy says its name. The newest
                  answer's Copy and Try again sit in the quiet row over the field. */}
              {i !== last && (
                <div className="dbot-tools">
                  <Button size="sm" variant="quiet" className="dbot-tool" haptic="tick" iconStart={<CopyIcon size={15} />} onClick={() => copy(p)}>{t('bot.copy')}</Button>
                </div>
              )}
            </div>
          );
        })}
        {busy && (
          <div className="dbot-bot" role="status">
            <span className="dbot-dots" aria-hidden="true"><i /><i /><i /></span>
            <span className="sr-only">{t('bot.thinking', { n: dayNumber })}</span>
          </div>
        )}
      </div>

      <div className="dbot-comp">
        {/* Judgement plan B4 (the approved answer): "Or try" with two
            changes as the picture's two pills, and a "More" pill that opens
            the rest in place: the other two changes, Change something, Copy
            and Try again. Add to Day n sits under the answer's places. */}
        {lastPlan && !busy && applied !== lastPlan.id && (
          <div className="dbot-pin">{addButton(lastPlan.plan, lastPlan.id, true)}</div>
        )}
        {lastPlan && !busy && (
          <div className="dbot-try is-row">
            <p className="dbot-try-h" id="dbot-more-h">{t('bot.orTry')}</p>
            <div className="dbot-nudges" role="group" aria-labelledby="dbot-more-h">
              {NUDGES.slice(0, 2).map((k) => <Button key={k} size="sm" variant="secondary" className="dbot-nudge" onClick={() => send(t(k))}>{t(k)}</Button>)}
              <Button size="sm" variant="secondary" className="dbot-nudge dbot-more" haptic="tick" aria-expanded={moreOpen} aria-controls="dbot-more-row"
                onClick={() => setMoreOpen((v) => !v)}>{t('dayws.more')}</Button>
            </div>
            {moreOpen && (
              <div className="dbot-nudges is-more" id="dbot-more-row" role="group" aria-labelledby="dbot-more-h">
                {NUDGES.slice(2).map((k) => <Button key={k} size="sm" variant="secondary" className="dbot-nudge" onClick={() => send(t(k))}>{t(k)}</Button>)}
                <Button size="sm" variant="quiet" className="dbot-tool dbot-change" onClick={() => inputRef.current?.focus()}>{t('bot.change')}</Button>
                <Button size="sm" variant="quiet" className="dbot-tool" haptic="tick" iconStart={<CopyIcon size={15} />} onClick={() => copy(lastPlan.plan)}>{t('bot.copy')}</Button>
                <Button size="sm" variant="quiet" className="dbot-tool" haptic="tick" iconStart={<RedoIcon size={15} />} onClick={() => send(msgs[last - 1]?.text || t('bot.s.plan'))}>{t('ai.retry')}</Button>
              </div>
            )}
          </div>
        )}
        {/* The day's example asks, as "Or try" chips over the field; they
            leave once anything is written, as before. Signed out they put
            their words in the field. */}
        {!msgs.length && (
          <div className="dbot-try">
            <p className="dbot-try-h" id="dbot-try-h">{t('bot.orTry')}</p>
            <div className="dbot-asks" role="group" aria-labelledby="dbot-try-h">
              {asks.map((k) => (
                <Button key={k} variant="secondary" className="dbot-ask" haptic="tick" onClick={() => send(t(k))}>
                  {t(k)}
                </Button>
              ))}
            </div>
          </div>
        )}
        <form className="dbot-form" onSubmit={(e) => { e.preventDefault(); send(text); }}>
              <label className="sr-only" htmlFor="dbot-input">{t('bot.placeholder', { n: dayNumber })}</label>
              <textarea
                id="dbot-input"
                ref={inputRef}
                className="dbot-input"
                rows={1}
                maxLength={280}
                value={text}
                placeholder={t('bot.placeholder', { n: dayNumber })}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }}
              />
          <IconButton type="submit" tone="surface" className="dbot-send" label={t('bot.send')} haptic="confirm" disabled={!text.trim() || busy}>
            <ArrowRightIcon size={22} />
          </IconButton>
        </form>
        {!signedIn && (
          <div className={`dbot-out${needAccount ? ' is-asked' : ''}`} role="status">
            <p>{t('bot.signedOut')}</p>
            <div className="dbot-acts">
              {onSignIn && <Button ref={signInRef} size="sm" variant="quiet" className="dbot-signin" onClick={onSignIn}>{t('bot.signIn')}</Button>}
              <Button size="sm" variant="quiet" className="dbot-builtin" onClick={() => onFallback({ ...base, freeText: preset?.freeText || '' })}>{t('ai.fallback')}</Button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

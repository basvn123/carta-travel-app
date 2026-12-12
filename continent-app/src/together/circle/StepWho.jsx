import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { LockIcon, ChevronRightIcon } from '../../components/Icons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { formatMoney } from '../../lib/money.js';
import { circleLink } from '../../auth/circles.js';
import { groupLink } from '../../auth/groupLinks.js';
import { firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { SeatFace, SeatSheet, withSeats } from '../ui/Seats.jsx';
import { PaperHorizon, horizonOf } from '../ui/PaperHorizon.jsx';
import { MiniButton, useSend } from '../ui/MiniButton.jsx';
import { UndoLine } from '../ui/UndoLine.jsx';
import { usePending } from '../usePending.js';
import { togetherActions } from '../useTogether.js';
import { setCircleReply, setCircleReplyBy, setCircleLimit, LIMIT_MAX } from './circlePlans.js';

/**
 * Wie, a circle's first step (K1, Friends round 4, comp v7 board V7Wie).
 *
 *   the band     the group's faces on its paper horizon (lane H's picture),
 *                each with a status word: Doet mee, Misschien, Niet,
 *                Gevraagd, or Via de link for a named seat (083). A tap on an
 *                open or maybe face nudges that person; "+" adds a name.
 *   the switch   your answer in three parts (080's reply): Ik doe mee,
 *                Misschien, Niet. Without 080 a joined member is simply in.
 *   Mijn grens   a bare figure line with the lock, "Alleen jij ziet het"; it
 *                opens a sheet with quick amounts.
 *   Antwoord voor  the owner's reply-by date (080), a quiet line like it.
 *   Deel de link the pinned pill (the group's link, share sheet or clipboard).
 *   Leave        the last quiet line, for a member who is not the owner.
 *
 * An invitee sees the invite instead: the owner's face over the paper
 * horizon, "{name} vraagt je erbij", and Ik doe mee, Misschien, Niet voor mij.
 */
const eur = (n) => formatMoney(n, { precision: 'whole' });
// Quick amounts in the limit sheet: a whole trip a person, in euro.
const QUICK = [500, 750, 1000, 1500, 2000];
// "6 June" (the picture's order, as Done's dates): a circle's Reply by and Vote by, as the owner set them.
// eslint-disable-next-line react-refresh/only-export-components -- shared with Where's Vote by
export const dayMonth = (iso, lang) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

function stateOf(m, plan) {
  const r = plan.ready ? plan.replies[m.userId] : null;
  if (r === 'out') return 'out';
  if (r === 'maybe') return 'maybe';
  return m.status === 'joined' ? 'in' : 'open';
}

export function StepWho({ c, me, plan, onGone, onLeave = null }) {
  const { t, lang } = useI18n();
  const [nudge, setNudge] = useState(null);
  const [sheet, setSheet] = useState('');
  const [picked, setPicked] = useState('');
  const [replyState, runReply] = useSend();
  const [shareLine, setShareLine] = useState('');
  const limitRef = useRef(null);
  const mine = c.members.find((m) => m.userId === me) || null;
  const people = [...(mine ? [mine] : []), ...c.members.filter((m) => m.userId !== me)];
  const states = new Map(people.map((m) => [m.userId, stateOf(m, plan)]));
  const joined = mine?.status === 'joined';
  const isOwner = c.ownerId === me;
  // Your answer shows at once; the server's word follows on reload.
  const myState = picked || (mine ? states.get(me) : 'open');
  const canNudge = (m) => joined && m.userId !== me && (states.get(m.userId) === 'open' || states.get(m.userId) === 'maybe');
  // Named seats stand after the members (083).
  const ring = withSeats(people, c.seats);
  const word = { in: t('f4.wIn'), open: t('f4.wAsked'), maybe: t('f4.wMaybe'), out: t('f4.wOut') };
  const owner = c.members.find((m) => m.userId === c.ownerId) || null;
  const pending = usePending();
  const [joinState, runJoin] = useSend();
  const invited = mine?.status === 'invited';
  const join = () => runJoin(async () => {
    await togetherActions.respondCircle(c.id, true);
    if (plan.ready) { await setCircleReply(c.id, 'in'); await plan.reload(); }
  });
  const maybeJoin = () => runJoin(async () => {
    await togetherActions.respondCircle(c.id, true);
    await setCircleReply(c.id, 'maybe');
    await plan.reload();
  });
  const decline = () => pending.hold(`circle:${c.id}`, () => togetherActions.respondCircle(c.id, false).then(() => onGone?.()),
    t('fr.declinedInvite', { name: owner ? firstName(owner.name) : c.name }), t('fr.failLine'));
  const reply = async (r) => {
    if (r === myState || replyState === 'working') return;
    setPicked(r);
    // Done or failed, the server's word (or the old answer) shows again.
    await runReply(async () => { await setCircleReply(c.id, r); await plan.reload(); });
    setPicked('');
  };
  const link = groupLink('circle', c.id, c.inviteToken) || circleLink(c.id, c.inviteToken) || '';
  const share = async () => {
    if (!link) return;
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ title: c.name, text: t('ng.shareText', { name: c.name }), url: link }); return; }
      await navigator.clipboard.writeText(link);
      setShareLine(t('share.copied'));
    } catch (err) { if (err?.name !== 'AbortError') setShareLine(t('share.copyFailed')); }
  };

  if (invited) {
    const asks = t('fr.circleAsks', { name: owner ? firstName(owner.name) : c.name });
    return (
      <>
        <section className="f4s-invite is-step" aria-labelledby="f4s-invite-h">
          <PaperHorizon variant={horizonOf(c.id)} className="f4s-invite-pic" />
          {owner && (
            <span className="f4s-invite-face">
              <Face id={owner.userId} me={me} name={owner.name} emoji={owner.emoji} size="xl" />
            </span>
          )}
          <h2 className="f4s-invite-h" id="f4s-invite-h">{asks}</h2>
          <p className="f4s-invite-l">{c.name}</p>
        </section>
        <div className="fr-circle-foot f4s-foot f4s-invite-acts">
          <Button variant="primary" go block haptic="confirm" loading={joinState === 'working'} state={joinState === 'failed' ? 'failed' : null}
            onClick={join}>
            {joinState === 'failed' ? t('fr.tryAgain') : t('fr.iAmIn')}
          </Button>
          <span className="f4s-invite-q">
            {plan.ready && <Pressable className="f4s-soft-pill" haptic="tick" onClick={maybeJoin}>{t('fr.maybe')}</Pressable>}
            <Pressable className="f4s-soft-pill" haptic="tick" onClick={decline}>{t('fr.notForMe')}</Pressable>
          </span>
          {joinState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
        </div>
        <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
      </>
    );
  }

  return (
    <>
      <section className="f4s-band" aria-label={t('fr.stepWho')}>
        <PaperHorizon variant={horizonOf(c.id)} className="f4s-band-pic" />
        <ul className="f4s-faces">
          {ring.map((m) => {
            if (m.seat) {
              return (
                <li key={m.userId} className="f4s-face is-seat">
                  <span className="f4s-face-disc"><SeatFace name={m.name} size="l" /></span>
                  <b>{firstName(m.name)}</b>
                  <small>{t('ng.viaLink')}</small>
                </li>
              );
            }
            const st = m.userId === me ? myState : states.get(m.userId);
            const name = m.userId === me ? t('tg.you') : firstName(m.name);
            const face = (
              <span className="f4s-face-disc">
                <Face id={m.userId} me={me} name={m.name} emoji={m.emoji} size="l" state={st === 'open' ? 'open' : ''} />
              </span>
            );
            return (
              <li key={m.userId} className={`f4s-face is-${st}${m.userId === me ? ' is-me' : ''}`}>
                {canNudge(m) ? (
                  <Pressable className="f4s-face-tap" haptic="tick" aria-haspopup="dialog"
                    aria-label={`${firstName(m.name)}, ${word[st]}. ${t('fr.nudgeWho', { who: firstName(m.name) })}`} onClick={() => setNudge(m)}>
                    {face}
                  </Pressable>
                ) : face}
                <b>{name}</b>
                <small>{word[st]}</small>
              </li>
            );
          })}
        </ul>
        {joined && (
          <Pressable className="f4s-band-add" haptic="tick" aria-haspopup="dialog" aria-label={t('ng.addName')} onClick={() => setSheet('seat')}>
            <HouseIcon.plus size={20} />
          </Pressable>
        )}
      </section>

      {joined && plan.ready && (
        <div className="f4s-switch" role="radiogroup" aria-label={t('fr.yourAnswer')} aria-busy={replyState === 'working' || undefined}>
          {[['in', t('fr.iAmIn')], ['maybe', t('fr.maybe')], ['out', t('f4.wOut')]].map(([k, label]) => (
            <Pressable key={k} className={`f4s-switch-b${myState === k ? ' is-on' : ''}`} role="radio" aria-checked={myState === k}
              haptic="tick" onClick={() => reply(k)}>
              {myState === k && k === 'in' && <HouseIcon.check size={18} />}
              <span>{label}</span>
            </Pressable>
          ))}
        </div>
      )}
      {joined && !plan.ready && (
        <p className="f4s-youin" role="status"><HouseIcon.check size={16} /><span>{t('fr.youIn')}</span></p>
      )}
      {replyState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}

      {plan.ready && (joined || plan.replyBy) && (
        <div className="f4s-lines">
          {joined && (
            <Pressable ref={limitRef} className="f4s-line" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('limit')}>
              <span className="f4s-line-ic" aria-hidden="true"><LockIcon size={20} /></span>
              <span className="f4s-line-t"><b>{t('fr.myLimit')}</b><small>{t('f4.onlyYou')}</small></span>
              <b className={`f4s-line-fig num${plan.limit == null ? ' is-set' : ''}`}>{plan.limit != null ? eur(plan.limit) : t('fr.set')}</b>
              <ChevronRightIcon size={20} className="f4s-line-go" />
            </Pressable>
          )}
          {(plan.replyBy || isOwner) && (isOwner ? (
            <Pressable className="f4s-line" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('replyby')}>
              <span className="f4s-line-ic" aria-hidden="true"><HouseIcon.whenDates size={20} /></span>
              <span className="f4s-line-t"><b>{t('fr.replyBy')}</b></span>
              <b className={`f4s-line-fig is-small${plan.replyBy ? '' : ' is-set'}`}>{plan.replyBy ? dayMonth(plan.replyBy, lang) : t('fr.set')}</b>
              <ChevronRightIcon size={20} className="f4s-line-go" />
            </Pressable>
          ) : (
            <p className="f4s-line">
              <span className="f4s-line-ic" aria-hidden="true"><HouseIcon.whenDates size={20} /></span>
              <span className="f4s-line-t"><b>{t('fr.replyBy')}</b></span>
              <b className="f4s-line-fig is-small">{dayMonth(plan.replyBy, lang)}</b>
            </p>
          ))}
        </div>
      )}

      {onLeave && (
        <p className="f4s-leave">
          <Pressable className="f4s-quiet" haptic="tick" onClick={onLeave}>{t('fr.leaveCircle')}</Pressable>
        </p>
      )}
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />

      {joined && link && (
        <div className="fr-circle-foot f4s-foot">
          <Button variant="primary" block haptic="tick" iconStart={<HouseIcon.share size={20} />} onClick={share}>{t('ng.shareGroup')}</Button>
          <p className="f4s-foot-line" role="status">{shareLine}</p>
        </div>
      )}

      {nudge && <NudgeSheet c={c} person={nudge} me={me} onClose={() => setNudge(null)} />}
      {sheet === 'seat' && <SeatSheet kind="circle" group={c} onClose={() => setSheet('')} />}
      {sheet === 'limit' && <LimitSheet c={c} me={me} plan={plan} onClose={() => { setSheet(''); limitRef.current?.focus?.(); }} />}
      {sheet === 'replyby' && (
        <DateBySheet title={t('fr.replyBy')} id="fr-replyby" value={plan.replyBy} reload={plan.reload}
          save={(d) => setCircleReplyBy(c.id, d)} onClose={() => setSheet('')} />
      )}
    </>
  );
}

/** Nudge one person: the message with the circle's link, sent your way. */
function NudgeSheet({ c, person, me, onClose }) {
  const { t } = useI18n();
  const who = firstName(person.name);
  const url = circleLink(c.id, c.inviteToken) || '';
  const [msg, setMsg] = useState(() => t('fr.nudgeMsg', { who, circle: c.name, url }));
  const [line, setLine] = useState('');
  const enc = encodeURIComponent(msg);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  // Only the copy can say what it came to: a WhatsApp or text link hands the
  // message to that app, and the share sheet tells nothing back.
  const copy = async () => {
    try { await navigator.clipboard.writeText(msg); setLine(t('share.copied')); } catch { setLine(t('share.copyFailed')); }
  };
  const share = async () => {
    try { await navigator.share({ text: msg }); } catch { /* cancelled */ }
  };
  return (
    <SheetShell title={t('fr.nudgeWho', { who })} labelId="fr-nudge-h" width={440} className="mte-menu-sheet fr-nudge" onClose={onClose}>
      <div className="fr-nudge-b">
        <span className="fr-nudge-face"><Face id={person.userId} me={me} name={person.name} emoji={person.emoji} size="l" /></span>
        <label className="sr-only" htmlFor="fr-nudge-msg">{t('sp.message')}</label>
        <textarea id="fr-nudge-msg" className="fr-nudge-msg" rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} />
        {canShare && <Button variant="primary" go block haptic="confirm" onClick={share}>{t('sp.wayShare')}</Button>}
        <div className="fr-inv-row is-three">
          <a className="fr-inv-pill" href={`https://wa.me/?text=${enc}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a className="fr-inv-pill" href={`sms:?&body=${enc}`}>{t('sp.waySms')}</a>
          <Pressable className="fr-inv-pill" haptic="tick" onClick={copy}><HouseIcon.copy size={18} />{t('sp.wayCopy')}</Pressable>
        </div>
        <p className="fr-nudge-line" role="status">{line}</p>
      </div>
    </SheetShell>
  );
}

/** "Mijn grens": the most you want to spend on the whole trip, a person.
 *  Quick amounts fill the field; the field takes any whole amount. */
function LimitSheet({ c, me, plan, onClose }) {
  const { t } = useI18n();
  const [value, setValue] = useState(plan.limit != null ? String(plan.limit) : '');
  const [error, setError] = useState('');
  const [state, run, reset] = useSend();
  const asNumber = (v) => Number(String(v).replace(/[^0-9]/g, ''));
  const save = async (e) => {
    e?.preventDefault?.();
    const v = asNumber(value);
    if (!(v >= 1 && v <= LIMIT_MAX)) { setError(t('fr.limitBad')); return; }
    setError('');
    if (await run(async () => { await setCircleLimit(c.id, me, v); await plan.reload(); })) return;
    setError(t('fr.failLine'));
  };
  const clear = async () => {
    if (await run(async () => { await setCircleLimit(c.id, me, null); await plan.reload(); })) setValue('');
    else setError(t('fr.failLine'));
  };
  const now = asNumber(value);
  return (
    <SheetShell title={t('fr.myLimit')} labelId="fr-limit-h" width={440} className="fr-limit f4s-limit" onClose={onClose}>
      <form className="fr-pay" onSubmit={save} noValidate>
        <p className="fr-limit-l" id="fr-limit-d"><LockIcon size={16} /> {t('fr.limitLine')}</p>
        <div className="f4s-chips" role="group" aria-label={t('f4.quickAmounts')}>
          {QUICK.map((v) => (
            <Pressable key={v} className={`f4s-chip num${now === v ? ' is-on' : ''}`} aria-pressed={now === v} haptic="tick"
              onClick={() => { setValue(String(v)); setError(''); if (state) reset(); }}>
              {eur(v)}
            </Pressable>
          ))}
        </div>
        <div className="fr-field">
          <label className="sr-only" htmlFor="fr-limit-in">{t('fr.myLimit')}</label>
          <input id="fr-limit-in" type="text" inputMode="numeric" value={value} maxLength={6} placeholder={eur(900)}
            aria-describedby="fr-limit-d" aria-invalid={error ? true : undefined}
            onChange={(e) => { setValue(e.target.value); setError(''); if (state) reset(); }} />
          <MiniButton state={state} doneLabel={t('fr.saved')} haptic="confirm" onClick={save}>{t('tg.save')}</MiniButton>
        </div>
        {error && <p className="fr-line-fail" role="alert">{error}</p>}
        {plan.limit != null && <Pressable className="fr-tl" haptic="tick" onClick={clear}>{t('fr.clear')}</Pressable>}
      </form>
    </SheetShell>
  );
}

/** The owner's date for a circle: "Reply by" (Who) or "Vote by" (Where), 080's
 *  circles.reply_by and vote_by. `save(date)` writes it, null clears it. */
export function DateBySheet({ title, id, value: now, save: write, reload, onClose }) {
  const { t } = useI18n();
  const [value, setValue] = useState(now || '');
  const [error, setError] = useState('');
  const [state, run, reset] = useSend();
  const save = async (e) => {
    e?.preventDefault?.();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) { setError(t('fr.dateBad')); return; }
    setError('');
    if (!(await run(async () => { await write(value); await reload(); }))) setError(t('fr.failLine'));
  };
  const clear = async () => {
    if (await run(async () => { await write(null); await reload(); })) setValue('');
    else setError(t('fr.failLine'));
  };
  return (
    <SheetShell title={title} labelId={`${id}-h`} width={440} className="fr-limit" onClose={onClose}>
      <form className="fr-pay" onSubmit={save} noValidate>
        <div className="fr-field">
          <label className="sr-only" htmlFor={`${id}-in`}>{title}</label>
          <input id={`${id}-in`} type="date" value={value} aria-invalid={error ? true : undefined}
            onChange={(e) => { setValue(e.target.value); setError(''); if (state) reset(); }} />
          <MiniButton state={state} doneLabel={t('fr.saved')} haptic="confirm" onClick={save}>{t('tg.save')}</MiniButton>
        </div>
        {error && <p className="fr-line-fail" role="alert">{error}</p>}
        {now && <Pressable className="fr-tl" haptic="tick" onClick={clear}>{t('fr.clear')}</Pressable>}
      </form>
    </SheetShell>
  );
}

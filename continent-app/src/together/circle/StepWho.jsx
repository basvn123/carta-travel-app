import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { formatMoney } from '../../lib/money.js';
import { circleLink } from '../../auth/circles.js';
import { firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { SeatFace, withSeats, GroupLinkBar } from '../ui/Seats.jsx';
import { MiniButton, useSend } from '../ui/MiniButton.jsx';
import { UndoLine } from '../ui/UndoLine.jsx';
import { usePending } from '../usePending.js';
import { togetherActions } from '../useTogether.js';
import { setCircleReply, setCircleReplyBy, setCircleLimit, LIMIT_MAX } from './circlePlans.js';

/**
 * Step 1 of a circle, Who (K1, reel tabs v2, checkpoint E,
 * `friends-circle-1-who.png`): the ring of faces, you on top, each with a
 * name and their airport; the count of who is in at its middle.
 *
 * As the app has it today (078): joined wears the terracotta tick, invited is
 * the dashed open face, and "in" counts the joined. With migration 080
 * applied (`plan.ready`, circlePlans.js) a face also says maybe (?) or out
 * (the cross), and two facts stand under the ring: "Reply by" (the owner
 * sets it) and "My limit" (yours alone); "Change" turns your own answer.
 * Without 080 none of these is drawn. "A tie: Bas decides" is never drawn.
 *
 * Nudge one person: the Costs tab's nudge path (a message by WhatsApp, a
 * text, the share sheet or the clipboard, nothing stored), with the circle's
 * link; the pill nudges the first person not in yet, a tap on any open face
 * nudges that one.
 */
const eur = (n) => formatMoney(n, { precision: 'whole' });
// "6 June" (the picture's order, as Done's dates): a circle's Reply by and Vote by, as the owner set them.
// eslint-disable-next-line react-refresh/only-export-components -- shared with Where's Vote by
export const dayMonth = (iso, lang) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

function stateOf(m, plan) {
  const r = plan.ready ? plan.replies[m.userId] : null;
  if (r === 'out') return 'out';
  if (r === 'maybe') return 'maybe';
  return m.status === 'joined' ? 'in' : 'open';
}

export function StepWho({ c, me, plan, onGone }) {
  const { t, lang } = useI18n();
  const [nudge, setNudge] = useState(null);
  const [sheet, setSheet] = useState('');
  const changeRef = useRef(null);
  const [replyState, runReply] = useSend();
  const mine = c.members.find((m) => m.userId === me) || null;
  const people = [...(mine ? [mine] : []), ...c.members.filter((m) => m.userId !== me)];
  const states = new Map(people.map((m) => [m.userId, stateOf(m, plan)]));
  const inN = people.filter((m) => states.get(m.userId) === 'in').length;
  const myState = mine ? states.get(me) : 'open';
  const joined = mine?.status === 'joined';
  const isOwner = c.ownerId === me;
  const canNudge = (m) => joined && m.userId !== me && (states.get(m.userId) === 'open' || states.get(m.userId) === 'maybe');
  const first = people.find(canNudge) || null;
  // Named seats stand in the ring after the members (083).
  const ring = withSeats(people, c.seats);
  const n = ring.length;
  const dateOf = (iso) => dayMonth(iso, lang);
  const word = { in: t('fr.whoIn'), open: t('fr.whoAsked'), maybe: t('fr.whoMaybe'), out: t('fr.whoOut') };
  // The invitation (my face open): "I am in" joins as today (respondCircle);
  // with 080 it also says "in". "Not for me" leaves after the undo line.
  const invited = mine?.status === 'invited';
  const owner = c.members.find((m) => m.userId === c.ownerId) || null;
  const pending = usePending();
  const [joinState, runJoin] = useSend();
  const join = () => runJoin(async () => {
    await togetherActions.respondCircle(c.id, true);
    if (plan.ready) { await setCircleReply(c.id, 'in'); await plan.reload(); }
  });
  const decline = () => pending.hold(`circle:${c.id}`, () => togetherActions.respondCircle(c.id, false).then(() => onGone?.()),
    t('fr.declinedInvite', { name: owner ? firstName(owner.name) : c.name }), t('fr.failLine'));
  const reply = (r) => {
    setSheet('');
    runReply(async () => { await setCircleReply(c.id, r); await plan.reload(); });
  };

  return (
    <>
      <div className="fr-who" style={{ '--who-n': n }}>
        <span className="fr-who-line" aria-hidden="true" />
        <p className="fr-who-ctr">
          <b className="num">{inN}</b>
          <span>{t('fr.ofIn', { total: n })}</span>
        </p>
        <ul className="fr-who-l" aria-label={t('fr.stepWho')}>
          {ring.map((m, i) => {
            const a = (i / Math.max(n, 1)) * 2 * Math.PI - Math.PI / 2;
            const at = { left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 40 * Math.sin(a)}%` };
            if (m.seat) {
              return (
                <li key={m.userId} className="fr-who-p is-seat" style={at}>
                  <span className="fr-who-face"><SeatFace name={m.name} /></span>
                  <b>{firstName(m.name)}</b>
                  <span className="sr-only">{t('ng.viaLink')}</span>
                </li>
              );
            }
            const st = states.get(m.userId);
            const name = m.userId === me ? t('tg.you') : firstName(m.name);
            const face = (
              <span className="fr-who-face">
                <Face id={m.userId} me={me} name={m.name} emoji={m.emoji} size="m" state={st === 'open' ? 'open' : ''} />
                {st !== 'open' && (
                  <span className={`fr-who-mark is-${st}`} aria-hidden="true">
                    {st === 'in' ? <HouseIcon.check size={12} /> : st === 'out' ? <HouseIcon.close size={12} /> : '?'}
                  </span>
                )}
              </span>
            );
            return (
              <li key={m.userId} className={`fr-who-p is-${st}`} style={at}>
                {canNudge(m) ? (
                  <Pressable className="fr-who-tap" haptic="tick" aria-haspopup="dialog" onClick={() => setNudge(m)}>
                    {face}
                    <span className="sr-only">{t('fr.nudgeWho', { who: firstName(m.name) })}</span>
                  </Pressable>
                ) : face}
                <b>{name}</b>
                {m.homeAirport && <small>{m.homeAirport}</small>}
                <span className="sr-only">{word[st]}</span>
              </li>
            );
          })}
        </ul>
      </div>

      {joined && <GroupLinkBar kind="circle" group={c} title={c.name} />}

      {plan.ready && (joined || plan.replyBy) && (
        <div className="fr-facts">
          {(plan.replyBy || isOwner) && (
            <Fact icon={<HouseIcon.whenDates size={20} />} label={t('fr.replyBy')} value={plan.replyBy ? dateOf(plan.replyBy) : t('fr.set')}
              onClick={isOwner ? () => setSheet('replyby') : null} />
          )}
          {joined && (
            <Fact icon={<HouseIcon.coin size={20} />} label={t('fr.myLimit')} value={plan.limit != null ? eur(plan.limit) : t('fr.set')}
              onClick={() => setSheet('limit')} />
          )}
        </div>
      )}

      {mine && joined && (
        <p className="fr-youin" role="status">
          {myState === 'in' && <HouseIcon.check size={16} />}
          <span>{t(myState === 'out' ? 'fr.youOut' : myState === 'maybe' ? 'fr.youMaybe' : 'fr.youIn')}</span>
          {plan.ready && (
            <Pressable ref={changeRef} className="fr-tl" haptic="tick" aria-haspopup="menu" onClick={() => setSheet('reply')}>
              {replyState === 'working' ? t('fr.saving') : t('fr.change')}
            </Pressable>
          )}
        </p>
      )}
      {replyState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}

      {invited && (
        <div className="fr-circle-foot fr-join">
          <p className="fr-youin" role="status">{t('fr.circleAsks', { name: owner ? firstName(owner.name) : c.name })}</p>
          <Button variant="primary" go block haptic="confirm" loading={joinState === 'working'} state={joinState === 'failed' ? 'failed' : null}
            onClick={join}>
            {joinState === 'failed' ? t('fr.tryAgain') : t('fr.iAmIn')}
          </Button>
          <span className="fr-join-q">
            {plan.ready && <Pressable className="fr-quiet-btn" haptic="tick" onClick={() => runReply(async () => { await setCircleReply(c.id, 'maybe'); await plan.reload(); })}>{t('fr.maybe')}</Pressable>}
            <Pressable className="fr-quiet-btn" haptic="tick" onClick={decline}>{t('fr.notForMe')}</Pressable>
          </span>
          {joinState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
        </div>
      )}
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />

      {first && (
        <div className="fr-circle-foot">
          <Button variant="primary" go block className="fr-nudge-go" haptic="tick" aria-haspopup="dialog" onClick={() => setNudge(first)}>
            {t('fr.nudgeWho', { who: firstName(first.name) })}
          </Button>
        </div>
      )}

      {nudge && <NudgeSheet c={c} person={nudge} me={me} onClose={() => setNudge(null)} />}
      {sheet === 'reply' && (
        <MenuSheet title={t('fr.yourAnswer')} labelId="fr-reply-h" onClose={() => { setSheet(''); changeRef.current?.focus?.(); }}>
          <MenuRow icon={<HouseIcon.check size={20} />} onClick={() => reply('in')}>{t('fr.iAmIn')}</MenuRow>
          <MenuRow icon={<span aria-hidden="true">?</span>} onClick={() => reply('maybe')}>{t('fr.maybe')}</MenuRow>
          <MenuRow icon={<HouseIcon.close size={20} />} onClick={() => reply('out')}>{t('fr.notForMe')}</MenuRow>
        </MenuSheet>
      )}
      {sheet === 'limit' && <LimitSheet c={c} me={me} plan={plan} onClose={() => setSheet('')} />}
      {sheet === 'replyby' && (
        <DateBySheet title={t('fr.replyBy')} id="fr-replyby" value={plan.replyBy} reload={plan.reload}
          save={(d) => setCircleReplyBy(c.id, d)} onClose={() => setSheet('')} />
      )}
    </>
  );
}

function Fact({ icon, label, value, onClick }) {
  const inner = (
    <>
      <i aria-hidden="true">{icon}</i>
      <small>{label}</small>
      <b className="num">{value}</b>
    </>
  );
  return onClick
    ? <Pressable className="fr-fact is-btn" haptic="tick" aria-haspopup="dialog" onClick={onClick}>{inner}</Pressable>
    : <span className="fr-fact">{inner}</span>;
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

/** "My limit": the most you want to spend on the whole trip, a person. */
function LimitSheet({ c, me, plan, onClose }) {
  const { t } = useI18n();
  const [value, setValue] = useState(plan.limit != null ? String(plan.limit) : '');
  const [error, setError] = useState('');
  const [state, run, reset] = useSend();
  const save = async (e) => {
    e?.preventDefault?.();
    const v = Number(value.replace(/[^0-9]/g, ''));
    if (!(v >= 1 && v <= LIMIT_MAX)) { setError(t('fr.limitBad')); return; }
    setError('');
    if (await run(async () => { await setCircleLimit(c.id, me, v); await plan.reload(); })) return;
    setError(t('fr.failLine'));
  };
  const clear = async () => {
    if (await run(async () => { await setCircleLimit(c.id, me, null); await plan.reload(); })) setValue('');
    else setError(t('fr.failLine'));
  };
  return (
    <SheetShell title={t('fr.myLimit')} labelId="fr-limit-h" width={440} className="fr-limit" onClose={onClose}>
      <form className="fr-pay" onSubmit={save} noValidate>
        <p className="fr-limit-l" id="fr-limit-d">{t('fr.limitLine')}</p>
        <div className="fr-field">
          <label className="sr-only" htmlFor="fr-limit-in">{t('fr.myLimit')}</label>
          <input id="fr-limit-in" type="text" inputMode="numeric" value={value} maxLength={6} placeholder={eur(500)}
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

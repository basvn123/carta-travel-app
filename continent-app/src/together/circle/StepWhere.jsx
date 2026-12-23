import React, { useEffect, useMemo, useRef, useState } from 'react';
import { prefersReducedMotion, tokenMs } from '../../lib/motion.js';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Skeleton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { LockIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { formatMoney } from '../../lib/money.js';
import { haptic } from '../../lib/haptics.js';
import { favDestIds } from '../../lib/favorites.js';
import { googleFlightsLink } from '../../lib/transportLinks.js';
import { rankProposals, nextVote } from '../../lib/circles/rank.js';
import { togetherActions } from '../useTogether.js';
import { firstName, dateLocale } from '../parts.jsx';
import { placeOf, airportsOf } from '../vrienden.js';
import { IS_FRIENDS_MOCK } from '../friendsMock.js';
import { Face } from '../ui/Face.jsx';
import { UndoLine } from '../ui/UndoLine.jsx';
import { useSend } from '../ui/MiniButton.jsx';
import { usePending } from '../usePending.js';
import { whereView, leaderAfter, allIn, deckOf, standRows, goodInMonth } from './whereView.js';
import { votesIn } from './votesIn.js';
import { SideBySide } from './SideBySide.jsx';
import { DateBySheet, dayMonth } from './StepWho.jsx';
import { setCircleVoteBy } from './circlePlans.js';
import { VoteClock, VoteClockSet, VoteByBar } from './VoteClock.jsx';
import { StandPlace } from './StandPlace.jsx';
import { FullScreen } from './FullScreen.jsx';
import { StepIcon } from './stepIcons.jsx';
import { usePlaceNames } from '../PlaceName.jsx';
import { cachedName } from '../placeNameCache.js';
import '../../styles/93-friends-r4-steps.css';
import '../../styles/95-friends-r5-steps.css';

/**
 * Step 3 of a group, Waar (K1, Friends round 4, comp v7 V7Waar and
 * V7Voorstel; round 5, comp v13 boards E, F and G and owner note 67 k and
 * l: Waar matters most, the clock sat in the middle, the Stand's place was
 * not worked out, Stel voor was a half sheet).
 *
 *   the clock bar  at the top (VoteClock.jsx): the ring of time left, "Stemmen
 *                 sluit over 2d 4u", the day and time; the owner's bar opens
 *                 the deadline sheet ("Wijzig"), and before a deadline asks
 *                 for one. Before 086 is live the owner keeps 080's "Vote
 *                 by" date as the same bar.
 *   the card      the next place you have not marked (deckOf): its photo,
 *                 "<naam> stelde voor", the name, the country, and the day
 *                 price ("per dag") only when the place has a real one. The card
 *                 swipes (right a heart, left a cross); the page does not.
 *                 Its cross and heart under it do the same.
 *   Stand         every place in rank (rankProposals, the owner's tie pick
 *                 on top through leadOf) as a ranking: the number, the
 *                 photo, the name, a bar of hearts over the joined members,
 *                 the faces of the hearts and their count. A tap opens the
 *                 place full screen (StandPlace.jsx): who wants it, the stay
 *                 and your flight as two tiles, the total of the real lines,
 *                 your heart and cross, the owner's pick at a tie, and Remove
 *                 (the proposer or the owner, behind the undo line) in its menu.
 *   Stel een plek voor  full screen (ProposeSheet): search on top, Bewaard as
 *                 a compact grid of three, and "Goed in <maand>" from Ontdek.
 *                 Explore's place page keeps "Stel voor in groep".
 *   Naast elkaar  the two leading places side by side (SideBySide)
 *
 * Voting closed (the owner, or the deadline; 086's guard refuses a vote
 * then) shows no card and says so; a refused vote steps back with a line.
 */
const eur = (n, lang) => formatMoney(n, { locale: lang, precision: 'whole' });
// The seam's saved places, so Bewaard has tiles without an account.
const MOCK_SAVED = ['LIS', 'SPU', 'gem:kotor', 'gem:ghent', 'OPO', 'SZG', 'NAP'];

export function StepWhere({ c, me, ranked, lead, win, name, destinations, costs, fares, isOwner, isMember, plan, favorites = null, onView }) {
  const { t, lang } = useI18n();
  const pending = usePending();
  const [sheet, setSheet] = useState('');
  const [open, setOpen] = useState('');
  const [fail, setFail] = useState('');
  const [live, setLive] = useState('');
  const proposeRef = useRef(null);
  const clockRef = useRef(null);
  const standRef = useRef(null);
  const shown = ranked.filter((p) => !pending.isHidden(p.id));
  const votes = c.votes.filter((v) => !pending.isHidden(v.proposal_id));
  const view = whereView(shown, votes, c.members);
  // The owner's tie pick stands first in the Stand, as it is the leader.
  const order = lead && shown[0] && lead.id !== shown[0].id ? [lead, ...shown.filter((p) => p.id !== lead.id)] : shown;
  const deck = deckOf(shown, me);
  const nameOf = (uid) => c.members.find((m) => m.userId === uid)?.name || '';
  const month = win ? Number(win.start.slice(5, 7)) : null;
  const mine = c.members.find((m) => m.userId === me) || null;
  const myAirport = mine?.homeAirport || '';
  const closed = Boolean(plan.votesClosedAt) || Boolean(plan.voteEndsAt && Date.parse(plan.voteEndsAt) <= Date.now());
  const canVote = isMember && !closed;
  const gate = votesIn({ members: c.members, votes });
  const joinedN = gate.voted.length + gate.owing.length;
  const rows = standRows(order, view.tally, joinedN);
  const figures = (p) => {
    const r = fares.rows.find((x) => x.id === p.id) || null;
    const fare = r ? (r.fares[me] ?? null) : null;
    const mins = r?.mins ? (r.mins[me] ?? null) : null;
    const dayEur = costs?.get?.(p.destId)?.dayEur;
    const day = Number.isFinite(dayEur) ? dayEur : null;
    const sum = allIn({ fare, dayEur: day, nights: win ? win.nights : null });
    const warm = month ? destinations?.[p.destId]?.taste?.tmax_by_month?.[month - 1] : null;
    return { sum, mins, dayEur: day, warm: Number.isFinite(warm) ? warm : null };
  };

  const vote = (p, pressed) => {
    const value = nextVote(p.mine, pressed);
    const before = ranked[0]?.id ?? null;
    const after = leaderAfter(rankProposals, c.proposals, c.votes, me, p.id, value);
    haptic(after !== before ? 'confirm' : 'tick');
    setFail('');
    setLive(value === 1 ? t('f4.gaveHeart', { place: name(p.destId) }) : value === -1 ? t('f4.gaveCross', { place: name(p.destId) }) : t('f4.tookBack', { place: name(p.destId) }));
    // The vote shows at once (voteCircle); a refused one steps back with a line.
    togetherActions.voteCircle(c.id, p.id, value)
      .catch((err) => setFail(/votes_closed/.test(String(err?.message || '')) ? t('f4.votesClosedLine') : t('fr.failLine')));
  };
  const remove = (p) => {
    setOpen('');
    pending.hold(p.id, () => togetherActions.unpropose(c.id, p.id), t('fr.removedPlace', { place: name(p.destId) }), t('fr.failLine'));
  };
  const [pickState, runPick] = useSend();
  const pickTie = (p) => runPick(async () => { await togetherActions.chooseCircleProposal(c.id, p.id); await plan.reload(); });

  // The clock bar: the owner sets it (086), a member reads it once set.
  // Before 086 the owner keeps 080's date as the same bar.
  let clock = null;
  if (plan.has086 && (plan.voteEndsAt || plan.votesClosedAt)) {
    clock = <VoteClock endsAt={plan.voteEndsAt} closedAt={plan.votesClosedAt} onOpen={isOwner ? () => setSheet('clock') : null} />;
  } else if (plan.has086 && isOwner) {
    clock = <VoteClockSet onOpen={() => setSheet('clock')} />;
  } else if (plan.ready && !plan.has086 && (plan.voteBy || isOwner)) {
    clock = <VoteByBar date={plan.voteBy ? dayMonth(plan.voteBy, lang) : ''} onOpen={isOwner ? () => setSheet('voteby') : null} />;
  }
  const clockRow = clock && <div className="f5t-clock-row" ref={clockRef}>{clock}</div>;
  const backToClock = () => clockRef.current?.querySelector('button')?.focus?.();

  const sheets = (
    <>
      {sheet === 'propose' && (
        <ProposeSheet c={c} destinations={destinations} favorites={favorites} costs={costs} month={month}
          onClose={() => { setSheet(''); proposeRef.current?.focus?.(); }} />
      )}
      {sheet === 'clock' && <DeadlineSheet c={c} plan={plan} onClose={() => { setSheet(''); backToClock(); }} />}
      {sheet === 'voteby' && (
        <DateBySheet title={t('fr.voteBy')} id="fr-voteby" value={plan.voteBy} reload={plan.reload}
          save={(d) => setCircleVoteBy(c.id, d)} onClose={() => { setSheet(''); backToClock(); }} />
      )}
    </>
  );

  // The clock above the deck comes with the group's plan read; drawn
  // before it, the deck jumped down when it arrived (verify_vrienden v4:
  // layout shift 0.13 to 0.19 on a phone). So the step waits for that one
  // read, holding the place of the clock bar and the card.
  if (!plan.settled) {
    return <Skeleton className="f4s-where-wait f5t-where-wait" h="var(--f4s-where-wait-h)" />;
  }

  if (!c.proposals.length || view.state === 'none') {
    return (
      <>
        {clockRow}
        <StateScreen className="fr-state f4s-state" picture={{ main: HouseIcon.pin, small: HouseIcon.plus }} line={t('fr.noPlace')}
          action={isMember ? { label: t('fr.proposePlace'), onClick: () => setSheet('propose'), haptic: 'tick' } : null} />
        {sheets}
        <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
      </>
    );
  }

  const top = deck[0] || null;
  const card = (p) => {
    const d = destinations?.[p.destId] || null;
    const { photo } = placeOf(destinations, [p.destId]);
    const by = c.members.find((m) => m.userId === p.createdBy) || null;
    const { dayEur } = figures(p);
    return { d, photo, by, dayEur, place: name(p.destId), country: countryName(d, lang) };
  };
  const openP = order.find((p) => p.id === open) || null;
  const flightLinkFor = (p) => {
    if (!win || !myAirport) return null;
    const d = destinations?.[p.destId] || null;
    const there = airportsOf(d, p.destId)[0] || '';
    return googleFlightsLink({ fromIata: myAirport, toIata: there, toCity: d?.city || name(p.destId), date: win.start, returnDate: win.end, lang });
  };

  return (
    <>
      {clockRow}

      {canVote && top ? (
        <SwipeDeck key={top.id} top={top} next={deck[1] || null} card={card} me={me} t={t} lang={lang}
          onVote={(value) => vote(top, value)} />
      ) : (
        <p className="f5t-done" role="status">
          <span className="f5t-done-ic" aria-hidden="true">{closed ? <LockIcon size={18} /> : <HouseIcon.check size={18} />}</span>
          {closed ? t('f4.votesClosedLine') : !isMember ? t('f4.joinToVote') : t('f4.allMarked')}
        </p>
      )}
      {fail && <p className="fr-line-fail" role="alert">{fail}</p>}
      <span className="vr-live" role="status" aria-live="polite">{live}</span>

      <section className="f5t-sect" aria-labelledby="f4s-stand-h" ref={standRef}>
        <div className="f5t-sect-row">
          <h2 className="f5t-sect-h" id="f4s-stand-h">{t('f4.stand')}</h2>
          {joinedN > 0 && <small className="f5t-sect-k num">{t('f5t.votedOf', { n: gate.voted.length, total: joinedN })}</small>}
        </div>
        <ul className="f5t-stand">
          {order.map((p, i) => {
            const { d, photo, place } = card(p);
            const tally = view.tally[p.id] || { for: [], against: [] };
            const row = rows[i];
            const said = [...tally.for.map((u) => firstName(nameOf(u))), ...tally.against.map((u) => t('fr.againstWho', { name: firstName(nameOf(u)) }))].join(', ');
            return (
              <li key={p.id} className={`f5t-rank${i === 0 ? ' is-first' : ''}`}>
                <Pressable className="f5t-rank-row" haptic="tick" aria-haspopup="dialog" data-place={p.id} onClick={() => setOpen(p.id)}>
                  <span className="f5t-rank-n num" aria-hidden="true">{row.rank}</span>
                  <span className="f5t-rank-ph">
                    <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="f5t-rank-img" maxWidth={240} sizes="56px" ratio={[1, 1]} />
                  </span>
                  <span className="f5t-rank-tx">
                    <span className="f5t-rank-top">
                      <b>{place}</b>
                      {view.chip[p.id] && <small className="f5t-rank-chip">{t(view.chip[p.id] === 'tied' ? 'fr.tied' : 'vr.leads')}</small>}
                      {tally.for.length > 0 && (
                        <span className="f5t-rank-faces" aria-hidden="true">
                          {tally.for.slice(0, 3).map((u) => <Face key={u} id={u} me={me} name={nameOf(u)} size="xs" />)}
                        </span>
                      )}
                    </span>
                    <span className="f5t-rank-bar" aria-hidden="true"><i style={{ '--w': row.share }} /></span>
                  </span>
                  <span className="f5t-rank-hearts num" aria-hidden="true"><StepIcon.heart size={16} />{row.hearts}</span>
                  <span className="sr-only">{said || t('f4.noMarks')}</span>
                </Pressable>
              </li>
            );
          })}
        </ul>
      </section>

      {isMember && (
        <Pressable ref={proposeRef} className="f5t-wide f5t-propose-go" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('propose')}>
          <HouseIcon.plus size={22} />{t('fr.proposePlace')}
        </Pressable>
      )}
      {shown.length > 1 && (
        <Pressable className="f5t-wide is-quiet f5t-sbs-go" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('sbs')}>
          <HouseIcon.listRows size={20} />{t('fr.sideBySide')}
        </Pressable>
      )}
      {isOwner && lead && win && view.state !== 'nobody' && (
        <Button variant="secondary" block haptic="tick" className="f4s-soft f4s-to-done" onClick={() => onView('circlepick', c.id)}>
          {t('fr.chooseN', { place: name(lead.destId), n: (view.tally[lead.id]?.for.length) || 0, total: view.total })}
        </Button>
      )}

      {sheets}
      {sheet === 'sbs' && shown.length > 1 && (
        <SideBySide month={month} onClose={() => setSheet('')} places={order.slice(0, 2).map((p) => {
          const d = destinations?.[p.destId] || null;
          const { photo } = placeOf(destinations, [p.destId]);
          const { sum, mins, dayEur, warm } = figures(p);
          const tally = view.tally[p.id] || { for: [], against: [] };
          return {
            id: p.id, name: name(p.destId), photo: { url: photo?.image?.url || null, city: d?.city, iso2: d?.iso2 },
            total: sum.total, complete: sum.complete, flight: sum.flight, day: dayEur, high: warm, minutes: mins,
            forN: tally.for.length, againstN: tally.against.length,
          };
        })} />
      )}
      {openP && (() => {
        const { d, photo, place, country } = card(openP);
        const tiedTop = view.state === 'tie' && view.chip[openP.id] === 'tied';
        const tiePick = isOwner && tiedTop && plan.has086 ? (
          <>
            <Pressable className="f5t-wide is-quiet" haptic="confirm" aria-pressed={plan.chosenId === openP.id} onClick={() => pickTie(openP)}>
              <HouseIcon.check size={20} />{plan.chosenId === openP.id ? t('f4.picked') : t('f4.pickThis')}
            </Pressable>
            {pickState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
          </>
        ) : null;
        return (
          <StandPlace p={openP} place={place} country={country} d={d} photo={photo} chip={view.chip[openP.id] || ''}
            tally={view.tally[openP.id] || { for: [], against: [] }} me={me} members={c.members} fig={figures(openP)}
            nights={win ? win.nights : null} flightLink={flightLinkFor(openP)} canVote={canVote} onVote={(value) => vote(openP, value)}
            canRemove={openP.createdBy === me || isOwner} onRemove={() => remove(openP)} tiePick={tiePick}
            onClose={() => {
              const id = openP.id;
              setOpen('');
              requestAnimationFrame(() => standRef.current?.querySelector(`[data-place="${id}"]`)?.focus?.());
            }} />
        );
      })()}
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
    </>
  );
}

/**
 * The card and the one behind it. Only the card swipes: a horizontal drag
 * past a third of its width (or 90 px) votes, a vertical one scrolls the
 * page (touch-action: pan-y). The heart and the cross under it are the same
 * votes for a mouse, a keyboard and a screen reader.
 */
function SwipeDeck({ top, next, card, me, t, lang, onVote }) {
  const [dx, setDx] = useState(0);
  const [fly, setFly] = useState(0);
  const drag = useRef(null);
  const timer = useRef(0);
  const box = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const a = card(top);
  const b = next ? card(next) : null;
  const commit = (value) => {
    if (fly) return;
    haptic('tick');
    if (prefersReducedMotion()) { onVote(value); return; }
    setFly(value);
    timer.current = setTimeout(() => onVote(value), tokenMs('--dur-3', 320));
  };
  const down = (e) => {
    if (fly || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false };
  };
  const move = (e) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const x = e.clientX - g.x0;
    if (!g.on) {
      if (Math.abs(x) < 8) return;
      if (Math.abs(e.clientY - g.y0) > Math.abs(x)) { drag.current = null; return; }
      g.on = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    setDx(x);
  };
  const up = (e) => {
    const g = drag.current;
    drag.current = null;
    if (!g || g.id !== e.pointerId || !g.on) return;
    const w = box.current?.offsetWidth || 300;
    if (Math.abs(dx) > Math.min(90, w / 3)) commit(dx > 0 ? 1 : -1);
    else setDx(0);
  };
  const x = fly ? fly * 140 : 0;
  const style = fly ? { '--dx': `${x}%`, '--rot': `${fly * 14}deg` } : { '--dx': `${dx}px`, '--rot': `${dx / 22}deg` };
  const lean = fly || (Math.abs(dx) > 40 ? Math.sign(dx) : 0);
  return (
    <div className="f4s-deck f5t-deck">
      <div className="f4s-deck-stack" ref={box}>
        {b && (
          <span className="f4s-card is-next" aria-hidden="true">
            <HeroImage url={b.photo?.image?.url || null} image={b.photo?.image} city={b.d?.city} iso2={b.d?.iso2} className="f4s-card-img" maxWidth={720} sizes="(min-width: 769px) 600px, 92vw" ratio={[1, 1]} />
          </span>
        )}
        <article className={`f4s-card is-top${dx || fly ? ' is-moving' : ''}${fly ? ' is-flying' : ''}`} style={style} aria-labelledby={`f4s-card-${top.id}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDx(0); }}>
          <HeroImage url={a.photo?.image?.url || null} image={a.photo?.image} city={a.d?.city} iso2={a.d?.iso2} className="f4s-card-img" maxWidth={1080} sizes="(min-width: 769px) 600px, 92vw" ratio={[1, 1]} />
          <span className="f4s-card-shade" aria-hidden="true" />
          {a.by && (
            <span className="f5t-card-by">
              <Face id={a.by.userId} me={me} name={a.by.name} emoji={a.by.emoji} size="xs" />
              {a.by.userId === me ? t('f4.youProposed') : t('f4.proposedBy', { name: firstName(a.by.name) })}
            </span>
          )}
          <span className="f4s-card-t">
            <b id={`f4s-card-${top.id}`}>{a.place}</b>
            {a.country && <small>{a.country}</small>}
          </span>
          {a.dayEur != null && (
            <span className="f4s-card-fig f5t-card-fig num">
              {eur(a.dayEur, lang)}
              <small>{t('f5t.perDay')}</small>
            </span>
          )}
          {lean !== 0 && (
            <span className={`f4s-card-stamp ${lean > 0 ? 'is-for' : 'is-against'}`} aria-hidden="true">
              {lean > 0 ? <HouseIcon.heartSolid size={30} /> : <HouseIcon.close size={30} />}
            </span>
          )}
        </article>
      </div>
      <div className="f4s-twins">
        <Pressable className="f4s-twin is-against" haptic="tick" aria-label={t('fr.againstPlace', { place: a.place })} onClick={() => commit(-1)}>
          <HouseIcon.close size={26} />
        </Pressable>
        <Pressable className="f4s-twin is-for" haptic="tick" aria-label={t('fr.forPlace', { place: a.place })} onClick={() => commit(1)}>
          <HouseIcon.heartSolid size={28} />
        </Pressable>
      </div>
    </div>
  );
}

/** The owner's deadline for voting: a day and a time (086's vote_ends_at),
 *  cleared with Wissen; while voting is closed, "Weer openen". */
function DeadlineSheet({ c, plan, onClose }) {
  const { t } = useI18n();
  const pad = (n) => String(n).padStart(2, '0');
  const cur = plan.voteEndsAt ? new Date(plan.voteEndsAt) : null;
  const [date, setDate] = useState(cur ? `${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}` : '');
  const [time, setTime] = useState(cur ? `${pad(cur.getHours())}:${pad(cur.getMinutes())}` : '20:00');
  const [error, setError] = useState('');
  const [state, run] = useSend();
  const save = async (e) => {
    e?.preventDefault?.();
    const at = new Date(`${date}T${time || '20:00'}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(at.getTime())) { setError(t('fr.dateBad')); return; }
    setError('');
    if (await run(async () => { await togetherActions.setCircleVoteEnd(c.id, at.toISOString()); await plan.reload(); })) onClose();
    else setError(t('fr.failLine'));
  };
  const clear = async () => {
    if (await run(async () => { await togetherActions.setCircleVoteEnd(c.id, null); await plan.reload(); })) onClose();
    else setError(t('fr.failLine'));
  };
  const reopen = async () => {
    if (await run(async () => { await togetherActions.closeCircleVotes(c.id, false); await plan.reload(); })) onClose();
    else setError(t('fr.failLine'));
  };
  return (
    <SheetShell title={t('f4.deadlineTitle')} labelId="f4s-deadline-h" width={440} className="f4s-deadline" onClose={onClose}>
      <form className="f4s-deadline-f" onSubmit={save} noValidate>
        <label className="f4s-field"><span>{t('f4.deadlineDay')}</span>
          <input type="date" value={date} aria-invalid={error ? true : undefined} onChange={(e) => { setDate(e.target.value); setError(''); }} /></label>
        <label className="f4s-field"><span>{t('f4.deadlineTime')}</span>
          <input type="time" value={time} onChange={(e) => { setTime(e.target.value); setError(''); }} /></label>
        {error && <p className="fr-line-fail" role="alert">{error}</p>}
        <Button type="submit" variant="primary" block haptic="confirm" loading={state === 'working'} onClick={save}>{t('f4.save')}</Button>
        <span className="f4s-deadline-q">
          {plan.voteEndsAt && <Pressable className="f4s-quiet-link" haptic="tick" onClick={clear}>{t('fr.clear')}</Pressable>}
          {plan.votesClosedAt && <Pressable className="f4s-quiet-link" haptic="tick" onClick={reopen}>{t('f4.reopen')}</Pressable>}
        </span>
      </form>
    </SheetShell>
  );
}

function countryName(d, lang) {
  if (!d) return '';
  try {
    if (d.iso2) return new Intl.DisplayNames([lang], { type: 'region' }).of(String(d.iso2).toUpperCase()) || d.country || '';
  } catch { /* an old engine keeps the catalogue's name */ }
  return d.country || '';
}

/**
 * Stel een plek voor, full screen (comp v13 board G; owner note 67 l: the
 * half sheet becomes the whole screen, and Bewaard took too much
 * scrolling). Close, the title and the group's name; the search on top
 * (the catalogue by the start of a town's name, in English or the reader's
 * own); Bewaard | Ontdek: your saved places as a compact grid of three
 * photo tiles with a plus or a tick, and Ontdek's places good in the trip's
 * month (goodInMonth; this month while there is no window), the best two
 * also under Bewaard. A tap proposes and the screen stays; the sticky
 * "Klaar, <n> voorgesteld" leaves.
 *
 * A group trip's "Add a place" (GroupTrips.jsx) passes its own `taken` ids
 * and `add` call (togetherActions.addOption): no Bewaard and no Ontdek, and
 * a pick closes the screen, as before.
 */
export function ProposeSheet({ c = null, destinations, favorites = null, onClose, taken: takenIds = null, add = null, title = '', costs = null, month = null }) {
  const { t, lang } = useI18n();
  const saved = useMemo(() => {
    if (add) return [];
    const ids = favDestIds(favorites);
    const list = (ids.length || !IS_FRIENDS_MOCK ? ids : MOCK_SAVED).map((id) => destinations?.[id]).filter((d) => d?.city);
    return list.slice(0, 24);
  }, [add, favorites, destinations]);
  const inMonth = month || (new Date().getUTCMonth() + 1);
  const takenList = takenIds || c?.proposals.map((p) => p.destId) || [];
  const takenKey = takenList.join('|');
  const taken = useMemo(() => new Set(takenKey.split('|')), [takenKey]);
  // Places proposed in this visit stay in Ontdek with their tick, so the
  // list does not jump under the thumb.
  const [mine, setMine] = useState([]);
  const good = useMemo(() => {
    if (add) return [];
    const skip = takenKey.split('|').filter((id) => id && !mine.includes(id));
    return goodInMonth(destinations, inMonth, { skip, limit: 12 });
  }, [add, destinations, inMonth, takenKey, mine]);
  const [tab, setTab] = useState(saved.length || add ? 'saved' : 'discover');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [failed, setFailed] = useState(false);
  const closeRef = useRef(null);
  const hits = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (k.length < 2 || !destinations) return [];
    const out = [];
    for (const d of Object.values(destinations)) {
      if (!d?.city || (add && taken.has(d.id))) continue;
      // The catalogue's English name, or the reader's own once it is known
      // ("Florenz" finds Florence for a German reader).
      const own = lang !== 'en' ? cachedName(d.id, lang) : null;
      if (d.city.toLowerCase().startsWith(k) || (own && own.toLowerCase().startsWith(k))) out.push(d);
      if (out.length >= 6) break;
    }
    return out;
  }, [q, destinations, taken, add, lang]);
  const savedIds = new Set(saved.map((d) => d.id));
  const tips = good.filter((d) => !savedIds.has(d.id)).slice(0, 2);
  // Every tile and row in the reader's language (K1 round 4 follow-up: the
  // tiles printed the catalogue's English "Florence" to a Dutch reader).
  const name = usePlaceNames(destinations, [...saved.map((d) => d.id), ...hits.map((d) => d.id), ...good.map((d) => d.id)]);
  const monthName = new Intl.DateTimeFormat(dateLocale(lang), { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2027, inMonth - 1, 15)));
  const pick = async (d) => {
    if (busy || taken.has(d.id)) return;
    setBusy(d.id);
    setFailed(false);
    try {
      await (add ? add(d.id) : togetherActions.propose(c.id, d.id));
      setBusy('');
      if (add) { onClose(); return; }
      setMine((cur) => [...cur, d.id]);
    } catch {
      setFailed(true);
      setBusy('');
    }
  };
  const mark = (d) => (busy === d.id ? <span className="fr-mini-spin" /> : taken.has(d.id) ? <HouseIcon.check size={16} /> : <HouseIcon.plus size={16} />);
  const tile = (d) => {
    const done = taken.has(d.id);
    return (
      <li key={d.id}>
        <Pressable className={`f5t-tile3${done ? ' is-done' : ''}`} haptic={done ? null : 'confirm'} aria-busy={busy === d.id || undefined}
          aria-disabled={done || undefined} aria-label={done ? `${name(d.id, d.city)}, ${t('f4.proposed')}` : t('f4.proposeThis', { place: name(d.id, d.city) })}
          onClick={() => pick(d)}>
          <HeroImage url={d.image?.url || null} image={d.image} city={d.city} iso2={d.iso2} className="f5t-tile3-img" maxWidth={360} sizes="(min-width: 769px) 200px, 31vw" ratio={[1, 1]} />
          <span className="f5t-tile3-shade" aria-hidden="true" />
          <span className="f5t-tile3-mark" aria-hidden="true">{mark(d)}</span>
          <b className="f5t-tile3-t">{name(d.id, d.city)}</b>
        </Pressable>
      </li>
    );
  };
  const row = (d) => {
    const done = taken.has(d.id);
    const warm = d.taste?.tmax_by_month?.[inMonth - 1];
    const day = costs?.get?.(d.id)?.dayEur;
    const facts = [Number.isFinite(warm) ? t('fr.deg', { c: Math.round(warm) }) : '', Number.isFinite(day) ? t('fr.aDay', { price: eur(day, lang) }) : '']
      .filter(Boolean).join(', ');
    return (
      <li key={d.id}>
        <Pressable className={`f5t-prow${done ? ' is-done' : ''}`} haptic={done ? null : 'confirm'} aria-busy={busy === d.id || undefined}
          aria-disabled={done || undefined} onClick={() => pick(d)}>
          <HeroImage url={d.image?.url || null} image={d.image} city={d.city} iso2={d.iso2} className="f5t-prow-img" maxWidth={200} sizes="56px" ratio={[1, 1]} />
          <span className="f5t-prow-t">
            <b>{name(d.id, d.city)}</b>
            <small className="num">{facts || countryName(d, lang)}</small>
          </span>
          <span className="f5t-prow-mark" aria-hidden="true">{mark(d)}</span>
          <span className="sr-only">{done ? t('f4.proposed') : t('f4.proposeThis', { place: name(d.id, d.city) })}</span>
        </Pressable>
      </li>
    );
  };
  const searching = q.trim().length >= 2;

  return (
    <FullScreen labelId="fr-propose-h" className="f5t-propose" onClose={onClose} initialFocusRef={closeRef}>
      {(close) => (
        <>
          <div className="f5t-full-in">
            <header className="f4s-head f5t-full-head">
              <Pressable ref={closeRef} className="fr-disc f4s-disc" haptic="tick" aria-label={t('detail.close')} onClick={close}>
                <HouseIcon.close size={20} />
              </Pressable>
              <span className="f4s-head-tx">
                <h1 className="f4s-h" id="fr-propose-h">{title || t('fr.proposePlace')}</h1>
                {c?.name && <span className="f4s-sub">{c.name}</span>}
              </span>
              <span aria-hidden="true" />
            </header>
            <label className="f5t-search">
              <HouseIcon.search size={20} />
              <span className="sr-only">{t('vr.findPlace')}</span>
              <input type="text" inputMode="search" enterKeyHint="search" autoComplete="off" value={q} placeholder={t('vr.findPlace')} onChange={(e) => setQ(e.target.value)} />
            </label>

            {searching ? (
              hits.length > 0 ? <ul className="f5t-prows">{hits.map(row)}</ul> : <p className="f5t-quiet" role="status">{t('f5t.noHits')}</p>
            ) : !add && (
              <>
                <div className="f5t-seg" role="tablist" aria-label={t('fr.proposePlace')}>
                  <Pressable role="tab" className="f5t-seg-b" haptic="tick" aria-selected={tab === 'saved'} onClick={() => setTab('saved')}>{t('f4.saved')}</Pressable>
                  <Pressable role="tab" className="f5t-seg-b" haptic="tick" aria-selected={tab === 'discover'} onClick={() => setTab('discover')}>{t('f5t.discover')}</Pressable>
                </div>
                {tab === 'saved' ? (
                  <>
                    {saved.length > 0 ? <ul className="f5t-grid3">{saved.map(tile)}</ul> : <p className="f5t-quiet">{t('f5t.noSaved')}</p>}
                    {tips.length > 0 && (
                      <section className="f5t-sect" aria-labelledby="f5t-good-h">
                        <div className="f5t-sect-row">
                          <h2 className="f5t-sect-h" id="f5t-good-h">{t('rail.goodIn', { month: monthName })}</h2>
                          <small className="f5t-sect-k">{t('f5t.fromDiscover')}</small>
                        </div>
                        <ul className="f5t-prows">{tips.map(row)}</ul>
                      </section>
                    )}
                  </>
                ) : (
                  <section aria-labelledby="f5t-good-h2">
                    <h2 className="f5t-sect-h f5t-good-h" id="f5t-good-h2">{t('rail.goodIn', { month: monthName })}</h2>
                    {good.length > 0 ? <ul className="f5t-grid3">{good.map(tile)}</ul> : <p className="f5t-quiet">{t('f5t.noHits')}</p>}
                  </section>
                )}
              </>
            )}
            {failed && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
          </div>
          {!add && (
            <div className="f5t-full-foot">
              <Button variant="primary" block haptic="confirm" className="f5t-foot-go" onClick={close}>
                {mine.length ? t('f5t.doneN', { n: mine.length }) : t('f5t.done')}
              </Button>
            </div>
          )}
        </>
      )}
    </FullScreen>
  );
}

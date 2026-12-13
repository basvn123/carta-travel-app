import React, { useEffect, useMemo, useRef, useState } from 'react';
import { prefersReducedMotion, tokenMs } from '../../lib/motion.js';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Skeleton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ChevronDownIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { shortDuration } from '../../planner/finder/finderText.js';
import { formatMoney } from '../../lib/money.js';
import { haptic } from '../../lib/haptics.js';
import { favDestIds } from '../../lib/favorites.js';
import { rankProposals, nextVote } from '../../lib/circles/rank.js';
import { togetherActions } from '../useTogether.js';
import { firstName } from '../parts.jsx';
import { placeOf } from '../vrienden.js';
import { IS_FRIENDS_MOCK } from '../friendsMock.js';
import { Face } from '../ui/Face.jsx';
import { UndoLine } from '../ui/UndoLine.jsx';
import { useSend } from '../ui/MiniButton.jsx';
import { usePending } from '../usePending.js';
import { whereView, leaderAfter, allIn, deckOf } from './whereView.js';
import { SideBySide } from './SideBySide.jsx';
import { DateBySheet, dayMonth } from './StepWho.jsx';
import { setCircleVoteBy } from './circlePlans.js';
import { VoteClock } from './VoteClock.jsx';
import { usePlaceNames } from '../PlaceName.jsx';
import { cachedName } from '../placeNameCache.js';
import '../../styles/93-friends-r4-steps.css';

/**
 * Step 3 of a group, Waar (K1, Friends round 4, comp v7 V7Waar and
 * V7Voorstel; owner note 62 h: the ground as Reizen's, voting more
 * interactive with a deadline that feels near, proposing from Bewaard).
 *
 *   VoteClock     the ring to circles.vote_ends_at (086); the owner's ring
 *                 opens the deadline sheet. Before 086 is live the owner
 *                 keeps 080's "Vote by" date row instead.
 *   the card      the next place you have not marked (deckOf), its photo,
 *                 who proposed it and what it costs you all in. The card
 *                 swipes (right a heart, left a cross); the page does not
 *                 (owner-eye critic). Its button twins do the same.
 *   Stand         every place in rank (rankProposals, the owner's tie pick
 *                 on top through leadOf), with the faces of who gave a heart
 *                 and who a cross. A tap opens the place: what it costs you
 *                 (your flight, the stay, all in), its facts, your own heart
 *                 and cross to change your mark, Remove (the proposer or the
 *                 owner, behind the undo line), and the owner's pick at a tie.
 *   Stel voor     a sheet with Bewaard (photo tiles of your saved places)
 *                 and Zoeken (the catalogue by name). Explore's place page
 *                 keeps "Stel voor in groep" (ProposeInCircle.jsx).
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
  const shown = ranked.filter((p) => !pending.isHidden(p.id));
  const votes = c.votes.filter((v) => !pending.isHidden(v.proposal_id));
  const view = whereView(shown, votes, c.members);
  // The owner's tie pick stands first in the Stand, as it is the leader.
  const order = lead && shown[0] && lead.id !== shown[0].id ? [lead, ...shown.filter((p) => p.id !== lead.id)] : shown;
  const deck = deckOf(shown, me);
  const nameOf = (uid) => c.members.find((m) => m.userId === uid)?.name || '';
  const month = win ? Number(win.start.slice(5, 7)) : null;
  const monthName = month ? new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2027, month - 1, 15))) : '';
  const myAirport = c.members.find((m) => m.userId === me)?.homeAirport || '';
  const closed = Boolean(plan.votesClosedAt) || Boolean(plan.voteEndsAt && Date.parse(plan.voteEndsAt) <= Date.now());
  const canVote = isMember && !closed;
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

  // The clock: the owner sets it (086), a member reads it once set. Before 086
  // the owner keeps 080's date.
  let clock = null;
  if (plan.has086 && (plan.voteEndsAt || plan.votesClosedAt)) {
    clock = (
      <div ref={clockRef}>
        <VoteClock endsAt={plan.voteEndsAt} closedAt={plan.votesClosedAt} onOpen={isOwner ? () => setSheet('clock') : null} />
      </div>
    );
  } else if (plan.has086 && isOwner) {
    clock = (
      <Pressable ref={clockRef} className="f4s-soft-pill f4s-clock-set" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('clock')}>
        <HouseIcon.clock size={20} />{t('f4.setDeadline')}
      </Pressable>
    );
  } else if (plan.ready && !plan.has086 && (plan.voteBy || isOwner)) {
    clock = isOwner ? (
      <Pressable className="fr-voteby is-btn" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('voteby')}>
        <HouseIcon.whenDates size={18} /><span>{t('fr.voteBy')}</span>
        <b className="num">{plan.voteBy ? dayMonth(plan.voteBy, lang) : t('fr.set')}</b>
      </Pressable>
    ) : (
      <p className="fr-voteby"><HouseIcon.whenDates size={18} /><span>{t('fr.voteBy')}</span><b className="num">{dayMonth(plan.voteBy, lang)}</b></p>
    );
  }

  const sheets = (
    <>
      {sheet === 'propose' && (
        <ProposeSheet c={c} destinations={destinations} favorites={favorites} onClose={() => { setSheet(''); proposeRef.current?.focus?.(); }} />
      )}
      {sheet === 'clock' && <DeadlineSheet c={c} plan={plan} onClose={() => { setSheet(''); clockRef.current?.focus?.(); }} />}
      {sheet === 'voteby' && (
        <DateBySheet title={t('fr.voteBy')} id="fr-voteby" value={plan.voteBy} reload={plan.reload}
          save={(d) => setCircleVoteBy(c.id, d)} onClose={() => setSheet('')} />
      )}
    </>
  );

  // The clock above the deck comes with the group's plan read; drawn
  // before it, the deck jumped 180 px down when it arrived (verify_vrienden
  // v4: layout shift 0.13 to 0.19 on a phone). So the step waits for that
  // one read, holding the place of the clock and the card.
  if (!plan.settled) {
    return <Skeleton className="f4s-where-wait" h="var(--f4s-where-wait-h)" />;
  }

  if (!c.proposals.length || view.state === 'none') {
    return (
      <>
        {clock && <div className="f4s-clock-row">{clock}</div>}
        <StateScreen className="fr-state f4s-state" picture={{ main: HouseIcon.pin, small: HouseIcon.plus }} line={t('fr.noPlace')}
          action={isMember ? { label: t('f4.propose'), onClick: () => setSheet('propose'), haptic: 'tick' } : null} />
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
    const { sum } = figures(p);
    return { d, photo, by, sum, place: name(p.destId), country: countryName(d, lang) };
  };

  return (
    <>
      {clock && <div className="f4s-clock-row">{clock}</div>}

      {canVote && top ? (
        <SwipeDeck key={top.id} top={top} next={deck[1] || null} card={card} me={me} t={t} lang={lang}
          onVote={(value) => vote(top, value)} />
      ) : (
        <p className="f4s-deck-done" role="status">
          {closed ? t('f4.votesClosedLine') : !isMember ? t('f4.joinToVote') : t('f4.allMarked')}
        </p>
      )}
      {fail && <p className="fr-line-fail" role="alert">{fail}</p>}
      <span className="vr-live" role="status" aria-live="polite">{live}</span>

      <section className="f4s-sect" aria-labelledby="f4s-stand-h">
        <h2 className="f4s-sect-h" id="f4s-stand-h">{t('f4.stand')}</h2>
        <ul className="f4s-stand">
          {order.map((p, i) => {
            const { d, photo, place, country } = card(p);
            const tally = view.tally[p.id] || { for: [], against: [] };
            const isOpen = open === p.id;
            const { sum, mins, dayEur, warm } = figures(p);
            const tiedTop = view.state === 'tie' && view.chip[p.id] === 'tied';
            const canRemove = p.createdBy === me || isOwner;
            const said = [...tally.for.map((u) => firstName(nameOf(u))), ...tally.against.map((u) => t('fr.againstWho', { name: firstName(nameOf(u)) }))].join(', ');
            return (
              <li key={p.id} className={`f4s-rank${i === 0 ? ' is-first' : ''}${isOpen ? ' is-open' : ''}`}>
                <Pressable className="f4s-rank-row" haptic="tick" aria-expanded={isOpen} aria-controls={`f4s-rank-${p.id}`} onClick={() => setOpen(isOpen ? '' : p.id)}>
                  <span className="f4s-rank-ph">
                    <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="f4s-rank-img" maxWidth={240} sizes="60px" ratio={[1, 1]} />
                  </span>
                  <span className="f4s-rank-tx">
                    <b>{place}</b>
                    {view.chip[p.id] && <small>{t(view.chip[p.id] === 'tied' ? 'fr.tied' : 'vr.leads')}</small>}
                  </span>
                  <span className="f4s-rank-marks" aria-hidden="true">
                    {tally.for.length > 0 && (
                      <span className="f4s-mark is-for"><HouseIcon.heartSolid size={14} />
                        {tally.for.map((u) => <Face key={u} id={u} me={me} name={nameOf(u)} size="xs" />)}</span>
                    )}
                    {tally.against.length > 0 && (
                      <span className="f4s-mark is-against"><HouseIcon.close size={13} />
                        {tally.against.map((u) => <Face key={u} id={u} me={me} name={nameOf(u)} size="xs" />)}</span>
                    )}
                  </span>
                  <span className="sr-only">{said || t('f4.noMarks')}</span>
                  <ChevronDownIcon size={16} className="f4s-rank-chev" />
                </Pressable>
                {isOpen && (
                  <div className="f4s-rank-more" id={`f4s-rank-${p.id}`}>
                    {country && <p className="f4s-rank-country">{country}</p>}
                    <dl className="fr-dtl f4s-dtl">
                      <div><dt>{t('fr.yourFlight')}</dt><dd className="num">{sum.flight != null ? eur(sum.flight, lang) : t('fr.notYet')}</dd></div>
                      <div>
                        <dt>{win && Number.isFinite(dayEur)
                          ? t(win.nights === 1 ? 'fr.stayNight1' : 'fr.stayNights', { n: win.nights, price: eur(dayEur, lang) })
                          : t('fr.stayThere')}</dt>
                        <dd className="num">{sum.stay != null ? eur(sum.stay, lang) : t('fr.notYet')}</dd>
                      </div>
                      <div className="is-sum">
                        <dt>{t(sum.complete ? 'fr.allInYouCap' : 'fr.soFarYouCap')}</dt>
                        <dd className="num">{sum.total != null ? t('fr.about', { price: eur(sum.total, lang) }) : t('fr.notYet')}</dd>
                      </div>
                    </dl>
                    <ul className="fr-f3" aria-label={t('fr.factsOf', { place })}>
                      {Number.isFinite(mins) && mins > 0 && (
                        <li><HouseIcon.wayFly size={20} /><b className="num" aria-hidden="true">{shortDuration(t, mins)}</b>
                          <span className="sr-only">{t('fr.factFlight', { airport: myAirport, time: shortDuration(t, mins) })}</span></li>
                      )}
                      {Number.isFinite(warm) && (
                        <li><HouseIcon.weatherWarm size={20} /><b className="num" aria-hidden="true">{t('fr.deg', { c: Math.round(warm) })}</b>
                          <span className="sr-only">{t('fr.factWarm', { month: monthName, c: Math.round(warm) })}</span></li>
                      )}
                      {Number.isFinite(dayEur) && <li><HouseIcon.bookedSleep size={20} /><b className="num">{t('fr.aDay', { price: eur(dayEur, lang) })}</b></li>}
                    </ul>
                    <div className="f4s-rank-acts">
                      {canVote && (
                        <span className="fr-vote">
                          <Pressable className="fr-for f4s-for" aria-pressed={p.mine === 1} aria-label={t('fr.forPlace', { place })} onClick={() => vote(p, 1)}>
                            <HouseIcon.heartSolid size={18} />
                          </Pressable>
                          <Pressable className="fr-against" aria-pressed={p.mine === -1} aria-label={t('fr.againstPlace', { place })} onClick={() => vote(p, -1)}>
                            <HouseIcon.close size={18} />
                          </Pressable>
                        </span>
                      )}
                      {isOwner && tiedTop && plan.has086 && (
                        <Pressable className="f4s-soft-pill" haptic="confirm" aria-pressed={plan.chosenId === p.id} onClick={() => pickTie(p)}>
                          <HouseIcon.check size={18} />{plan.chosenId === p.id ? t('f4.picked') : t('f4.pickThis')}
                        </Pressable>
                      )}
                      {canRemove && (
                        <Pressable className="f4s-quiet-link" haptic="tick" onClick={() => remove(p)}>
                          <HouseIcon.bin size={18} />{t('vr.removeProposal', { place })}
                        </Pressable>
                      )}
                    </div>
                    {pickState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className={`f4s-where-acts${shown.length > 1 ? ' is-two' : ''}`}>
        {isMember && (
          <Pressable ref={proposeRef} className="f4s-soft-pill" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('propose')}>
            <HouseIcon.plus size={20} />{t('f4.propose')}
          </Pressable>
        )}
        {shown.length > 1 && (
          <Pressable className="f4s-soft-pill" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('sbs')}>
            <HouseIcon.listRows size={20} />{t('fr.sideBySide')}
          </Pressable>
        )}
      </div>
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
    <div className="f4s-deck">
      <div className="f4s-deck-stack" ref={box}>
        {b && (
          <span className="f4s-card is-next" aria-hidden="true">
            <HeroImage url={b.photo?.image?.url || null} image={b.photo?.image} city={b.d?.city} iso2={b.d?.iso2} className="f4s-card-img" maxWidth={720} sizes="(min-width: 769px) 600px, 92vw" ratio={[4, 5]} />
          </span>
        )}
        <article className={`f4s-card is-top${dx || fly ? ' is-moving' : ''}${fly ? ' is-flying' : ''}`} style={style} aria-labelledby={`f4s-card-${top.id}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDx(0); }}>
          <HeroImage url={a.photo?.image?.url || null} image={a.photo?.image} city={a.d?.city} iso2={a.d?.iso2} className="f4s-card-img" maxWidth={1080} sizes="(min-width: 769px) 600px, 92vw" ratio={[4, 5]} />
          <span className="f4s-card-shade" aria-hidden="true" />
          {a.by && (
            <span className="f4s-card-by">
              <Face id={a.by.userId} me={me} name={a.by.name} emoji={a.by.emoji} size="s" />
              {a.by.userId === me ? t('f4.youProposed') : t('f4.proposedBy', { name: firstName(a.by.name) })}
            </span>
          )}
          <span className="f4s-card-t">
            <b id={`f4s-card-${top.id}`}>{a.place}</b>
            {a.country && <small>{a.country}</small>}
          </span>
          <span className="f4s-card-fig num">
            {a.sum.total != null ? t('fr.about', { price: eur(a.sum.total, lang) }) : t('fr.notYet')}
            <small>{t(a.sum.complete ? 'fr.allInYou' : 'fr.soFarYou')}</small>
          </span>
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
 * Stel een plek voor (comp v7 V7Voorstel): Bewaard, your saved places as
 * photo tiles, one tap each (the sheet stays open, a proposed place wears
 * the tick and "Voorgesteld"); Zoeken, the catalogue by the start of a
 * town's name. A group trip's "Add a place" passes its own `taken` ids and
 * `add` call (togetherActions.addOption) and has no Bewaard, so there is
 * one sheet for both.
 */
export function ProposeSheet({ c = null, destinations, favorites = null, onClose, taken: takenIds = null, add = null, title = '' }) {
  const { t, lang } = useI18n();
  const saved = useMemo(() => {
    if (add) return [];
    const ids = favDestIds(favorites);
    const list = (ids.length || !IS_FRIENDS_MOCK ? ids : MOCK_SAVED).map((id) => destinations?.[id]).filter((d) => d?.city);
    return list.slice(0, 24);
  }, [add, favorites, destinations]);
  const [tab, setTab] = useState(saved.length ? 'saved' : 'search');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [failed, setFailed] = useState(false);
  const field = useRef(null);
  const takenList = takenIds || c?.proposals.map((p) => p.destId) || [];
  const takenKey = takenList.join('|');
  const taken = useMemo(() => new Set(takenKey.split('|')), [takenKey]);
  const hits = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (k.length < 2 || !destinations) return [];
    const out = [];
    for (const d of Object.values(destinations)) {
      if (!d?.city || taken.has(d.id)) continue;
      // The catalogue's English name, or the reader's own once it is known
      // ("Florenz" finds Florence for a German reader).
      const own = lang !== 'en' ? cachedName(d.id, lang) : null;
      if (d.city.toLowerCase().startsWith(k) || (own && own.toLowerCase().startsWith(k))) out.push(d);
      if (out.length >= 6) break;
    }
    return out;
  }, [q, destinations, taken, lang]);
  // Every tile and row in the reader's language (K1 round 4 follow-up: the
  // tiles printed the catalogue's English "Florence" to a Dutch reader).
  const name = usePlaceNames(destinations, [...saved.map((d) => d.id), ...hits.map((d) => d.id)]);
  const pick = async (d, stay = false) => {
    setBusy(d.id);
    setFailed(false);
    try {
      await (add ? add(d.id) : togetherActions.propose(c.id, d.id));
      setBusy('');
      if (!stay) onClose();
    } catch {
      setFailed(true);
      setBusy('');
    }
  };
  return (
    <SheetShell title={title || t('fr.proposePlace')} labelId="fr-propose-h" width={520} className="fr-propose f4s-propose" onClose={onClose}
      initialFocusRef={tab === 'search' ? field : null}>
      {saved.length > 0 && (
        <div className="f4s-seg" role="tablist" aria-label={t('fr.proposePlace')}>
          <Pressable role="tab" className="f4s-seg-b" haptic="tick" aria-selected={tab === 'saved'} onClick={() => setTab('saved')}>{t('f4.saved')}</Pressable>
          <Pressable role="tab" className="f4s-seg-b" haptic="tick" aria-selected={tab === 'search'} onClick={() => setTab('search')}>{t('f4.search')}</Pressable>
        </div>
      )}
      {tab === 'saved' && saved.length > 0 ? (
        <ul className="f4s-tiles">
          {saved.map((d) => {
            const done = taken.has(d.id);
            return (
              <li key={d.id}>
                <Pressable className={`f4s-tile${done ? ' is-done' : ''}`} haptic={done ? null : 'confirm'} aria-busy={busy === d.id || undefined}
                  aria-disabled={done || undefined} aria-label={done ? `${name(d.id, d.city)}, ${t('f4.proposed')}` : t('f4.proposeThis', { place: name(d.id, d.city) })}
                  onClick={() => { if (!done && !busy) pick(d, true); }}>
                  <HeroImage url={d.image?.url || null} image={d.image} city={d.city} iso2={d.iso2} className="f4s-tile-img" maxWidth={480} sizes="(min-width: 769px) 240px, 46vw" ratio={[1, 1]} />
                  <span className="f4s-tile-shade" aria-hidden="true" />
                  <span className="f4s-tile-mark" aria-hidden="true">
                    {busy === d.id ? <span className="fr-mini-spin" /> : done ? <HouseIcon.check size={18} /> : <HouseIcon.plus size={18} />}
                  </span>
                  <span className="f4s-tile-t"><b>{name(d.id, d.city)}</b>{done && <small>{t('f4.proposed')}</small>}</span>
                </Pressable>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <label className="fr-field fr-search">
            <HouseIcon.search size={18} />
            <span className="sr-only">{t('vr.findPlace')}</span>
            <input ref={field} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" value={q} placeholder={t('vr.findPlace')} onChange={(e) => setQ(e.target.value)} />
          </label>
          {hits.length > 0 && (
            <ul className="fr-prop-rows">
              {hits.map((d) => (
                <li key={d.id}>
                  <Pressable className="fr-prop-row" haptic="tick" aria-busy={busy === d.id} disabled={Boolean(busy)} onClick={() => pick(d)}>
                    <HeroImage url={d.image?.url || null} image={d.image} city={d.city} iso2={d.iso2} className="fr-prop-img" maxWidth={160} sizes="56px" ratio={[1, 1]} />
                    <span className="fr-prop-tx"><b>{name(d.id, d.city)}</b><small>{countryName(d, lang)}</small></span>
                    <span className="fr-prop-add" aria-hidden="true">{busy === d.id ? <span className="fr-mini-spin" /> : <HouseIcon.plus size={18} />}</span>
                  </Pressable>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {failed && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
    </SheetShell>
  );
}

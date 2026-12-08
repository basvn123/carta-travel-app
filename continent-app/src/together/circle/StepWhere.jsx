import React, { useEffect, useMemo, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../lib/motion.js';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ChevronDownIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { StrokeText } from '../../planner/flow/PlanStage.jsx';
import { shortDuration } from '../../planner/finder/finderText.js';
import { formatMoney } from '../../lib/money.js';
import { haptic } from '../../lib/haptics.js';
import { rankProposals, nextVote } from '../../lib/circles/rank.js';
import { togetherActions } from '../useTogether.js';
import { firstName } from '../parts.jsx';
import { placeOf } from '../vrienden.js';
import { Face } from '../ui/Face.jsx';
import { UndoLine } from '../ui/UndoLine.jsx';
import { usePending } from '../usePending.js';
import { whereView, leaderAfter, allIn } from './whereView.js';
import { SideBySide } from './SideBySide.jsx';
import { DateBySheet, dayMonth } from './StepWho.jsx';
import { setCircleVoteBy } from './circlePlans.js';

/**
 * Step 3 of a circle, Where, variant A (K1, reel tabs v2, checkpoint E,
 * `friends-circle-3-where-a*.png`). Each place is its photo with the faces
 * of who is for it (and, crossed, who is against) on the photo's edge and
 * the tally in words; under it ONE loud figure, what it costs you all in,
 * with its meaning at the figure, "For" and the cross; then at most three
 * small facts (your flight's length, the warmth that month, a day there).
 * A tap on the figure shows what it is made of. Every place has the same
 * structure.
 *
 *   all in, for you   your return fare from your airport plus the place's
 *                     day price for the circle's nights (`allIn`); a part
 *                     that is missing reads "Not yet" and stays out of the
 *                     sum, and the figure then says "so far"
 *   Leads, Tied       `whereView` over `rankProposals` (decision 3)
 *   the pill          the owner's Choose (same `onChoose`), "n of m" the
 *                     count of For; nobody voted, or a tie for someone who
 *                     is not the owner, is a status, not a button
 *
 * With migration 080 applied (`plan.ready`) "Vote by" stands under the
 * voters: the owner sets it (a date sheet, 080's circles.vote_by), the others
 * read it once set; without 080 it is not drawn.
 *
 * "A tie: Bas decides" is never drawn (owner NO). Remove a place is in the
 * place's "..." and waits behind the undo line (a delayed commit).
 */
const eur = (n, lang) => formatMoney(n, { locale: lang, precision: 'whole' });

export function StepWhere({ c, me, ranked, win, name, destinations, costs, fares, avgFor, isOwner, plan = null, onChoose }) {
  const { t, lang } = useI18n();
  const pending = usePending();
  const [voteBy, setVoteBy] = useState(false);
  const [open, setOpen] = useState('');
  // The opened price lines come into view above the pinned pill (the page's
  // scroll padding is the bar's height), never under it.
  useEffect(() => {
    if (!open) return;
    document.getElementById(`fr-dtl-${open}`)?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [open]);
  const [menu, setMenu] = useState(null);
  const [propose, setPropose] = useState(false);
  const [live, setLive] = useState('');
  const [fail, setFail] = useState('');
  const moreRefs = useRef({});
  const shown = ranked.filter((p) => !pending.isHidden(p.id));
  const view = whereView(shown, c.votes.filter((v) => !pending.isHidden(v.proposal_id)), c.members);
  const nameOf = (uid) => c.members.find((m) => m.userId === uid)?.name || '';
  const month = win ? Number(win.start.slice(5, 7)) : null;
  const monthName = month ? new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2027, month - 1, 15))) : '';
  const myAirport = c.members.find((m) => m.userId === me)?.homeAirport || '';
  const row = (pid) => fares.rows.find((r) => r.id === pid) || null;
  const [sbs, setSbs] = useState(false);
  // What a place costs me and its facts, one reading for the card and for
  // "See them side by side".
  const figures = (p) => {
    const r = row(p.id);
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
    setLive(t('vr.scoreOf', { place: name(p.destId), n: p.score - p.mine + value }));
    // The vote shows at once (voteCircle); a failed one steps back with a line.
    togetherActions.voteCircle(c.id, p.id, value).catch(() => setFail(t('fr.failLine')));
  };
  const remove = (p) => {
    setMenu(null);
    pending.hold(p.id, () => togetherActions.unpropose(c.id, p.id), t('fr.removedPlace', { place: name(p.destId) }), t('fr.failLine'));
  };

  if (!c.proposals.length || view.state === 'none') {
    return (
      <>
        <h2 className="fr-where-h"><StrokeText text={t('fr.whereQ')} /></h2>
        <StateScreen className="fr-state" picture={{ main: HouseIcon.pin, small: HouseIcon.plus }} line={t('fr.noPlace')}
          action={{ label: t('fr.proposePlace'), onClick: () => setPropose(true), haptic: 'tick' }} />
        {propose && <ProposeSheet c={c} destinations={destinations} onClose={() => setPropose(false)} />}
        <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
      </>
    );
  }

  let foot = null;
  if (isOwner && view.lead && win && view.state !== 'nobody') {
    foot = (
      <Button variant="primary" go block haptic="confirm" className="fr-choose" onClick={onChoose}>
        {t('fr.chooseN', { place: name(view.lead.destId), n: view.forLead, total: view.total })}
      </Button>
    );
  } else if (view.state === 'nobody') {
    foot = <p className="fr-where-wait" role="status">{t('fr.firstVote')}</p>;
  } else if (view.state === 'tie') {
    foot = <p className="fr-where-wait" role="status">{t('fr.tiedTop')}</p>;
  }

  return (
    <>
      <h2 className="fr-where-h"><StrokeText text={t('fr.whereQ')} /></h2>
      <div className="fr-voted">
        <span className="fr-voted-f" aria-hidden="true">
          {c.members.map((m) => (
            <Face key={m.userId} id={m.userId} me={me} name={m.name} emoji={m.emoji} size="s"
              state={view.voted.includes(m.userId) ? '' : 'open'} />
          ))}
        </span>
        <b className="num">{t('fr.nVoted', { n: view.voted.length, total: view.total })}</b>
      </div>
      {/* Vote by (080 only): the owner sets it here, the others read it. */}
      {plan?.ready && (plan.voteBy || isOwner) && (isOwner ? (
        <Pressable className="fr-voteby is-btn" haptic="tick" aria-haspopup="dialog" onClick={() => setVoteBy(true)}>
          <HouseIcon.whenDates size={18} /><span>{t('fr.voteBy')}</span>
          <b className="num">{plan.voteBy ? dayMonth(plan.voteBy, lang) : t('fr.set')}</b>
        </Pressable>
      ) : (
        <p className="fr-voteby"><HouseIcon.whenDates size={18} /><span>{t('fr.voteBy')}</span><b className="num">{dayMonth(plan.voteBy, lang)}</b></p>
      ))}
      {voteBy && (
        <DateBySheet title={t('fr.voteBy')} id="fr-voteby" value={plan.voteBy} reload={plan.reload}
          save={(d) => setCircleVoteBy(c.id, d)} onClose={() => setVoteBy(false)} />
      )}

      {shown.map((p) => {
        const place = name(p.destId);
        const d = destinations?.[p.destId] || null;
        const { photo } = placeOf(destinations, [p.destId]);
        const country = countryName(d, lang);
        const tally = view.tally[p.id] || { for: [], against: [] };
        const chip = view.chip[p.id];
        const { sum, mins, dayEur, warm } = figures(p);
        const avg = avgFor(p.id);
        const isOpen = open === p.id;
        const canRemove = p.createdBy === me || isOwner;
        return (
          <article key={p.id} className="fr-place" aria-labelledby={`fr-place-${p.id}`}>
            <div className="fr-place-ph">
              <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="fr-place-img"
                maxWidth={1280} sizes="(min-width: 769px) 640px, 92vw" ratio={[16, 9]} />
              {chip && <span className="fr-place-chip">{t(chip === 'tied' ? 'fr.tied' : 'vr.leads')}</span>}
              <span className="fr-place-t">
                {country && <small>{country}</small>}
                <b id={`fr-place-${p.id}`}>{place}</b>
              </span>
              {canRemove && (
                <Pressable className="fr-disc fr-on-photo" haptic="tick" aria-haspopup="menu" aria-label={t('fr.placeMore', { place })}
                  ref={(el) => { moreRefs.current[p.id] = el; }} onClick={() => setMenu(p)}>
                  <HouseIcon.more size={20} />
                </Pressable>
              )}
            </div>
            <div className="fr-tly">
              <span className="fr-tly-f" aria-hidden="true">
                {tally.for.map((u) => <Face key={u} id={u} me={me} name={nameOf(u)} size="tally" />)}
                {tally.against.map((u) => <Face key={u} id={u} me={me} name={nameOf(u)} size="tally" className="is-against" />)}
              </span>
              <b className="num">
                {tally.against.length ? t('fr.nForAgainst', { n: tally.for.length, m: tally.against.length }) : t('fr.nFor', { n: tally.for.length })}
              </b>
              <span className="sr-only">
                {[...tally.for.map((u) => firstName(nameOf(u))), ...tally.against.map((u) => t('fr.againstWho', { name: firstName(nameOf(u)) }))].join(', ')}
              </span>
            </div>
            <div className="fr-place-row">
              <Pressable className="fr-fig" haptic="tick" aria-expanded={isOpen} aria-controls={`fr-dtl-${p.id}`}
                onClick={() => setOpen(isOpen ? '' : p.id)}>
                <b className="num">{sum.total != null ? t('fr.about', { price: eur(sum.total, lang) }) : t('fr.notYet')}</b>
                <span>
                  {t(sum.complete ? 'fr.allInYou' : 'fr.soFarYou')}
                  <ChevronDownIcon size={14} className="fr-fig-chev" />
                </span>
              </Pressable>
              <span className="fr-vote">
                <Pressable className="fr-for" aria-pressed={p.mine === 1} aria-label={t('fr.forPlace', { place })} onClick={() => vote(p, 1)}>
                  <HouseIcon.check size={18} /><span aria-hidden="true">{t('fr.for')}</span>
                </Pressable>
                <Pressable className="fr-against" aria-pressed={p.mine === -1} aria-label={t('fr.againstPlace', { place })} onClick={() => vote(p, -1)}>
                  <HouseIcon.close size={18} />
                </Pressable>
              </span>
            </div>
            <ul className="fr-f3" aria-label={t('fr.factsOf', { place })}>
              {Number.isFinite(mins) && mins > 0 && (
                <li><HouseIcon.wayFly size={20} /><b className="num" aria-hidden="true">{shortDuration(t, mins)}</b>
                  <span className="sr-only">{t('fr.factFlight', { airport: myAirport, time: shortDuration(t, mins) })}</span></li>
              )}
              {Number.isFinite(warm) && (
                <li><HouseIcon.weatherWarm size={20} /><b className="num" aria-hidden="true">{t('fr.deg', { c: Math.round(warm) })}</b>
                  <span className="sr-only">{t('fr.factWarm', { month: monthName, c: Math.round(warm) })}</span></li>
              )}
              {Number.isFinite(dayEur) && (
                <li><HouseIcon.bookedSleep size={20} /><b className="num">{t('fr.aDay', { price: eur(dayEur, lang) })}</b></li>
              )}
            </ul>
            {isOpen && (
              <dl className="fr-dtl" id={`fr-dtl-${p.id}`}>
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
                {avg != null && <div className="is-q"><dt>{t('fr.groupAvg')}</dt><dd className="num">{eur(avg, lang)}</dd></div>}
              </dl>
            )}
          </article>
        );
      })}

      <div className={`fr-where-acts${shown.length > 1 ? ' is-two' : ''}`}>
        {shown.length > 1 && (
          <Pressable className="fr-quiet-pill fr-sbs-open" haptic="tick" aria-haspopup="dialog" onClick={() => setSbs(true)}>
            <HouseIcon.listRows size={18} />{t('fr.sideBySide')}
          </Pressable>
        )}
        <Pressable className="fr-quiet-pill" haptic="tick" onClick={() => setPropose(true)}>
          <HouseIcon.plus size={18} />{t('fr.proposePlace')}
        </Pressable>
      </div>
      {fail && <p className="fr-line-fail" role="alert">{fail}</p>}
      <span className="vr-live" role="status" aria-live="polite">{live}</span>
      {foot && <div className="fr-circle-foot fr-where-foot">{foot}</div>}

      {menu && (
        <MenuSheet title={name(menu.destId)} labelId="fr-place-menu-h"
          onClose={() => { const el = moreRefs.current[menu.id]; setMenu(null); el?.focus?.(); }}>
          <MenuRow icon={<HouseIcon.bin size={20} />} danger onClick={() => remove(menu)}>{t('vr.removeProposal', { place: name(menu.destId) })}</MenuRow>
        </MenuSheet>
      )}
      {propose && <ProposeSheet c={c} destinations={destinations} onClose={() => setPropose(false)} />}
      {sbs && shown.length > 1 && (
        <SideBySide month={month} onClose={() => setSbs(false)} places={shown.slice(0, 2).map((p) => {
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

function countryName(d, lang) {
  if (!d) return '';
  try {
    if (d.iso2) return new Intl.DisplayNames([lang], { type: 'region' }).of(String(d.iso2).toUpperCase()) || d.country || '';
  } catch { /* an old engine keeps the catalogue's name */ }
  return d.country || '';
}

/** Propose a place: a search pill and photo rows, as the Add a stop sheet.
 *  A group trip's "Add a place" passes its own `taken` ids and `add` call
 *  (togetherActions.addOption), so there is one sheet for both. */
export function ProposeSheet({ c = null, destinations, onClose, taken: takenIds = null, add = null, title = '' }) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [failed, setFailed] = useState(false);
  const field = useRef(null);
  const takenList = takenIds || c?.proposals.map((p) => p.destId) || [];
  const takenKey = takenList.join('|');
  const hits = useMemo(() => {
    const taken = new Set(takenKey.split('|'));
    const k = q.trim().toLowerCase();
    if (k.length < 2 || !destinations) return [];
    const out = [];
    for (const d of Object.values(destinations)) {
      if (!d?.city || taken.has(d.id)) continue;
      if (d.city.toLowerCase().startsWith(k)) out.push(d);
      if (out.length >= 6) break;
    }
    return out;
  }, [q, destinations, takenKey]);
  const pick = async (d) => {
    setBusy(d.id);
    setFailed(false);
    try {
      await (add ? add(d.id) : togetherActions.propose(c.id, d.id));
      onClose();
    } catch {
      setFailed(true);
      setBusy('');
    }
  };
  return (
    <SheetShell title={title || t('fr.proposePlace')} labelId="fr-propose-h" width={480} className="fr-propose" onClose={onClose} initialFocusRef={field}>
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
                <span className="fr-prop-tx"><b>{d.city}</b><small>{countryName(d, lang)}</small></span>
                <span className="fr-prop-add" aria-hidden="true">{busy === d.id ? <span className="fr-mini-spin" /> : <HouseIcon.plus size={18} />}</span>
              </Pressable>
            </li>
          ))}
        </ul>
      )}
      {failed && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
    </SheetShell>
  );
}

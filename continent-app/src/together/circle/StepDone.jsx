import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ChevronRightIcon, LockIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { formatMoney } from '../../lib/money.js';
import { prefersReducedMotion, tokenMs } from '../../lib/motion.js';
import { countWord } from '../../planner/finder/finderText.js';
import { togetherActions } from '../useTogether.js';
import { planGroupTrip } from '../signals.jsx';
import { placeOf } from '../vrienden.js';
import { firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { allIn } from './whereView.js';
import { tripChoicesOf } from './groupPricer.js';
import { votesIn } from './votesIn.js';
import { circleCostsGroup } from './circlePlans.js';
import { setCircleDecided } from './circleDecided.js';
import { MissingVotesSheet } from './MissingVotesSheet.jsx';

const BookSheet = lazy(() => import('./BookSheet.jsx'));

/**
 * Step 5 of a group, Klaar (K1, Friends round 4, comp v7 V7Klaar; owner
 * note 62 j), and the decided moment.
 *
 * Klaar: the leading place as a stamp, its days and who is in, what it costs
 * each, then the owner's "Maak de reis". The pill opens only when the vote is
 * in (votesIn.js): every joined member voted, or voting is closed (the owner
 * closed it, or the deadline passed; migration 086). Until then the stamp
 * wears its postmark lock, the pill wears a lock, and a tap opens
 * MissingVotesSheet with the faces of who still owes, "Vraag ze" and, for
 * the owner, "Stemmen sluiten". A member who is not the owner reads who
 * makes the trip, and can open the same sheet to ask the others.
 *
 * Decided: once the trip is made, the pill's circle floods the screen in
 * terracotta (`--dur-flood`) and Decided stands with its next steps. With
 * 081 the made trip is stored on the circle, so Decided stands after a
 * reload too.
 *   Open the trip            the made trip (moved here from the old "...")
 *   Plan the days together   Plan opens with the circle's answers
 *   Costs, shared            only with migration 080 (`circle_costs_group`)
 *   Book your own part       My trips' Add a booking sheet, on the made trip
 */
const MOCK_PLAN = 'mp-circle';

export function StepDone({ c, me, lead, name, win, joined, destinations, costs, avgFor, isOwner, plan, decided = null, madeId = null, onView, onOpenTripPlan, onNote, onMade }) {
  const { t, lang } = useI18n();
  // A circle whose trip was made (081) opens on Decided, no flood.
  const [phase, setPhase] = useState(decided?.planId ? 'decided' : '');
  const [made, setMade] = useState(decided?.planId || null);
  useEffect(() => {
    if (decided?.planId && !made) { setMade(decided.planId); setPhase('decided'); }
  }, [decided?.planId]); // eslint-disable-line react-hooks/exhaustive-deps -- once the stored trip arrives
  const [costState, setCostState] = useState('');
  const [book, setBook] = useState(false);
  const [missing, setMissing] = useState(false);
  const makeRef = useRef(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (!lead) {
    return (
      <StateScreen className="fr-state" picture={{ main: HouseIcon.pin, small: HouseIcon.check }} line={t('fr.noPlace')}
        action={{ label: t('fr.stepWhere'), onClick: () => onView('circlevote', c.id), haptic: 'tick' }} />
    );
  }
  if (!win) {
    return (
      <StateScreen className="fr-state" picture={{ main: HouseIcon.whenDates, small: HouseIcon.check }} line={t('fr.datesFirstLine')}
        action={{ label: t('vr.datesFirst'), onClick: () => onView('circledates', c.id), haptic: 'tick' }} />
    );
  }

  const place = name(lead.destId);
  const d = destinations?.[lead.destId] || null;
  const { photo } = placeOf(destinations, [lead.destId]);
  const money = (v) => formatMoney(v, { locale: lang, precision: 'whole' });
  const dayEur = costs?.get?.(lead.destId)?.dayEur;
  const each = allIn({ fare: avgFor(lead.id), dayEur: Number.isFinite(dayEur) ? dayEur : null, nights: win.nights });
  const day = (iso, opts) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { timeZone: 'UTC', ...opts }).format(new Date(`${iso}T12:00:00Z`));
  const oneMonth = win.start.slice(0, 7) === win.end.slice(0, 7);
  const nightsText = t(win.nights === 1 ? 'fr.night1' : 'tf.cmp.same.nights', { n: win.nights });
  const span = oneMonth
    ? t('plan.dateRange', { a: day(win.start, { day: 'numeric' }), b: day(win.end, { day: 'numeric' }) })
    : t('plan.dateRange', { a: day(win.start, { day: 'numeric', month: 'short' }), b: day(win.end, { day: 'numeric', month: 'short' }) });
  const month = day(win.start, { month: 'long' });
  const fullSpan = oneMonth ? `${span} ${month}` : span;
  const n = joined.length;
  const everyone = n === c.members.length;
  const stored = made || madeId;
  const realPlan = stored && stored !== MOCK_PLAN;
  // Before 080 is read (plan.ready false) the gate counts votes alone.
  const gate = votesIn({ members: c.members, votes: c.votes, closedAt: plan.votesClosedAt, endsAt: plan.voteEndsAt });
  const owner = c.members.find((m) => m.userId === c.ownerId) || null;

  const make = async () => {
    if (!gate.open) { setMissing(true); return; }
    setPhase('working');
    try {
      // Lane G: the trip carries the group's style (party, bed, table, extras, way, label).
      const choices = plan.has086 ? tripChoicesOf(plan.style, joined.length, { circleId: c.id, groupName: c.name }) : null;
      const planId = await togetherActions.makeCircleTrip(c, { destId: lead.destId, city: d?.city || place, country: d?.country || '', start: win.start, end: win.end, choices });
      setMade(planId || MOCK_PLAN);
      onMade?.(planId || MOCK_PLAN);
      // 081: remember the made trip on the circle; a failed write only means
      // step 5 shows again after a reload, so the moment goes on.
      if (decided?.ready) { try { await setCircleDecided(c.id, planId || MOCK_PLAN); } catch { /* shown again as step 5 */ } }
      onNote(t('vr.madeTrip'));
      if (prefersReducedMotion()) { setPhase('decided'); return; }
      setPhase('flood');
      timer.current = setTimeout(() => setPhase('decided'), tokenMs('--dur-flood', 550));
    } catch {
      setPhase('failed');
    }
  };
  // Plan opens with the circle's answers (place, dates, who goes), as the Plan door's circle card does.
  const planDays = () => planGroupTrip(
    { id: c.id, title: c.name, members: c.members, band: null, kind: 'circle' },
    { destId: String(lead.destId), iso2: d?.iso2 || '', name: place, start: win.start, end: win.end },
  );
  const shareCosts = async () => {
    setCostState('working');
    try {
      await circleCostsGroup(c.id, stored);
      setCostState('done');
      if (realPlan) onOpenTripPlan?.({ id: stored, tab: 'costs' });
    } catch {
      setCostState('failed');
    }
  };

  const faces = (size) => joined.map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name} emoji={m.emoji} size={size} />);

  if (phase === 'decided') {
    const steps = [
      ...(realPlan ? [{ key: 'open', title: t('saved.openTrip'), line: t('f4.openTripLine'), end: t('fr.nxOpen'), onClick: () => onOpenTripPlan?.(stored), haptic: 'tick' }] : []),
      { key: 'plan', title: t('fr.nxPlan'), line: t('fr.nxPlanLine'), end: t('fr.nxOpen'), onClick: planDays, haptic: 'tick' },
      ...(plan.ready ? [{
        key: 'costs', title: t('fr.nxCosts'), line: t('fr.nxCostsLine', { n: countWord(t, n) }),
        end: costState === 'working' ? <span className="fr-mini-spin" /> : costState === 'done' ? <HouseIcon.check size={16} /> : t('fr.nxCostsGo'),
        onClick: costState === 'working' ? undefined : shareCosts, haptic: 'tick', busy: costState === 'working',
      }] : []),
      { key: 'book', title: t('fr.nxBook'), line: t('fr.nxBookLine'), end: t('fr.nxAdd'), onClick: () => setBook(true), haptic: 'tick', dialog: true },
    ];
    return (
      <>
        <section className="fr-dec" aria-labelledby="fr-dec-h">
          <span className="fr-dec-stamp">{t('fr.decided')}</span>
          <span className="fr-dec-ph">
            <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="fr-dec-img"
              maxWidth={480} sizes="160px" ratio={[1, 1]} />
          </span>
          <h2 className="fr-dec-name" id="fr-dec-h">{place}</h2>
          <p className="fr-dec-line">{t('fr.decLine', { dates: fullSpan, n: countWord(t, n) })}</p>
          <span className="fr-dec-faces" aria-hidden="true">{faces('tally')}</span>
        </section>
        <ol className="fr-nxs">
          {steps.map((s, i) => (
            <li key={s.key} className={i === 0 ? 'is-cur' : ''}>
              <Pressable className="fr-nx" haptic={s.haptic} aria-busy={s.busy || undefined} aria-haspopup={s.dialog ? 'dialog' : undefined} onClick={s.onClick}>
                <i aria-hidden="true" />
                <span className="fr-nx-t"><b>{s.title}</b><small>{s.line}</small></span>
                <span className="fr-nx-end">{s.end}<ChevronRightIcon size={14} /></span>
              </Pressable>
              {s.key === 'costs' && costState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
            </li>
          ))}
        </ol>
        {book && (
          <Suspense fallback={null}>
            <BookSheet plans={[{ id: stored, title: c.name, start: win.start, end: win.end, party: 1,
              stops: [{ id: String(lead.destId), city: d?.city || place, country: d?.country || '', arrive: win.start, nights: win.nights }] }]}
              planId={stored} costs={costs} onClose={() => setBook(false)}
              onTypeIn={(id) => { setBook(false); if (id && id !== MOCK_PLAN) onOpenTripPlan?.(id); }} />
          </Suspense>
        )}
      </>
    );
  }

  const locked = !gate.open;
  return (
    <>
      <div className={`f4s-stamp${locked ? ' is-locked' : ''}`}>
        <span className="f4s-stamp-paper">
          <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="f4s-stamp-img"
            maxWidth={640} sizes="220px" ratio={[4, 5]} />
        </span>
        <span className="f4s-stamp-mark" aria-hidden="true">{locked ? <LockIcon size={34} /> : <HouseIcon.check size={34} />}</span>
      </div>
      <h2 className="f4s-done-place">{place}</h2>
      <dl className="f4s-done-facts">
        <div>
          <dt className="sr-only">{t('fr.stepWhen')}</dt>
          <dd><b className="num">{fullSpan}</b><small>{nightsText}</small></dd>
        </div>
        <div>
          <dt className="sr-only">{t('fr.stepWho')}</dt>
          <dd><span className="f4s-done-faces" aria-hidden="true">{faces('xs')}</span>
            <small>{everyone ? t('fr.allNIn', { n: countWord(t, n) }) : t('fr.nOfMIn', { n, m: c.members.length })}</small></dd>
        </div>
        <div>
          <dt className="sr-only">{t('fr.costsEach')}</dt>
          <dd><b className="num">{each.total != null ? t('fr.about', { price: money(each.total) }) : t('fr.notYet')}</b>
            <small>{t(each.complete ? 'fr.eachAllIn' : 'fr.eachSoFar')}</small></dd>
        </div>
      </dl>
      {locked && <p className="f4s-done-wait" role="status">{t(gate.owing.length === 1 ? 'f4.oweOne' : 'f4.oweMany', { n: gate.owing.length })}</p>}
      <div className="fr-circle-foot f4s-foot">
        {isOwner ? (
          <Button ref={makeRef} variant="primary" go={!locked} block haptic={locked ? 'tick' : 'confirm'}
            className={`fr-make${locked ? ' is-locked' : ''}`} aria-haspopup={locked ? 'dialog' : undefined}
            iconStart={locked ? <LockIcon size={20} /> : null}
            loading={phase === 'working' || phase === 'flood'} state={phase === 'failed' ? 'failed' : null} onClick={make}>
            {phase === 'failed' ? t('fr.tryAgain') : t('vr.makeTrip')}
          </Button>
        ) : (
          <>
            <p className="f4s-done-who">{t('f4.ownerMakes', { name: owner ? firstName(owner.name) : c.name })}</p>
            {locked && (
              <Button ref={makeRef} variant="secondary" block haptic="tick" className="f4s-soft" aria-haspopup="dialog" onClick={() => setMissing(true)}>
                {t('f4.whoOwes')}
              </Button>
            )}
          </>
        )}
        {phase === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
      </div>
      {phase === 'flood' && <div className="fr-flood" aria-hidden="true" />}
      {missing && (
        <MissingVotesSheet c={c} me={me} owing={gate.owing} isOwner={isOwner} canClose={plan.has086}
          onVote={() => { setMissing(false); onView('circlevote', c.id); }}
          onClosed={async () => { await plan.reload(); setMissing(false); }}
          onClose={() => { setMissing(false); makeRef.current?.focus?.(); }} />
      )}
    </>
  );
}

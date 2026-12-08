import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { formatMoney } from '../../lib/money.js';
import { prefersReducedMotion, tokenMs } from '../../lib/motion.js';
import { countWord } from '../../planner/finder/finderText.js';
import { togetherActions } from '../useTogether.js';
import { planGroupTrip } from '../signals.jsx';
import { placeOf } from '../vrienden.js';
import { Face } from '../ui/Face.jsx';
import { allIn } from './whereView.js';
import { circleCostsGroup } from './circlePlans.js';
import { setCircleDecided } from './circleDecided.js';

const BookSheet = lazy(() => import('./BookSheet.jsx'));

/**
 * Step 5 of a circle, Done, and the decided moment (K1, reel tabs v2,
 * checkpoint E, `friends-circle-5-done.png`, `friends-circle-5-decided.png`).
 *
 * Done: the leading place large, then three figures: the days, who is in,
 * and what it costs each all in (the group's average return fare, only when
 * every joined person has one, plus the place's day price for the nights;
 * a missing part makes it "so far", nothing at all is "Not yet"). The
 * owner's pill is Make the trip (the same `makeCircleTrip`).
 *
 * Decided: once the trip is made, the pill's circle floods the screen in
 * terracotta (`--dur-flood`) and Decided stands, with at most three next
 * steps. With migration 081 (owner's answer 11, `circleDecided.js`) the made
 * trip is stored on the circle, so after a reload Decided stands again with
 * its next steps; without 081 step 5 stands again, as before.
 *   Plan the days together   Plan opens with the circle's answers: the
 *                            place, the dates and who goes (the Plan door's
 *                            friends seed, `planGroupTrip`)
 *   Costs, shared            only with migration 080 (`circle_costs_group`),
 *                            then the made trip's Costs tab; left out without
 *   Book your own part       My trips' Add a booking sheet, on the made trip
 */
const MOCK_PLAN = 'mp-circle';

export function StepDone({ c, me, lead, name, win, joined, destinations, costs, avgFor, isOwner, plan, decided = null, onView, onOpenTripPlan, onNote, onMade }) {
  const { t, lang } = useI18n();
  // A circle whose trip was made (081) opens on Decided, no flood.
  const [phase, setPhase] = useState(decided?.planId ? 'decided' : '');
  const [made, setMade] = useState(decided?.planId || null);
  useEffect(() => {
    if (decided?.planId && !made) { setMade(decided.planId); setPhase('decided'); }
  }, [decided?.planId]); // eslint-disable-line react-hooks/exhaustive-deps -- once the stored trip arrives
  const [costState, setCostState] = useState('');
  const [book, setBook] = useState(false);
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
  const country = countryName(d, lang);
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
  const realPlan = made && made !== MOCK_PLAN;

  const make = async () => {
    setPhase('working');
    try {
      const planId = await togetherActions.makeCircleTrip(c, { destId: lead.destId, city: d?.city || place, country: d?.country || '', start: win.start, end: win.end });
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
      await circleCostsGroup(c.id, made);
      setCostState('done');
      if (realPlan) onOpenTripPlan?.({ id: made, tab: 'costs' });
    } catch {
      setCostState('failed');
    }
  };

  const faces = (size) => joined.map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name} emoji={m.emoji} size={size} />);

  if (phase === 'decided') {
    const steps = [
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
            <BookSheet plans={[{ id: made, title: c.name, start: win.start, end: win.end, party: 1,
              stops: [{ id: String(lead.destId), city: d?.city || place, country: d?.country || '', arrive: win.start, nights: win.nights }] }]}
              planId={made} costs={costs} onClose={() => setBook(false)}
              onTypeIn={(id) => { setBook(false); if (id && id !== MOCK_PLAN) onOpenTripPlan?.(id); }} />
          </Suspense>
        )}
      </>
    );
  }

  return (
    <>
      <div className="fr-place-ph fr-done-ph">
        <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="fr-place-img"
          maxWidth={1280} sizes="(min-width: 769px) 640px, 92vw" ratio={[4, 5]} />
        <span className="fr-place-t">
          {country && <small>{country}</small>}
          <b>{place}</b>
        </span>
      </div>
      <dl className="fr-sum3">
        <div>
          <dt className="sr-only">{t('fr.stepWhen')}</dt>
          <dd><b className="num">{span}</b><small>{oneMonth ? `${month}, ${nightsText}` : nightsText}</small></dd>
        </div>
        <div className="is-who">
          <dt className="sr-only">{t('fr.stepWho')}</dt>
          <dd><span className="fr-sum3-f" aria-hidden="true">{faces('s')}</span>
            <small>{everyone ? t('fr.allNIn', { n: countWord(t, n) }) : t('fr.nOfMIn', { n, m: c.members.length })}</small></dd>
        </div>
        <div className="is-eur">
          <dt className="sr-only">{t('fr.costsEach')}</dt>
          <dd><b className="num">{each.total != null ? t('fr.about', { price: money(each.total) }) : t('fr.notYet')}</b>
            <small>{t(each.complete ? 'fr.eachAllIn' : 'fr.eachSoFar')}</small></dd>
        </div>
      </dl>
      {isOwner && (
        <div className="fr-circle-foot fr-done-foot">
          <Button variant="primary" go block haptic="confirm" className="fr-make" loading={phase === 'working' || phase === 'flood'}
            state={phase === 'failed' ? 'failed' : null} onClick={make}>
            {phase === 'failed' ? t('fr.tryAgain') : t('vr.makeTrip')}
          </Button>
          {phase === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
        </div>
      )}
      {phase === 'flood' && <div className="fr-flood" aria-hidden="true" />}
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

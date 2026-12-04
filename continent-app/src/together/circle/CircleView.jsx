import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { RouteIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { NoPrice } from '../../auth/mytrips/atlas/Ink.jsx';
import { circleLink } from '../../auth/circles.js';
import { formatMoney } from '../../lib/money.js';
import { rankProposals } from '../../lib/circles/rank.js';
import { bestWindow } from '../../lib/circles/window.js';
import { fairest } from '../../lib/circles/fairest.js';
import { useTogether, togetherActions } from '../useTogether.js';
import { fmtShort } from '../parts.jsx';
import { placeOf } from '../vrienden.js';
import { usePlaceNames } from '../PlaceName.jsx';
import { useCircleFares } from './useCircleFares.js';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { SubHead } from '../ui/SubHead.jsx';
import { CircleRoute } from './CircleRoute.jsx';
import { StepWho } from './StepWho.jsx';
import { StepWhen } from './StepWhen.jsx';
import { StepWhere } from './StepWhere.jsx';
import { StepTravel } from './StepTravel.jsx';
import { useCirclePlan } from './circlePlans.js';

/**
 * A kring (G16, decision 0017), as one route of five steps (K1, reel tabs v2,
 * checkpoint E; `CircleRoute`): Who, When, Where, Travel, Done. Each step is
 * one of today's views, so every address keeps opening the same place:
 *
 *   circle         Who: the ring of faces (StepWho.jsx)
 *   circledates    When: the best window, the month, Edit my days (StepWhen.jsx)
 *   circlevote     Where: a photo per place with For and the cross, what it
 *                  costs you all in, Propose, the owner's Choose (StepWhere.jsx)
 *   circleflights  Travel: the fan, each person's way and return fare (StepTravel.jsx)
 *   circlepick     Done: the choice, three figures, Make the trip
 *
 * "Share with the circle" is in the "..." menu. The steps after Who keep
 * their bodies until their own commits restyle them.
 */

const eur = (n) => formatMoney(n, { precision: 'whole' });

function useCircle(circleId) {
  const s = useTogether();
  const c = s.circles.find((x) => x.id === circleId) || null;
  const joined = useMemo(() => (c ? c.members.filter((m) => m.status === 'joined') : []), [c]);
  const ids = useMemo(() => joined.map((m) => m.userId), [joined]);
  const ranked = useMemo(() => (c ? rankProposals(c.proposals, c.votes, { me: s.userId }) : []), [c, s.userId]);
  const win = useMemo(() => (c ? bestWindow(c.availability, ids, { minNights: 1 }) : null), [c, ids]);
  return { s, c, joined, ids, ranked, win };
}

function Stamp({ place, dates, small = false }) {
  return (
    <span className={`vr-stamp-mark${small ? ' is-small' : ''}`}>
      <b>{place}</b>
      {dates && <span className="num">{dates}</span>}
    </span>
  );
}

/* ---------------------------------------------------------- the view */

export function CircleView({ circleId, step = 'circle', onView, headRef, destinations, costs, onOpenTripPlan }) {
  const { t, lang } = useI18n();
  const { s, c, joined, ids, ranked, win } = useCircle(circleId);
  // Places in the reader's language (judge 1 fix 2).
  const name = usePlaceNames(destinations, c ? c.proposals.map((p) => p.destId) : []);
  const plan = useCirclePlan(c ? c.id : '', s.userId);
  const [note, setNote] = useState('');
  const [menu, setMenu] = useState(false);
  const moreRef = useRef(null);
  const top = useMemo(() => ranked.slice(0, 3), [ranked]);
  // Where prices every place for you; Travel and Done the top three.
  const faresOn = step === 'circlevote' || step === 'circleflights' || step === 'circlepick';
  const fares = useCircleFares(c, win, step === 'circlevote' ? ranked : top, destinations, faresOn);
  const fair = useMemo(() => fairest(fares.rows, ids), [fares.rows, ids]);
  const j = t('friends.dateJoin');
  // Back: from Who to Friends, from any other step to Who (as before).
  const onBack = () => onView(step === 'circle' ? 'home' : 'circle', step === 'circle' ? '' : circleId);

  if (!c) {
    // Someone's circle that is gone: one line and the back disc.
    return (
      <div className="tg-page vr-page fr-page fr-sub-page fr-circle">
        <div className="vr-wash" aria-hidden="true" />
        <SubHead headRef={headRef} title={t('vr.circleGone')} onBack={onBack} />
      </div>
    );
  }
  const lead = ranked[0] || null;
  const leadName = lead ? name(lead.destId) : '';
  const { photo: leadPhoto } = placeOf(destinations, lead ? [lead.destId] : []);
  const winText = win ? fmtShort(win.start, win.end, lang, j) : '';
  const avgFor = (pid) => { const r = fair.rows.find((x) => x.id === pid); return r?.complete ? Math.round(r.avg) : null; };
  const isOwner = c.ownerId === s.userId;
  // "Share with the circle" lives in "..." (plan section 3, moved into a menu).
  const share = async () => {
    setMenu(false);
    const url = circleLink(c.id);
    try {
      if (navigator.share) { await navigator.share({ title: c.name, url }); return; }
      await navigator.clipboard.writeText(url);
      setNote(t('share.copied'));
    } catch (err) { if (err?.name !== 'AbortError') setNote(t('share.copyFailed')); }
  };
  const make = async () => {
    if (!lead || !win) return;
    const d = destinations?.[lead.destId];
    try {
      const planId = await togetherActions.makeCircleTrip(c, { destId: lead.destId, city: d?.city || leadName, country: d?.country || '', start: win.start, end: win.end });
      setNote(t('vr.madeTrip'));
      if (planId && planId !== 'mp-circle') onOpenTripPlan?.(planId);
    } catch { setNote(t('friends.unavailable')); }
  };

  let body;
  if (step === 'circlevote') {
    // The owner's Choose is Where's pill (same target: Done).
    body = (
      <StepWhere c={c} me={s.userId} ranked={ranked} win={win} name={name} destinations={destinations} costs={costs}
        fares={fares} avgFor={avgFor} isOwner={isOwner} onChoose={() => onView('circlepick', c.id)} />
    );
  } else if (step === 'circledates') {
    body = <StepWhen c={c} ids={ids} win={win} me={s.userId} />;
  } else if (step === 'circleflights') {
    // Travel: each joined person's way and return fare; the airport list moved here from When.
    body = (
      <StepTravel c={c} me={s.userId} top={top} win={win} name={name} destinations={destinations} fares={fares}
        fairestId={fair.fairestId} plan={plan} onView={onView} />
    );
  } else if (step === 'circlepick') {
    const avg = lead ? avgFor(lead.id) : null;
    body = (
      <section className="vr-sect vr-pickd" aria-labelledby="vr-pick-h">
        <h2 className="sr-only" id="vr-pick-h">{t('vr.chosen')}</h2>
        <span className="vr-pick-ph">
          <HeroImage url={leadPhoto?.image?.url || null} image={leadPhoto?.image} className="vr-pick-img" maxWidth={1280} sizes="(min-width: 1100px) 40vw, 92vw" ratio={[4, 5]} />
        </span>
        <div className="vr-pick-body">
          {lead && <Stamp place={leadName} dates={winText} />}
          <dl className="vr-facts">
            <div><dt>{t('vr.going')}</dt><dd className="num">{joined.length}</dd></div>
            <div><dt>{t(win && win.nights === 1 ? 'vr.nightWord1' : 'vr.nightsWord')}</dt><dd className="num">{win ? win.nights : 0}</dd></div>
            <div><dt>{t('vr.flightPPWord')}</dt><dd className="num">{avg != null ? eur(avg) : <NoPrice>{t('vr.noPrice')}</NoPrice>}</dd></div>
          </dl>
          {isOwner && lead && win && <Button variant="primary" block iconStart={<RouteIcon size={18} />} onClick={make}>{t('vr.makeTrip')}</Button>}
        </div>
      </section>
    );
  } else {
    body = <StepWho c={c} me={s.userId} plan={plan} onGone={() => onView('home')} />;
  }
  return (
    <CircleRoute c={c} step={step} onView={onView} headRef={headRef} onBack={onBack}
      onMore={() => setMenu(true)} moreRef={moreRef}>
      {body}
      <span className="vr-live" role="status" aria-live="polite">{note}</span>
      {menu && (
        <MenuSheet title={c.name} labelId="fr-circle-menu-h" onClose={() => { setMenu(false); moreRef.current?.focus?.(); }}>
          <MenuRow icon={<HouseIcon.share size={20} />} onClick={share}>{t('vr.shareCircle')}</MenuRow>
        </MenuSheet>
      )}
    </CircleRoute>
  );
}

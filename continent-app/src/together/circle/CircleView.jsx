import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { circleLink } from '../../auth/circles.js';
import { rankProposals } from '../../lib/circles/rank.js';
import { bestWindow } from '../../lib/circles/window.js';
import { fairest } from '../../lib/circles/fairest.js';
import { useTogether } from '../useTogether.js';
import { usePlaceNames } from '../PlaceName.jsx';
import { useCircleFares } from './useCircleFares.js';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { SubHead } from '../ui/SubHead.jsx';
import { CircleRoute } from './CircleRoute.jsx';
import { StepWho } from './StepWho.jsx';
import { StepWhen } from './StepWhen.jsx';
import { StepWhere } from './StepWhere.jsx';
import { StepTravel } from './StepTravel.jsx';
import { StepDone } from './StepDone.jsx';
import { useCirclePlan } from './circlePlans.js';
import { useCircleDecided } from './circleDecided.js';
import { UndoLine } from '../ui/UndoLine.jsx';
import { usePending } from '../usePending.js';
import { togetherActions } from '../useTogether.js';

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
 *   circlepick     Done: the place, three figures, Make the trip; then
 *                  Decided with the next steps (StepDone.jsx)
 *
 * "Share with the circle" is in the "..." menu, and so is "Open trip" once
 * the trip is made (it opened by itself before Decided stood).
 */

function useCircle(circleId) {
  const s = useTogether();
  const c = s.circles.find((x) => x.id === circleId) || null;
  const joined = useMemo(() => (c ? c.members.filter((m) => m.status === 'joined') : []), [c]);
  const ids = useMemo(() => joined.map((m) => m.userId), [joined]);
  const ranked = useMemo(() => (c ? rankProposals(c.proposals, c.votes, { me: s.userId }) : []), [c, s.userId]);
  const win = useMemo(() => (c ? bestWindow(c.availability, ids, { minNights: 1 }) : null), [c, ids]);
  return { s, c, joined, ids, ranked, win };
}

/* ---------------------------------------------------------- the view */

export function CircleView({ circleId, step = 'circle', onView, headRef, destinations, costs, onOpenTripPlan }) {
  const { t } = useI18n();
  const { s, c, joined, ids, ranked, win } = useCircle(circleId);
  // Places in the reader's language (judge 1 fix 2).
  const name = usePlaceNames(destinations, c ? c.proposals.map((p) => p.destId) : []);
  const plan = useCirclePlan(c ? c.id : '', s.userId);
  // 081 (owner's answer 11): the trip this circle made, kept across a reload.
  const decided = useCircleDecided(c ? c.id : '');
  const [note, setNote] = useState('');
  const [menu, setMenu] = useState(false);
  const [made, setMade] = useState(null);
  const moreRef = useRef(null);
  const pending = usePending();
  // A decided circle opens on Decided (step 5) once, when it is opened on Who;
  // Back from there still reaches Who.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !decided.loaded) return;
    opened.current = true;
    if (decided.planId && step === 'circle') onView('circlepick', circleId);
  }, [decided.loaded, decided.planId]); // eslint-disable-line react-hooks/exhaustive-deps -- once, on the first answer
  const top = useMemo(() => ranked.slice(0, 3), [ranked]);
  // Where prices every place for you; Travel and Done the top three.
  const faresOn = step === 'circlevote' || step === 'circleflights' || step === 'circlepick';
  const fares = useCircleFares(c, win, step === 'circlevote' ? ranked : top, destinations, faresOn);
  const fair = useMemo(() => fairest(fares.rows, ids), [fares.rows, ids]);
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
  const avgFor = (pid) => { const r = fair.rows.find((x) => x.id === pid); return r?.complete ? Math.round(r.avg) : null; };
  const isOwner = c.ownerId === s.userId;
  // "Share with the circle" lives in "..." (plan section 3, moved into a menu).
  const share = async () => {
    setMenu(false);
    const url = circleLink(c.id, c.inviteToken);
    try {
      if (navigator.share) { await navigator.share({ title: c.name, url }); return; }
      await navigator.clipboard.writeText(url);
      setNote(t('share.copied'));
    } catch (err) { if (err?.name !== 'AbortError') setNote(t('share.copyFailed')); }
  };
  // The made trip, from "..." (before Decided, Make the trip opened it by itself).
  const madeId = made || decided.planId;
  const openMade = () => {
    setMenu(false);
    if (madeId && madeId !== 'mp-circle') onOpenTripPlan?.(madeId);
  };
  // Leaving (owner's answer 11): the delete pattern of declining (build plan
  // Friends, section 3): the undo line, then the delete when it ends. The
  // owner has no Leave: nothing exists to hand the circle over.
  const mine = c.members.find((m) => m.userId === s.userId) || null;
  const canLeave = !isOwner && Boolean(mine);
  const leave = () => {
    setMenu(false);
    pending.hold(`leave:${c.id}`, () => togetherActions.leaveCircle(c.id).then(() => onView('home')),
      t('fr.leftCircle', { name: c.name }), t('fr.failLine'));
  };

  let body;
  if (step === 'circlevote') {
    // The owner's Choose is Where's pill (same target: Done).
    body = (
      <StepWhere c={c} me={s.userId} ranked={ranked} win={win} name={name} destinations={destinations} costs={costs}
        fares={fares} avgFor={avgFor} isOwner={isOwner} plan={plan} onChoose={() => onView('circlepick', c.id)} />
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
    // Done, then Decided in the session that made the trip (decision 4).
    body = (
      <StepDone c={c} me={s.userId} lead={lead} name={name} win={win} joined={joined} destinations={destinations} costs={costs}
        avgFor={avgFor} isOwner={isOwner} plan={plan} decided={decided} onView={onView} onOpenTripPlan={onOpenTripPlan} onNote={setNote} onMade={setMade} />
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
          {madeId && <MenuRow icon={<HouseIcon.route size={20} />} onClick={openMade}>{t('saved.openTrip')}</MenuRow>}
          {canLeave && <MenuRow icon={<HouseIcon.bin size={20} />} danger onClick={leave}>{t('fr.leaveCircle')}</MenuRow>}
        </MenuSheet>
      )}
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
    </CircleRoute>
  );
}

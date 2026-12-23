import React, { useMemo, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { rankProposals } from '../../lib/circles/rank.js';
import { bestWindow } from '../../lib/circles/window.js';
import { fairest } from '../../lib/circles/fairest.js';
import { useTogether, togetherActions } from '../useTogether.js';
import { usePlaceNames } from '../PlaceName.jsx';
import { fmtShort } from '../parts.jsx';
import { useCircleFares } from './useCircleFares.js';
import { StepPage } from './StepPage.jsx';
import { StepWho } from './StepWho.jsx';
import { ClayCover, clayClass } from '../ui/ClayCover.jsx';
import { StepWhen } from './StepWhen.jsx';
import { StepWhere } from './StepWhere.jsx';
import { StepTravel } from './StepTravel.jsx';
import { StepDone } from './StepDone.jsx';
import { useCirclePlan } from './circlePlans.js';
import { useGroupPricer } from './useGroupPricer.js';
import { GroupStylePage } from './GroupStylePage.jsx';
import { useCircleDecided } from './circleDecided.js';
import { leadOf } from './whereView.js';
import { UndoLine } from '../ui/UndoLine.jsx';
import { SubHead } from '../ui/SubHead.jsx';
import { usePending } from '../usePending.js';
import { CircleChat } from './CircleChat.jsx';
import { openCircleChat, chatOrigin, useCircleUnread } from './useCircleChat.js';

/**
 * A group's plan, one step a page (K1, Friends round 4, comp v7): each step
 * is a full page on the sand (StepPage: back to the group's page, the step's
 * name over the group's name, the notes disc). The group's page (CircleHub)
 * opens the steps in any order, so the route line is gone. Every address
 * keeps opening the same place (urlState.js):
 *
 *   circle         Wie: faces on the paper horizon, your answer, your limit, Deel de link
 *   circledates    Wanneer: Geef je data, your periods, who can when
 *   circlevote     Waar: the VoteClock, the swipe card, the Stand, Stel voor
 *   circleflights  Reis: the group's trip as Reizen draws one
 *   circlepick     Klaar: the stamp and Maak de reis, gated by votesIn
 *   circlechat     the group's one chat (K1 round 5, lane C; owner note
 *                  67i): from the group's page and every step's chat disc;
 *                  back returns to where it was opened from
 *
 * The old "..." moved: sharing the group's link is Wie's pill, Open trip is
 * Klaar's (and the group page's menu), Leave is Wie's last line.
 */
const STEPS = {
  circle: ['who', 'fr.stepWho'],
  circledates: ['when', 'fr.stepWhen'],
  circlevote: ['where', 'fr.stepWhere'],
  circleflights: ['trip', 'fr.stepTravel'],
  circlepick: ['done', 'fr.stepDone'],
};

function useCircle(circleId) {
  const s = useTogether();
  const c = s.circles.find((x) => x.id === circleId) || null;
  const joined = useMemo(() => (c ? c.members.filter((m) => m.status === 'joined') : []), [c]);
  const ids = useMemo(() => joined.map((m) => m.userId), [joined]);
  const ranked = useMemo(() => (c ? rankProposals(c.proposals, c.votes, { me: s.userId }) : []), [c, s.userId]);
  const win = useMemo(() => (c ? bestWindow(c.availability, ids, { minNights: 1 }) : null), [c, ids]);
  return { s, c, joined, ids, ranked, win };
}

export function CircleView({ circleId, step = 'circle', onView, headRef, destinations, costs, onOpenTripPlan, favorites = null, onOpenAuth = null }) {
  const { t, lang } = useI18n();
  const { s, c, joined, ids, ranked, win } = useCircle(circleId);
  // Places in the reader's language (judge 1 fix 2).
  const name = usePlaceNames(destinations, c ? c.proposals.map((p) => p.destId) : []);
  const plan = useCirclePlan(c ? c.id : '', s.userId);
  // 081 (owner's answer 11): the trip this circle made, kept across a reload.
  const decided = useCircleDecided(c ? c.id : '');
  const [note, setNote] = useState('');
  const [made, setMade] = useState(null);
  const pending = usePending();
  const lead = useMemo(() => leadOf(ranked, plan.chosenId), [ranked, plan.chosenId]);
  const top = useMemo(() => (lead ? [lead, ...ranked.filter((p) => p.id !== lead.id)].slice(0, 3) : []), [lead, ranked]);
  // Where prices every place for you; Reis and Klaar the top three.
  const faresOn = step === 'circlevote' || step === 'circleflights' || step === 'circlepick';
  const fares = useCircleFares(c, win, step === 'circlevote' ? ranked : top, destinations, faresOn);
  const fair = useMemo(() => fairest(fares.rows, ids), [fares.rows, ids]);
  // Lane G: Waar, Reis and Klaar price the land from the group's style (086)
  // and headcount, the same for every member; without one, the viewer's own.
  const groupCosts = useGroupPricer(c, plan, win, destinations, costs);
  const [styleOpen, setStyleOpen] = useState(false);
  const chatUnread = useCircleUnread(c && step !== 'circlechat' ? c.id : '');
  const onBack = () => onView('circlehub', circleId);

  if (!c) {
    // Signed out (a link opened on another device), or a group that is gone:
    // a drawn picture with one way on, never an empty page.
    const out = !s.userId;
    return (
      <div className="tg-page vr-page fr-page fr-sub-page f4s f4s-gone">
        <SubHead headRef={headRef} title="" onBack={() => onView('home')} />
        <div className={`f4s-invite ${clayClass(0)}`}>
          <ClayCover className="f4s-invite-pic" />
          <h2 className="f4s-invite-h">{out ? t('f4.outTitle') : t('vr.circleGone')}</h2>
          {out && <p className="f4s-invite-l">{t('f4.outLine')}</p>}
          {out && onOpenAuth && <Button variant="primary" go block haptic="tick" onClick={onOpenAuth}>{t('saved.signIn')}</Button>}
        </div>
      </div>
    );
  }
  const avgFor = (pid) => { const r = fair.rows.find((x) => x.id === pid); return r?.complete ? Math.round(r.avg) : null; };
  const isOwner = c.ownerId === s.userId;
  const mine = c.members.find((m) => m.userId === s.userId) || null;
  const isMember = mine?.status === 'joined';
  const madeId = made || decided.planId;
  // Leaving (owner's answer 11): the undo line, then the delete when it ends.
  // The owner has no Leave: nothing exists to hand the circle over.
  const leave = (!isOwner && isMember) ? () => {
    pending.hold(`leave:${c.id}`, () => togetherActions.leaveCircle(c.id).then(() => onView('home')),
      t('fr.leftCircle', { name: c.name }), t('fr.failLine'));
  } : null;

  // The chat (round 5): back goes to the step or page it was opened from.
  // An invitee has no chat yet (087's policies): the invite below.
  if (step === 'circlechat' && mine?.status !== 'invited') {
    const from = chatOrigin(c.id);
    const fromStep = STEPS[from] ? from : '';
    return (
      <CircleChat c={c} me={s.userId} destinations={destinations} headRef={headRef}
        backLabel={t('f4.backTo', { name: fromStep ? t(STEPS[fromStep][1]) : c.name })}
        onBack={() => onView(fromStep || 'circlehub', circleId)} onVote={() => onView('circlevote', circleId)}
        noteStep={fromStep ? STEPS[fromStep][0] : 'who'} />
    );
  }
  // An invitee sees the designed invite on any step (RLS hides the rest).
  const at = mine?.status === 'invited' ? 'circle' : (STEPS[step] ? step : 'circle');
  const [noteStep, titleKey] = STEPS[at];
  let line = '';
  let body;
  if (at === 'circlevote') {
    body = (
      <StepWhere c={c} me={s.userId} ranked={ranked} lead={lead} win={win} name={name} destinations={destinations} costs={groupCosts}
        fares={fares} isOwner={isOwner} isMember={isMember} plan={plan} favorites={favorites} onView={onView} />
    );
  } else if (at === 'circledates') {
    body = <StepWhen c={c} ids={ids} win={win} me={s.userId} isMember={isMember} />;
  } else if (at === 'circleflights') {
    if (win && lead) line = t('f4.tripLine', { dates: fmtShort(win.start, win.end, lang, t('friends.dateJoin')), place: name(lead.destId) });
    body = (
      <StepTravel c={c} me={s.userId} lead={lead} top={top} win={win} name={name} destinations={destinations} costs={groupCosts} fares={fares}
        fairestId={fair.fairestId} plan={plan} isOwner={isOwner} onView={onView} onStyle={plan.has086 ? () => setStyleOpen(true) : null} />
    );
  } else if (at === 'circlepick') {
    body = (
      <StepDone c={c} me={s.userId} lead={lead} name={name} win={win} joined={joined} destinations={destinations} costs={groupCosts}
        avgFor={avgFor} isOwner={isOwner} plan={plan} decided={decided} madeId={madeId} onView={onView} onOpenTripPlan={onOpenTripPlan}
        onNote={setNote} onMade={setMade}
        onOpenChat={isMember ? () => openCircleChat(onView, circleId, at) : null} chatUnread={chatUnread} />
    );
  } else {
    body = <StepWho c={c} me={s.userId} plan={plan} onGone={() => onView('home')} onLeave={leave} />;
  }
  return (
    <StepPage c={c} me={s.userId} step={noteStep} title={t(titleKey)} line={line} headRef={headRef} onBack={onBack}
      onOpenChat={isMember ? () => openCircleChat(onView, circleId, at) : null} chatUnread={chatUnread}>
      {body}
      <span className="vr-live" role="status" aria-live="polite">{note}</span>
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
      {styleOpen && plan.has086 && (
        <GroupStylePage c={c} me={s.userId} plan={plan} win={win} lead={lead} placeName={lead ? name(lead.destId) : ''}
          destinations={destinations} onClose={() => setStyleOpen(false)} />
      )}
    </StepPage>
  );
}

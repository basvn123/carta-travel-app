import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { ArrowLeftIcon } from '../components/Icons.jsx';
import { LoadingBlock } from '../components/StateBlocks.jsx';
import { useTogether } from './useTogether.js';
import { AddFriend } from './AddFriend.jsx';
import { FriendView } from './FriendView.jsx';
import { FriendsSee } from './Privacy.jsx';
import { SettleView } from './SettleUp.jsx';
import { GroupView, NewGroup } from './GroupTrips.jsx';
import { useOverlaps } from './signals.jsx';
import { MeView } from './MeView.jsx';
import { GuestInvite } from './Invite.jsx';
import { VriendenHome, FriendsHeadline, LooksLike } from './home/VriendenHome.jsx';
import { PageFace } from '../components/PageFace.jsx';
import { CircleView } from './circle/CircleView.jsx';
import { NewCircle } from './circle/NewCircle.jsx';
import { drawAllowed } from './vrienden.js';

/**
 * Vrienden (G16, decision 0017; was Together, T928): the people you travel
 * with, on one page behind the header's people door. The route stays
 * `?tab=together`.
 *
 *   home        VriendenHome: one timeline (version 3): the face strip, the
 *               status line, Nu, the months, Zonder datum. Gidsen live on
 *               Ontdek (GuidesStrip), not here.
 *   invite      home with the invite sheet (phone) or popover (desktop) open
 *   me          Jij: your face and handle, what friends see, milestones
 *               (the old `privacy` address lands here)
 *   add, friend, group, newgroup, settle   as before
 *   circle, circlevote, circledates, circleflights, circlepick, newcircle
 *               the kring tool (src/together/circle/)
 *
 * The rules FriendsSpoke wrote down still hold: you add somebody by their
 * exact handle or their link, there is no browsing of people, no presence,
 * no counts of followers; declining and removing are silent; nothing is
 * accepted on anybody's behalf.
 *
 * Motion: figures draw in (the rail's bars, the lanes, the balance bars)
 * only when the page was opened after the app's first paint (`vr-draw`);
 * a deep link straight onto Vrienden shows end states.
 */

const CIRCLE_VIEWS = ['circle', 'circlevote', 'circledates', 'circleflights', 'circlepick'];

export function TogetherPage({
  view = 'home', viewId = '', onView, onClose, destinations, costs, pendingHandle,
  onOpenAuth, onPlanDay, favorites, onPlanPlace, choices, onOpenTripPlan, onOpenSaved,
}) {
  const { t } = useI18n();
  const s = useTogether();
  const headRef = useRef(null);
  const [error, setError] = useState('');
  const [inviteOpen, setInviteOpen] = useState(view === 'invite');
  const [draw] = useState(drawAllowed);
  // Photos fade in as they load (judge 3 fix 2): a load event marks its img;
  // one already loaded is marked at once, so only a new arrival fades.
  const panelRef = useRef(null);
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return undefined;
    const mark = (img) => { if (img?.tagName === 'IMG') img.classList.add('is-loaded'); };
    el.querySelectorAll('img').forEach((img) => { if (img.complete) mark(img); });
    const onLoad = (e) => mark(e.target);
    el.addEventListener('load', onLoad, true);
    return () => el.removeEventListener('load', onLoad, true);
  });
  const meets = useOverlaps(s);
  const v = view === 'privacy' ? 'me' : view;

  // The page heading takes focus on arrival and on every sub-screen.
  useEffect(() => { headRef.current?.focus?.(); }, [v, viewId]);
  useEffect(() => { if (v === 'invite') setInviteOpen(true); }, [v]);
  // Escape steps out of a sub-screen, then closes the page.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (CIRCLE_VIEWS.includes(v) && v !== 'circle') onView('circle', viewId);
      else if (v !== 'home' && v !== 'invite') onView('home');
      else onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [v, viewId, onView, onClose]);
  // An invite link opens on the Add screen with the handle looked up.
  useEffect(() => { if (pendingHandle && s.signedIn) onView('add'); }, [pendingHandle, s.signedIn]); // eslint-disable-line react-hooks/exhaustive-deps -- once per link

  // K1 (G15 phase 2): Settle up of a group that has its trip opens that
  // trip's Costs tab, where the group's costs live with the trip's own;
  // a group with no trip keeps its Settle up page.
  const toView = (next, id) => {
    const g = next === 'settle' ? s.groups.find((x) => x.id === id) : null;
    if (g?.bookedPlanId && onOpenTripPlan) { onOpenTripPlan({ id: g.bookedPlanId, tab: 'costs' }); return; }
    onView(next, id);
  };

  const back = (
    <Button variant="quiet" size="sm" className="tg-back" iconStart={<ArrowLeftIcon size={16} />} onClick={() => onView('home')}>
      {t('tg.title')}
    </Button>
  );

  let body;
  if (!s.signedIn && s.loaded) {
    // Signed out (K1 comp eOut): the page's own frame, its wash and headline,
    // the one line, "What it looks like" and Sign in; a held friend link adds
    // "@bas invites you" with the three steps under it.
    body = (
      <div className="tg-page vr-page vr-out">
        <div className="vr-wash" aria-hidden="true" />
        <div className="vr-head"><FriendsHeadline headRef={headRef} /><PageFace /></div>
        <p className="vr-purpose">{t('tg.signInLine')}</p>
        <LooksLike destinations={destinations} />
        <Button variant="primary" block className="vr-out-go" onClick={onOpenAuth}>{t('saved.signIn')}</Button>
        {pendingHandle && <GuestInvite handle={pendingHandle} />}
      </div>
    );
  } else if (!s.loaded) {
    body = (
      <div className="tg-page vr-page vr-out">
        <div className="vr-wash" aria-hidden="true" />
        <div className="vr-head"><FriendsHeadline headRef={headRef} /><PageFace /></div>
        <LoadingBlock label={t('saved.loading')} rows={3} />
      </div>
    );
  } else if (v === 'add') {
    body = <AddFriend back={back} headRef={headRef} pendingHandle={pendingHandle} aside={<FriendsSee onOpenSaved={onOpenSaved} />} />;
  } else if (v === 'me') {
    body = <MeView back={back} headRef={headRef} onOpenSaved={onOpenSaved} />;
  } else if (v === 'settle') {
    body = <SettleView headRef={headRef} groupId={viewId} onView={onView} />;
  } else if (v === 'friend') {
    body = (
      <FriendView back={back} headRef={headRef} friendId={viewId} destinations={destinations} costs={costs}
        favorites={favorites} onPlanPlace={onPlanPlace} onGone={() => onView('home')} />
    );
  } else if (v === 'group') {
    body = (
      <GroupView back={back} headRef={headRef} groupId={viewId} destinations={destinations} choices={choices}
        onOpenTripPlan={onOpenTripPlan} onSettle={() => toView('settle', viewId)} />
    );
  } else if (v === 'newgroup') {
    body = <NewGroup back={back} headRef={headRef} onCreated={(id) => onView('group', id)} />;
  } else if (v === 'newcircle') {
    body = <NewCircle back={back} headRef={headRef} onCreated={(id) => onView('circle', id)} />;
  } else if (CIRCLE_VIEWS.includes(v)) {
    body = (
      <CircleView circleId={viewId} step={v} onView={onView} headRef={headRef} destinations={destinations}
        onOpenTripPlan={onOpenTripPlan} />
    );
  } else {
    body = (
      <VriendenHome s={s} meets={meets} destinations={destinations} onView={toView} onPlanDay={onPlanDay}
        onOpenSaved={onOpenSaved} onOpenTripPlan={onOpenTripPlan} headRef={headRef}
        inviteOpen={inviteOpen} setInviteOpen={(o) => { setInviteOpen(o); if (!o && v === 'invite') onView('home'); }}
        error={error} setError={setError} />
    );
  }

  return (
    <div className="saved-shell together">
      <div ref={panelRef} className={`panel open account-panel saved-trips-panel tg-panel vr-panel${draw ? ' vr-draw' : ''}`}>
        {/* House style: each view arrives as a pushed view (Route
            primitive); the key only remounts the frame when the view or its
            subject changes. */}
        <div className="tg-route" key={`${v || 'home'}:${viewId || ''}`}>{body}</div>
      </div>
    </div>
  );
}

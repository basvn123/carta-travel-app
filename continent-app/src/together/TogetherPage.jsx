import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { Skeleton } from '../components/ui/index.js';
import { useTogether } from './useTogether.js';
import { AddFriend } from './AddFriend.jsx';
import { FriendView } from './FriendView.jsx';
import { SettleView } from './SettleUp.jsx';
import { GroupView, NewGroup } from './GroupTrips.jsx';
import { useOverlaps } from './signals.jsx';
import { MeView } from './MeView.jsx';
import { GuestInvite } from './Invite.jsx';
import { VriendenHome, LooksLike } from './home/VriendenHome.jsx';
import { FriendsHead } from './ui/FriendsHead.jsx';
import { CircleView } from './circle/CircleView.jsx';
import { CircleHub } from './circle/CircleHub.jsx';
import { CircleCosts } from './circle/CircleCosts.jsx';
import { NewCircle } from './circle/NewCircle.jsx';
import { openCircleChat, useCircleUnread } from './circle/useCircleChat.js';
import { WhoAreYou } from './WhoAreYou.jsx';
import { drawAllowed } from './vrienden.js';
import { restingThemeColor } from '../lib/photoTop.js';
// Last, so it wins over the round 4 and 5 sheets its components bring.
import '../styles/99-polish-v.css';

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
 *   circlehub   a kring's page: Kosten, Plan een reis, its trips, its places;
 *               a kring opened from the home lands here (round 3)
 *   circlecosts the kring's Kosten across its trips and "Zonder reis"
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

// K1 round 5 (lane C): `circlechat` is the group's chat, drawn by CircleView.
const CIRCLE_VIEWS = ['circle', 'circlevote', 'circledates', 'circleflights', 'circlepick', 'circlechat'];
// K1 (decision 2): a group trip's four steps; Escape steps back to Who as in a circle.
const GROUP_VIEWS = ['group', 'groupwhen', 'groupwhere', 'groupdone'];

export function TogetherPage({
  view = 'home', viewId = '', onView, onClose, destinations, costs, pendingHandle,
  onOpenAuth, onPlanDay, favorites, onPlanPlace, choices, onOpenTripPlan, onOpenSaved,
}) {
  const { t } = useI18n();
  const s = useTogether();
  const headRef = useRef(null);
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
  // Owner 2026-12-09 (as My trips): one colour to the very top. The phone
  // paints the status bar from theme-color and the page canvas, both stone;
  // while Friends is open they are its sand, and stone comes back on close.
  useEffect(() => {
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"][data-app]');
    const sand = getComputedStyle(root).getPropertyValue('--plan-sand').trim();
    if (!sand) return undefined;
    // A group's page opened straight from a link has set its photo's tone just before this.
    const photo = root.classList.contains('f5-photo-top') ? root.style.getPropertyValue('--photo-top').trim() : '';
    meta?.setAttribute('content', photo || sand);
    root.classList.add('is-friends-open');
    return () => {
      root.classList.remove('is-friends-open');
      if (meta) meta.setAttribute('content', restingThemeColor(root, meta));
    };
  }, []);
  const meets = useOverlaps(s);
  // Round 5, lane C: the group page's Chat count (lane H draws it).
  const chatUnread = useCircleUnread(view === 'circlehub' ? viewId : '');
  const v = view === 'privacy' ? 'me' : view;

  // The page heading takes focus on arrival and on every sub-screen.
  useEffect(() => { headRef.current?.focus?.(); }, [v, viewId]);
  useEffect(() => { if (v === 'invite') setInviteOpen(true); }, [v]);
  // Escape steps out of a sub-screen, then closes the page.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (CIRCLE_VIEWS.includes(v) || v === 'circlecosts') onView('circlehub', viewId);
      else if (GROUP_VIEWS.includes(v) && v !== 'group') onView('group', viewId);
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
    // Round 3 (owner note 57): a kring from the home opens on its page, not on step 1.
    if (next === 'circle') { onView('circlehub', id); return; }
    const g = next === 'settle' ? s.groups.find((x) => x.id === id) : null;
    if (g?.bookedPlanId && onOpenTripPlan) { onOpenTripPlan({ id: g.bookedPlanId, tab: 'costs' }); return; }
    onView(next, id);
  };

  let body;
  if (!s.signedIn && s.loaded) {
    // Signed out (friends-signed-out.png): My trips' head with only Sign in
    // where the face goes, the one line, "What it looks like" as the days
    // together's photo and Sign in as the go pill; a held friend link adds
    // "@bas invites you" with the three steps over the pill.
    body = (
      <div className="tg-page vr-page fr-page fr-out">
        <div className="vr-wash" aria-hidden="true" />
        <FriendsHead headRef={headRef} />
        <p className="fr-out-line">{t('tg.signInLine')}</p>
        <LooksLike destinations={destinations} />
        {pendingHandle && <GuestInvite handle={pendingHandle} />}
        <div className="fr-out-foot">
          <Button variant="primary" go block className="vr-out-go" haptic="tick" onClick={onOpenAuth}>{t('saved.signIn')}</Button>
        </div>
      </div>
    );
  } else if (!s.loaded) {
    // Loading: the home in grey shapes (the strip, two waiting rows, a photo).
    body = (
      <div className="tg-page vr-page fr-page fr-load">
        <div className="vr-wash" aria-hidden="true" />
        <FriendsHead headRef={headRef} />
        <div className="fr-skel" role="status">
          <span className="sr-only">{t('saved.loading')}</span>
          <span className="fr-skel-strip">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="fr-skel-face" />)}</span>
          {[0, 1].map((i) => (
            <span key={i} className="fr-skel-row">
              <Skeleton className="fr-skel-pic" />
              <span className="fr-skel-lines"><Skeleton h={16} w="80%" /><Skeleton className="fr-skel-mini" /></span>
            </span>
          ))}
          <Skeleton className="fr-skel-photo" />
        </div>
      </div>
    );
  } else if (v === 'add') {
    // The four switches moved to You (plan P42): "Change what friends see".
    body = (
      <AddFriend headRef={headRef} onBack={() => onView('home')} onOpenMe={() => onView('me')} pendingHandle={pendingHandle}
        favorites={favorites} destinations={destinations} />
    );
  } else if (v === 'me') {
    body = (
      <MeView headRef={headRef} onBack={() => onView('home')} onOpenSaved={onOpenSaved} favorites={favorites} destinations={destinations} />
    );
  } else if (v === 'settle') {
    body = <SettleView headRef={headRef} groupId={viewId} onView={onView} />;
  } else if (v === 'friend') {
    // K1 round 5, lane P: "Plan samen een reis" opens a new group with this friend ticked (the id rides as viewId).
    body = (
      <FriendView onBack={() => onView('home')} headRef={headRef} friendId={viewId} destinations={destinations}
        favorites={favorites} onPlanPlace={onPlanPlace} onGone={() => onView('home')} onPlanDay={onPlanDay}
        onOpenTripPlan={onOpenTripPlan} onNewGroup={s.circlesMissing ? null : (id) => onView('newcircle', id)} />
    );
  } else if (GROUP_VIEWS.includes(v)) {
    body = (
      <GroupView groupId={viewId} step={v} onView={onView} headRef={headRef} destinations={destinations} choices={choices}
        onOpenTripPlan={onOpenTripPlan} onSettle={() => toView('settle', viewId)} />
    );
  } else if (v === 'who') {
    body = <WhoAreYou headRef={headRef} onView={onView} />;
  } else if (v === 'newgroup') {
    body = <NewGroup onBack={() => onView('home')} headRef={headRef} onCreated={(id) => onView('group', id)} />;
  } else if (v === 'newcircle') {
    // From a friend's page the friend comes ticked and Back returns there (round 5, lane P).
    const from = s.links.some((l) => l.kind === 'friend' && l.userId === viewId) ? viewId : '';
    body = (
      <NewCircle onBack={() => (from ? onView('friend', from) : onView('home'))} headRef={headRef}
        preselect={from ? [from] : []} onCreated={(id) => onView('circlehub', id)} />
    );
  } else if (v === 'circlehub') {
    body = (
      <CircleHub circleId={viewId} onView={onView} headRef={headRef} destinations={destinations} costs={costs} onOpenTripPlan={onOpenTripPlan}
        onOpenChat={() => openCircleChat(onView, viewId, 'circlehub')} chatUnread={chatUnread} />
    );
  } else if (v === 'circlecosts') {
    const c = s.circles.find((x) => x.id === viewId) || null;
    body = <CircleCosts c={c} onBack={() => onView('circlehub', viewId)} onView={onView} headRef={headRef} destinations={destinations} onOpenTripPlan={onOpenTripPlan} />;
  } else if (CIRCLE_VIEWS.includes(v)) {
    body = (
      <CircleView circleId={viewId} step={v} onView={onView} headRef={headRef} destinations={destinations} costs={costs}
        onOpenTripPlan={onOpenTripPlan} favorites={favorites} onOpenAuth={onOpenAuth} />
    );
  } else {
    body = (
      <VriendenHome s={s} meets={meets} destinations={destinations} favorites={favorites} onView={toView} onPlanDay={onPlanDay}
        onOpenSaved={onOpenSaved} onOpenTripPlan={onOpenTripPlan} headRef={headRef}
        inviteOpen={inviteOpen} setInviteOpen={(o) => { setInviteOpen(o); if (!o && v === 'invite') onView('home'); }} />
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

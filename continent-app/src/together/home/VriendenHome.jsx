import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useAuth } from '../../auth/AuthContext.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { ChevronDownIcon, EyeOffIcon, EyeIcon } from '../../components/Icons.jsx';
import { Button } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { FriendTripPanel } from '../../auth/FriendTripPanel.jsx';
import { useSharedLists } from '../../auth/sharedLists.js';
import { ExampleBar } from '../../auth/mytrips/TripParts.jsx';
import { requestSavedList } from '../../auth/mytrips/openList.js';
import { formatMoney } from '../../lib/money.js';
import { openShared } from '../../lib/sharedElement.js';
import { togetherActions } from '../useTogether.js';
import { rankProposals } from '../../lib/circles/rank.js';
import { IS_FRIENDS_MOCK } from '../friendsMock.js';
import { InviteSheet } from '../Invite.jsx';
import { firstName, nameOf } from '../parts.jsx';
import { fmtWhere } from '../../auth/friendFacts.js';
import { placeOf, daysUntil, drawAllowed } from '../vrienden.js';
import { usePlaceNames, joinNames } from '../PlaceName.jsx';
import { buildTimeline, waitingOf, stripOf, exampleTimeline, NOW_CAP, STRIP_CAP } from './timeline.js';
import { tokenMs } from '../../lib/motion.js';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { Face } from '../ui/Face.jsx';
import { TabStrip } from '../../components/ui/TabStrip.jsx';
import { ShareRing, SeenSheet } from './SeenSheet.jsx';
import { FriendsHead } from '../ui/FriendsHead.jsx';
import { UndoLine } from '../ui/UndoLine.jsx';
import { usePending } from '../usePending.js';
import { PENDING_MS } from '../pending.js';
import { RequestCard } from './RequestCard.jsx';
import { NamesCtx, ExCtx, MeetCtx, useName, reduced, domId } from './homeCtx.js';
import { MeetHero, LaterCard, useWho } from './Moments.jsx';
import { GroupCards } from './GroupCards.jsx';
import { TheirTripsEmpty } from './TheirTripsEmpty.jsx';
import { useMedia } from '../../browse/settings/settingsBits.jsx';

/**
 * The Friends home (G16, decision 0017; K1 reel tabs v2, checkpoint E,
 * `friends-home.png`, `friends-home-end.png`, `friends-desktop.png`).
 *
 * The head (Friends, Invite a friend), the strip of faces (you first,
 * friends by their soonest trip, people you asked, circles), "Waiting for
 * you" with its count as the status, then the first month with the days
 * together, "Later" with every later moment, and "Groups" with each circle
 * and group trip. timeline.js builds the moments, so each fact shows once.
 *
 * From 1024 px the head, the faces and what waits stay in a sticky left
 * pane; the right pane has the month chips, the first month, and Later and
 * Groups beside it. With no friends the page offers "See an example", the
 * My trips pattern: the same page filled by exampleTimeline under the
 * example bar, where every action stays on the page and nothing is saved or
 * sent.
 */

const todayIso = () => new Date().toISOString().slice(0, 10);

// One staged arrival (K1, decision 0019; it replaced the once-per-load rise of
// decision 0017 v3): once a session, when the traveller opens Friends through
// its door. Never at the app's first paint or on a deep link, never with
// reduced motion (drawAllowed); CSS plays it from .is-arriving.
const ARRIVED = 'carta.friendsArrived.v1';
function useArrival() {
  const [on] = useState(() => {
    try {
      if (!drawAllowed() || sessionStorage.getItem(ARRIVED)) return false;
      sessionStorage.setItem(ARRIVED, '1');
      return true;
    } catch {
      return false;
    }
  });
  return on;
}

// The scroller a sticky element sticks in: the nearest ancestor that scrolls.
function scrollerOf(el) {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}
// The catalogue photo behind "What it looks like": Lisbon, else the first of
// these with a photo. An illustration, never data.
const LOOKS_PLACES = ['LIS', 'OPO', 'NAP', 'FLR', 'PRG', 'BCN'];

/* ---------------------------------------------------------- shared parts */

/**
 * "What it looks like" (K1, `friends-signed-out.png`): the days together's
 * photo card with its cream pill, "Your dates meet here" over "You and a
 * friend in Porto", your face and a "?" over its foot. An illustration, not
 * data, so it reads as one picture and holds no control.
 */
export function LooksLike({ destinations, me = '', meName = '' }) {
  const { t } = useI18n();
  const id = LOOKS_PLACES.find((k) => destinations?.[k]?.image?.url) || null;
  const name = usePlaceNames(destinations, id ? [id] : []);
  const dest = id ? destinations[id] : null;
  const title = t('vr.looksTitle', { place: id ? name(id, dest.city) : '' });
  return (
    <figure className="fr-meet fr-looks" role="img" aria-label={`${t('vr.looksLike')}: ${title}. ${t('vr.looksLine')}`}>
      <div className="fr-meet-ph fr-m-ph" aria-hidden="true">
        {dest && <HeroImage url={dest.image.url} image={dest.image} className="fr-m-img" maxWidth={1280} ratio={[3, 2]}
          sizes="(min-width: 768px) 640px, 100vw" />}
        <div className="fr-meet-top"><span className="fr-pill">{t('vr.looksLike')}</span></div>
        <div className="fr-m-t"><span className="fr-m-go"><span className="fr-m-cap">{t('vr.looksLine')}</span><span className="fr-m-tt">{title}</span></span></div>
      </div>
      <span className="fr-duo" aria-hidden="true">
        {me ? <Face id={me} me={me} name={meName} size="l" /> : <span className="fr-face fr-face-l fr-tone-you" />}
        <span className="fr-face fr-face-l fr-tone-1"><span className="fr-face-i">?</span></span>
      </span>
    </figure>
  );
}

function monthName(month, lang, today, style = 'long') {
  const d = new Date(`${month}-15T12:00:00Z`);
  const same = month.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(lang, { month: style, ...(same ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(d);
}

/* ---------------------------------------------------------- Nu */

// The place a Nu row names, for its photo: your trip someone asks to join,
// a kring's leading proposal, a group trip's first place.
function nuPlace(w) {
  if (w.kind === 'join') return (w.plan?.destination_ids || [])[0] || null;
  if (w.circle) return rankProposals(w.circle.proposals || [], w.circle.votes || [])[0]?.destId || null;
  if (w.group) return (w.group.options || []).find((o) => o.kind === 'where')?.destId || null;
  return null;
}

function NuRow({ w, me, destinations, onView, state, onAnswer, onLater, laterOk, onDecline, onExDone }) {
  const { t, lang } = useI18n();
  const name = useName();
  const ex = useContext(ExCtx);
  const who = firstName(w.person.name) || w.person.name;
  const eur = (c) => formatMoney(Math.abs(c) / 100, { precision: 'whole' });
  const planName = (p, label) => label || p?.label || joinNames((p?.destination_ids || []).map((id) => name(id)), lang) || fmtWhere(p?.cities || []) || t('tg2.yourTrip');
  let title = '';
  let ok = null; // [label, action, the word once it is in]
  let no = null;
  let go = null; // a step to another screen, not a call: [label, action]
  let declined = '';
  switch (w.kind) {
    case 'request':
      title = t('vr.wantsFriend', { name: w.person.name });
      ok = [t('friends.accept'), () => togetherActions.accept(w.linkId), t('fr.doneFriends')]; no = () => togetherActions.remove(w.linkId);
      declined = t('fr.declinedRequest', { name: who }); break;
    case 'join':
      title = t('vr.wantsJoin', { name: who, place: planName(w.plan, w.label) });
      ok = [t('friends.accept'), () => togetherActions.answerJoin(w.requestId, true), t('fr.doneAccepted')]; no = () => togetherActions.answerJoin(w.requestId, false);
      declined = t('fr.declinedRequest', { name: who }); break;
    case 'coplanInvite':
      title = t('vr.invitesYou', { name: who, place: w.invite.label || fmtWhere(w.invite.cities) });
      ok = [t('coplan.join'), () => togetherActions.takeInvite(w.invite.tripPlanId), t('fr.doneJoined')]; no = () => togetherActions.refuseInvite(w.invite.tripPlanId);
      declined = t('fr.declinedInvite', { name: who }); break;
    case 'groupInvite':
      title = t('vr.invitesYou', { name: who, place: w.group.title });
      ok = [t('coplan.join'), () => togetherActions.respondGroup(w.group.id, true), t('fr.doneJoined')]; no = () => togetherActions.respondGroup(w.group.id, false);
      declined = t('fr.declinedInvite', { name: who }); break;
    case 'groupVote':
      title = t('vr.waitsVote', { trip: w.group.title });
      go = [t('vr.vote'), () => onView('group', w.group.id)]; break;
    case 'circleInvite':
      title = t('vr.invitesYou', { name: who, place: w.circle.name });
      ok = [t('coplan.join'), () => togetherActions.respondCircle(w.circle.id, true), t('fr.doneJoined')]; no = () => togetherActions.respondCircle(w.circle.id, false);
      declined = t('fr.declinedInvite', { name: who }); break;
    case 'circleVote':
      title = t('vr.waitsVote', { trip: w.circle.name });
      go = [t('vr.vote'), () => onView('circlevote', w.circle.id)]; break;
    case 'balance':
      title = w.cents > 0 ? t('vr.getsFrom', { amount: eur(w.cents), name: who }) : t('vr.youOweAmt', { amount: eur(w.cents), name: who });
      go = [t('tg2.settleUp'), () => onView('settle', w.groupId)]; break;
    default: break;
  }
  const fact = w.kind === 'circleVote' ? t(w.n === 1 ? 'vr.voteWait1' : 'vr.votesWait', { n: w.n }) : '';
  const { photo } = placeOf(destinations, [nuPlace(w)].filter(Boolean));
  // In the example an answer plays its end state here and goes nowhere.
  const local = () => onExDone(w.id);
  const [menu, setMenu] = useState(false);
  const button = ok
    ? { label: ok[0], done: ok[2], state: state === 'folding' ? 'done' : state, onPress: () => onAnswer(w, ex ? local : ok[1]) }
    : go ? { label: go[0], haptic: 'tick', onPress: () => (ex ? local() : go[1]()) } : null;
  return (
    <>
      <RequestCard person={w.person} me={me} photo={photo} title={title} fact={fact}
        prefix={ex ? <span className="sr-only">{t('mt.example')}: </span> : null}
        ok={button} later={laterOk ? () => onLater(w.id) : null} laterLabel={t('vr.later')}
        onMore={no ? () => setMenu(true) : null} moreLabel={t('fr.moreFor', { name: w.person.name })}
        failLine={t('fr.failLine')} folding={state === 'folding'} />
      {menu && (
        <MenuSheet title={title} labelId={`fr-m-${w.id}`} onClose={() => setMenu(false)}
          note={w.kind === 'coplanInvite' ? t('fr.coplanKeeps') : ''}>
          {(close) => (
            <MenuRow danger icon={<HouseIcon.close size={20} />} onClick={() => { close(); onDecline(w, ex ? local : no, declined); }}>
              {t('friends.decline')}
            </MenuRow>
          )}
        </MenuSheet>
      )}
    </>
  );
}

// How long a card shows its done word before it folds, and the fold: the
// tick draws over both (--dur-tick), and the card has left within the half
// second a tap's layout change is allowed (CLS).
const DONE_HOLD = () => tokenMs('--dur-2', 200);
const FOLD = () => tokenMs('--dur-3', 320);

function NuBand({ items, count, me, destinations, onView, onExDone, pending }) {
  const { t } = useI18n();
  const [later, setLater] = useState([]);
  const [all, setAll] = useState(false);
  // A card being answered: { [id]: { w, at, state } }. It stays on screen
  // with its button's state until the answer is in, then folds (plan 4).
  const [held, setHeld] = useState({});
  const set = (id, patch) => setHeld((h) => (patch ? { ...h, [id]: { ...h[id], ...patch } } : Object.fromEntries(Object.entries(h).filter(([k]) => k !== id))));
  const visible = items.filter((w) => !pending.isHidden(w.id));
  // A declined card has left the count at once, as it left the list.
  const left = count - (items.length - visible.length);
  // "Later" moves a row to the end for this visit; nothing is stored.
  const order = [...visible.filter((w) => !later.includes(w.id)), ...later.map((id) => visible.find((w) => w.id === id)).filter(Boolean)];
  // An answered card has left the data; it keeps its place until it folds.
  for (const [id, h] of Object.entries(held)) if (!order.some((w) => w.id === id)) order.splice(Math.min(h.at, order.length), 0, h.w);
  if (!order.length) return null;
  // A row that is folding away no longer counts: the next one takes its place
  // as the fold starts, inside the half second a tap's layout change is allowed.
  const folding = order.filter((w) => held[w.id]?.state === 'folding').length;
  const shown = all ? order : order.slice(0, NOW_CAP + folding);
  const onAnswer = (w, fn) => {
    set(w.id, { w, at: order.findIndex((x) => x.id === w.id), state: 'working' });
    Promise.resolve().then(fn).then(() => {
      set(w.id, { state: 'done' });
      setTimeout(() => {
        if (reduced()) { set(w.id, null); return; }
        set(w.id, { state: 'folding' });
        setTimeout(() => set(w.id, null), FOLD());
      }, DONE_HOLD());
    }, () => set(w.id, { state: 'failed' }));
  };
  const onDecline = (w, fn, text) => pending.hold(w.id, fn, text, t('fr.failLine'));
  return (
    <section className="vr-band is-nu fr-wait" id="vr-b-now" aria-labelledby="vr-b-now-h">
      <div className="fr-label">
        <h2 className="fr-label-h" id="vr-b-now-h" tabIndex={-1}>{t('fr.waiting')}</h2>
        {/* The count stays the status line for readers only: no count after
            a label (owner rule), and "All 7" and the dock say it (audit 2026-12-10). */}
        <span className="fr-label-n sr-only" data-fr="status" role="status">
          <b className="fr-count num" aria-hidden="true">{left}</b><span>{t('fr.waitingN', { n: left })}</span>
        </span>
        {order.length > NOW_CAP && (
          <Pressable className="fr-all" haptic="tick" aria-expanded={all} onClick={() => setAll((v) => !v)}>
            {all ? t('vr.fewer') : t('vr.allN', { n: order.length })}<HouseIcon.arrow size={14} />
          </Pressable>
        )}
      </div>
      <ul className="fr-wait-l">
        {shown.map((w, i) => (
          <li key={w.id} className="vr-a is-lift" style={{ '--t': 480 + i * 60 }}>
            <NuRow w={w} me={me} destinations={destinations} onView={onView} state={held[w.id]?.state || null}
              onAnswer={onAnswer} onDecline={onDecline} onExDone={onExDone}
              onLater={(id) => setLater((l) => [...l.filter((x) => x !== id), id])} laterOk={order.length > 1} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------------------------------------------------- the strip, the status */

// The name a face is read by holds its visible word (WCAG 2.5.3): the
// visible first name (and "Asked" under it), with the rest of the name for
// screen readers only.
function FaceButton({ line, before = '', after = '', sub = '', face, onPress, kind = 'friend' }) {
  const ex = useContext(ExCtx);
  const ref = useRef(null);
  const inner = (
    <>
      <span className="fr-sface-d" data-shared="">{face}</span>
      <span className="fr-sface-n">
        {before && <span className="sr-only">{before}</span>}{line}{after && <span className="sr-only">{after}</span>}
      </span>
      {sub && <span className="fr-sface-s">{sub}</span>}
    </>
  );
  if (ex || !onPress) return <span className={`fr-sface is-${kind}`}>{inner}</span>;
  return <Pressable ref={ref} className={`fr-sface is-${kind}`} haptic="tick" onClick={() => onPress(ref.current)}>{inner}</Pressable>;
}
const restOf = (full, first) => (full && full !== first && full.startsWith(first) ? full.slice(first.length) : '');

// Your friends (round 3, comp v6 board A4; owner: "one block, no sideways
// scrolling"): Invite first, then your friends with what waits from each as
// a ring and a count, then a person you asked (dashed, "Asked"), as a grid
// that wraps at every width. You are the face in the head (SeenSheet.jsx);
// groups have their own tab.
function Strip({ items, me, waits, onFriend, onPending, hidden, onInvite, inviteRef }) {
  const { t } = useI18n();
  const ex = useContext(ExCtx);
  const [all, setAll] = useState(false);
  const list = items.filter((p) => p.kind !== 'circle' && !hidden(`link:${p.linkId}`));
  const rest = list.length - STRIP_CAP;
  const shown = all || rest <= 0 ? list : list.slice(0, STRIP_CAP);
  // In the example nothing in the row is a control, so the row itself
  // takes focus to be scrolled by keyboard.
  return (
    <nav className="fr-strip f3-grid" aria-label={t('vr.peopleNav')}>
      <ul>
        {/* Invite opens the row (owner 2026-12-10, comp round 2 frame 3, as
            Stories): a dashed face with a plus, then you, then your people. */}
        <li className="vr-a is-lift" style={{ '--t': 240 }}>
          {ex || !onInvite ? (
            <span className="fr-sface is-invite">
              <span className="fr-sface-d"><span className="fr-face fr-face-m fr-invite-ring" aria-hidden="true"><HouseIcon.plus size={24} /></span></span>
              <span className="fr-sface-n">{t('ng.inviteFace')}</span>
            </span>
          ) : (
            <Pressable ref={inviteRef} className="fr-sface is-invite" haptic="tick" aria-haspopup="dialog" onClick={onInvite}>
              <span className="fr-sface-d"><span className="fr-face fr-face-m fr-invite-ring" aria-hidden="true"><HouseIcon.plus size={24} /></span></span>
              <span className="fr-sface-n">{t('ng.inviteFace')}</span>
            </Pressable>
          )}
        </li>
        {shown.map((p, i) => {
          const n = waits?.get(p.id) || 0;
          return (
            <li key={`${p.kind}:${p.id}`} className="vr-a is-lift" style={{ '--t': 280 + Math.min(i, 7) * 40 }}>
              {p.kind === 'friend' && (
                <FaceButton line={firstName(p.name)} after={restOf(p.name, firstName(p.name))} onPress={(el) => onFriend(p.id, el)}
                  face={<Face id={p.id} me={me} name={p.name} emoji={p.emoji} wait={n > 0} count={n} />} />
              )}
              {p.kind === 'pending' && (
                <FaceButton kind="pending" line={firstName(p.name)} after={`${restOf(p.name, firstName(p.name))}, `} sub={t('vr.asked')} onPress={() => onPending(p)}
                  face={<Face id={p.id} me={me} name={p.name} state="open" />} />
              )}
            </li>
          );
        })}
        {rest > 0 && !all && (
          <li>
            <Pressable className="fr-sface is-all" haptic="tick" aria-expanded={all} onClick={() => setAll(true)}>
              <span className="fr-sface-d"><span className="fr-face fr-face-m fr-sface-more num" aria-hidden="true">+{rest}</span></span>
              <span className="fr-sface-n">{t('vr.allN', { n: list.length })}</span>
            </Pressable>
          </li>
        )}
      </ul>
    </nav>
  );
}

// With nothing waiting, the status is one quiet line under the strip: the
// next moment with a friend (a tap goes to it), or that nothing is shared.
function Status({ next, hasFriends, onGo, ex }) {
  const { t } = useI18n();
  const name = useName();
  const who = useWho();
  let body = null;
  let target = '';
  if (next) {
    const d = daysUntil(next.at);
    const place = next.kind === 'circle' ? next.src.name : next.kind === 'group' ? next.src.title : name(next.placeIds[0], next.city);
    body = (
      <>
        <span>{t('vr.nextUp', { who: who(next.people), place })}</span>
        <span className="fr-status-r">{d <= 0 ? t('vr.today') : t(d === 1 ? 'vr.inDay1' : 'vr.inDays', { n: d })}</span>
      </>
    );
    target = domId(next.id);
  } else body = <span>{hasFriends ? t('vr.nothingShared') : t('vr.noFriendsYet')}</span>;
  return (
    <div className="fr-status vr-a" style={{ '--t': 160 }} data-fr="status" role="status">
      {target && !ex ? (
        <Pressable className="fr-status-go" haptic="tick" onClick={() => onGo(target)}>{body}<ChevronDownIcon size={16} /></Pressable>
      ) : <span className="fr-status-go">{body}</span>}
    </div>
  );
}

/* ---------------------------------------------------------- desktop: the month chips */

// From 1024 px (friends-desktop.png) the months are chips over the right
// pane; a chip goes to its month's first card, and the month in view is the
// chosen chip.
function MonthChips({ bands, labels, onGo }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const [on, setOn] = useState(bands[0]?.key || '');
  useEffect(() => {
    const el = ref.current;
    if (!el || bands.length < 2) return undefined;
    const sc = scrollerOf(el);
    const target = sc || window;
    let raf = 0;
    const check = () => {
      raf = 0;
      if (!el.getClientRects().length) return;
      const edge = el.getBoundingClientRect().bottom + 24;
      let cur = bands[0].key;
      for (const bd of bands) {
        const first = document.getElementById(bd.anchor);
        if (first && first.getBoundingClientRect().top <= edge) cur = bd.key;
      }
      setOn(cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => { target.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, [bands]);
  if (bands.length < 2) return null;
  return (
    <nav ref={ref} className="fr-chips vr-a" style={{ '--t': 200 }} aria-label={t('vr.months')}>
      {bands.map((bd) => (
        <Pressable key={bd.key} className={`fr-chip${on === bd.key ? ' is-on' : ''}`} haptic="tick" aria-current={on === bd.key ? 'true' : undefined}
          onClick={() => { setOn(bd.key); onGo(bd.anchor); }}>{labels[bd.key]}</Pressable>
      ))}
    </nav>
  );
}

/* ---------------------------------------------------------- the page */

const isGroup = (m) => m.kind === 'circle' || m.kind === 'group';

// Mensen | Groepen (round 3, owner note 58: the tabs as high as they go),
// kept for the visit so coming back from a group lands on Groups again.
const TAB_KEY = 'carta.friendsTab.v1';
const readTab = () => {
  try { return sessionStorage.getItem(TAB_KEY) === 'groups' ? 'groups' : 'people'; } catch { return 'people'; }
};

export function VriendenHome({
  s, meets, destinations, onView, onPlanDay, onOpenSaved, onOpenTripPlan, headRef, inviteOpen, setInviteOpen, favorites = null,
}) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const lists = useSharedLists(user, { mock: IS_FRIENDS_MOCK });
  const [example, setExample] = useState(false);
  // The example's own answers and hides, on this page only (judge v3-1 fix 9).
  const [exDone, setExDone] = useState([]);
  const [exHidden, setExHidden] = useState([]);
  const [openId, setOpenId] = useState('');
  // Months whose "n more" the traveller opened.
  const [opened, setOpened] = useState([]);
  const [laterAll, setLaterAll] = useState(false);
  const wide = useMedia('(min-width: 1024px)');
  const [newOpen, setNewOpen] = useState(false);
  const [tab, setTabState] = useState(readTab);
  const setTab = (id) => { setTabState(id); try { sessionStorage.setItem(TAB_KEY, id); } catch { /* private mode: the tab lasts this visit */ } };
  const [seenOpen, setSeenOpen] = useState(false);
  const seenRef = useRef(null);
  const [pendingOpen, setPendingOpen] = useState(null);
  // The days together's "..." ({ m, el, title }) and the line after Hide.
  const [meetMenu, setMeetMenu] = useState(null);
  const [hideLine, setHideLine] = useState(null);
  const newRef = useRef(null);
  const inviteRef = useRef(null);
  const arriving = useArrival();
  const today = todayIso();
  const friends = s.links.filter((l) => l.kind === 'friend');
  const pending = usePending();
  const cancelAsk = (p) => pending.hold(`link:${p.linkId}`, () => togetherActions.remove(p.linkId),
    t('fr.cancelledTo', { name: firstName(p.name) }), t('fr.failLine'));
  const onFind = () => { setInviteOpen(false); onView('add'); };
  // Hide has a real reverse (showMeet), so its line closes on its own.
  useEffect(() => {
    if (!hideLine) return undefined;
    const id = setTimeout(() => setHideLine(null), PENDING_MS);
    return () => clearTimeout(id);
  }, [hideLine]);

  const exWords = { circle: t('vr.exCircle'), list: t('vr.exList') };
  const ex = useMemo(() => (example ? exampleTimeline(destinations, today, exWords) : null),
    [example, destinations, today, exWords.circle, exWords.list]); // eslint-disable-line react-hooks/exhaustive-deps -- the words, not the object
  const data = useMemo(() => {
    if (ex) {
      const overlaps = ex.overlaps.filter((o) => !exHidden.includes(o.key));
      return { ...ex, waiting: ex.waiting.filter((w) => !exDone.includes(w.id)), overlaps, meets: overlaps };
    }
    const coplans = {};
    for (const [pid, co] of Object.entries(s.coplannersByPlan || {})) coplans[pid] = co.map((c) => ({ id: c.userId, name: c.name, emoji: c.emoji }));
    return {
      userId: s.userId, links: s.links, friendTrips: s.friendTrips, myPlans: s.myPlans, overlaps: meets, meets,
      waiting: waitingOf(s), circles: s.circles || [], groupTrips: s.groups || [],
      sharedLists: lists.missing ? [] : lists.lists || [], coplans,
    };
  }, [ex, s, meets, lists, exDone, exHidden]);
  const me = data.userId;
  const tl = useMemo(() => buildTimeline({ ...data, me }, today), [data, me, today]);
  const strip = useMemo(() => stripOf({ links: data.links, friendTrips: data.friendTrips, circles: data.circles }, today), [data, today]);
  const name = usePlaceNames(destinations, [
    ...data.friendTrips.flatMap((tr) => tr.destinationIds || []),
    ...data.meets.map((o) => o.destId),
    ...data.myPlans.flatMap((p) => p.destination_ids || []),
    ...data.circles.flatMap((c) => c.proposals.map((p) => p.destId)),
    ...tl.undated.flatMap((m) => m.placeIds),
  ]);
  const meName = ex ? t('vr.you') : nameOf(s.me) || t('vr.you');
  const hasFriends = strip.some((p) => p.kind === 'friend');
  const friendIds = new Set((data.links || []).filter((l) => l.kind === 'friend').map((l) => l.userId));

  const go = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
    (el.querySelector('.fr-label-h, .fr-m-go, .fr-gc') || el).focus?.({ preventScroll: true });
  };
  // A face grows into the friend page's face (a 320 ms shared element; a
  // fade where View Transitions are missing).
  const openFriend = (id, el) => openShared(el, `friend:${id}`, () => onView('friend', id));
  const onOpen = (m) => {
    if (m.kind === 'overlap' || m.kind === 'friendTrip') {
      const id = m.kind === 'overlap' ? m.src.theirs.tripPlanId : m.src.tripPlanId;
      setOpenId((c) => (c === id ? '' : id));
    } else if (m.kind === 'myTrip' || m.kind === 'coplan') onOpenTripPlan?.(m.src.id);
    else if (m.kind === 'circle') onView('circle', m.src.id);
    else if (m.kind === 'group') onView('group', m.src.id);
    else if (m.kind === 'list') { requestSavedList(m.src.id); onOpenSaved?.(); }
  };
  // A group needs only a name now; friends or a link come after (owner 2026-12-09).
  const canCircle = !ex && !s.circlesMissing;
  const canGroup = !ex && !s.groupsMissing;
  // A new group is the first tile of Groups, the one button for it (owner
  // note 57: "keep only one Nieuwe groep"). With both kinds open it asks
  // which (a group, or a group trip with shared costs); with one it goes.
  const onNew = (canCircle || canGroup)
    ? () => (canCircle && canGroup ? setNewOpen(true) : onView(canCircle ? 'newcircle' : 'newgroup'))
    : null;
  const invite = () => (s.me?.handle ? setInviteOpen(true) : onFind());
  const wideInvite = useMedia('(min-width: 1024px)');
  const zero = !example && friends.length === 0;
  const meetCtx = ex
    ? { hidden: new Set(exHidden), hide: (k) => setExHidden((h) => [...h, k]), show: (k) => setExHidden((h) => h.filter((x) => x !== k)) }
    : { hidden: s.hidden || new Set(), hide: (k) => togetherActions.hideMeet(k), show: (k) => togetherActions.showMeet(k) };
  const onHide = (m) => {
    meetCtx.hide(m.src.key);
    setHideLine({ key: m.src.key, text: t('fr.hiddenWith', { name: firstName(m.src.friendName) }) });
  };

  // What waits on you, per friend: the ring and count on their face in the strip.
  const waits = new Map();
  for (const w of tl.now) if (w.person?.id) waits.set(w.person.id, (waits.get(w.person.id) || 0) + 1);
  // Friends, but nothing shared and nothing waiting (K1 comp eQuiet): a ghost
  // of the first moment card and New as two tiles.
  // Your own trips may stand on the timeline; with no friend on any moment
  // the page is still "nothing shared yet".
  const quiet = !ex && hasFriends && !tl.now.length && [...tl.bands.flatMap((b) => [...b.moments, ...b.hidden]), ...tl.undated].every((m) => !m.people.length);

  // The first month holds the days together (friends-home.png "May"); every
  // later moment stands under "Later"; circles and group trips, dated or not,
  // under "Groups" (friends-home-end.png).
  // Their trips (owner note 56): a trip that is only yours stays in Reizen,
  // so no card here says "nothing shared" beside your own plans.
  // Hun reizen holds other people's trips only (owner note 57): not your own plans, not a list you
  // own (it stays in Reizen, Bewaard), and the groups have their own tab.
  const theirs = (m) => !isGroup(m) && m.kind !== 'myTrip' && !(m.kind === 'list' && m.src?.mine);
  const bands = tl.bands
    .map((b) => ({ ...b, moments: b.moments.filter(theirs), hidden: b.hidden.filter(theirs) }))
    .filter((b) => b.moments.length + b.hidden.length > 0)
    .map((b) => ({ ...b, anchor: domId((b.moments[0] || b.hidden[0]).id) }));
  const groups = [...tl.bands.flatMap((b) => [...b.moments, ...b.hidden]), ...tl.undated].filter(isGroup);
  const undatedRest = tl.undated.filter(theirs);
  const [first, ...later] = bands;
  const labels = Object.fromEntries(tl.bands.map((b) => [b.key, b.thisMonth ? t('vr.thisMonth') : monthName(b.month, lang, today)]));
  let order = 0;
  const item = (m) => {
    const panel = m.kind === 'overlap' ? m.src.theirs.tripPlanId : m.kind === 'friendTrip' ? m.src.tripPlanId : '';
    const open = Boolean(panel) && openId === panel;
    const tt = 620 + Math.min(order++, 8) * 60;
    return (
      <li key={m.id} id={domId(m.id)} className={`fr-mo vr-a${m.saffron ? ' vr-a-hero' : ''}`} style={{ '--t': tt }}>
        {m.saffron && m.kind === 'overlap' ? (
          <MeetHero m={m} me={me} meName={meName} destinations={destinations} open={open} onOpen={onOpen} onPlanDay={onPlanDay}
            onMore={(mm, el, title) => setMeetMenu({ m: mm, el, title })} />
        ) : <LaterCard m={m} me={me} destinations={destinations} open={open} onOpen={onOpen} />}
        {open && <div className="fr-mo-panel"><FriendTripPanel planId={panel} destinations={destinations} /></div>}
      </li>
    );
  };
  const monthItems = (b) => {
    const isOpen = opened.includes(b.key);
    const list = isOpen ? [...b.moments, ...b.hidden] : b.moments;
    const out = list.map(item);
    if (b.hidden.length && !isOpen) {
      out.push(
        <li key={`${b.key}:more`} className="fr-mo is-more">
          <Pressable className="fr-more" haptic="tick" aria-expanded={false} onClick={() => setOpened((o) => [...o, b.key])}>
            <HouseIcon.plus size={16} />{t('vr.moreIn', { n: b.hidden.length, month: b.thisMonth ? t('vr.thisMonth').toLowerCase() : monthName(b.month, lang, today) })}
          </Pressable>
        </li>,
      );
    }
    return out;
  };
  // From 1024 px Later shows its first card and "n more" in place, so Groups
  // stands on the first screen beside the days together (friends-desktop.png).
  const firstItems = first ? monthItems(first) : null;
  const laterAllItems = [...later.flatMap(monthItems), ...undatedRest.map(item)];
  const laterCards = laterAllItems.filter((el) => !String(el.key).endsWith(':more'));
  const laterRest = wide && !laterAll && first ? laterCards.length - 1 : 0;
  const laterShown = laterRest > 0 ? laterCards.slice(0, 1) : laterAllItems;

  const tabs = [{ id: 'people', label: t('vr.peopleNav') }, { id: 'groups', label: t('fr.groups') }];
  const people = tab === 'people';
  const hasTheirs = Boolean(first) || later.length > 0 || undatedRest.length > 0;
  const theirEmpty = people && !ex && hasFriends && !hasTheirs;

  return (
    <NamesCtx.Provider value={name}>
      <div className={`tg-page vr-page fr-page vr-home vr-v3 f3-home is-tab-${tab}${ex ? ' is-example' : ''}${zero && people ? ' is-zero' : ''}${quiet ? ' is-quiet' : ''}${arriving ? ' is-arriving' : ''}`}>
        <div className="vr-wash" aria-hidden="true" />
        <div className="vr-left">
          <div className="vr-a" style={{ '--t': 60 }}>
            <FriendsHead headRef={headRef}
              face={ex ? null : <ShareRing onOpen={() => setSeenOpen(true)} openRef={seenRef} expanded={seenOpen} />} />
          </div>
          {ex && <ExampleBar onClose={() => { setExample(false); setExDone([]); setExHidden([]); }} />}
          <div className="f3-tabs vr-a" style={{ '--t': 120 }}>
            <TabStrip label={t('tg.title')} tabs={tabs} value={tab} onChange={setTab} panelId="f3-panel" className="f3-strip" />
          </div>
          <ExCtx.Provider value={Boolean(ex)}>
          <MeetCtx.Provider value={meetCtx}>
            {people && !zero && (
              <section className="f3-sec f3-friends" aria-labelledby="f3-friends-h">
                <div className="fr-label vr-a" style={{ '--t': 180 }}><h2 className="fr-label-h" id="f3-friends-h" tabIndex={-1}>{t('f3.yourFriends')}</h2></div>
                <Strip items={strip} me={me} waits={waits}
                  onFriend={openFriend} onPending={(p) => setPendingOpen(p)} hidden={pending.isHidden}
                  onInvite={invite} inviteRef={inviteRef} />
              </section>
            )}
            {inviteOpen && s.me?.handle && (
              <InviteSheet anchorRef={wideInvite ? inviteRef : null} onFind={onFind}
                onClose={() => { setInviteOpen(false); inviteRef.current?.focus?.(); }} />
            )}
            {seenOpen && (
              <SeenSheet anchorRef={wideInvite ? seenRef : null} favorites={favorites} destinations={destinations}
                onOpenSaved={onOpenSaved}
                onClose={() => { setSeenOpen(false); seenRef.current?.focus?.(); }} />
            )}
            {/* The next moment stays the page's status for readers; the
                cards below say it to the eye (owner note 56). */}
            {/* Round 4: with nothing of theirs, Hun reizen's drawn empty state says it (no "Nog niets gedeeld" line). */}
            {people && tl.count === 0 && !theirEmpty && <Status next={tl.next} hasFriends={hasFriends} onGo={go} ex={Boolean(ex)} />}
            {pendingOpen && !ex && (
              <MenuSheet title={t('fr.sentTo', { name: pendingOpen.name })} labelId="fr-sent-h" onClose={() => setPendingOpen(null)}>
                {(close) => (
                  <MenuRow danger icon={<HouseIcon.close size={20} />} onClick={() => { close(); cancelAsk(pendingOpen); }}>{t('fr.cancelRequest')}</MenuRow>
                )}
              </MenuSheet>
            )}
            <UndoLine line={pending.line || hideLine}
              onUndo={pending.line ? pending.undo : () => { if (hideLine) meetCtx.show(hideLine.key); setHideLine(null); }}
              onClose={pending.line ? pending.dismiss : () => setHideLine(null)} />
            {people && (
              <div className="vr-side">
                <NuBand key={ex ? 'ex' : 'live'} items={tl.now} count={tl.count} me={me} destinations={destinations} onView={onView} pending={pending}
                  onExDone={(id) => setExDone((d) => [...d, id])} />
              </div>
            )}
          </MeetCtx.Provider>
          </ExCtx.Provider>
        </div>
        {/* No friends yet (owner 2026-12-10, "the same as Reizen"): the
            picture, one line, Invite as the go pill and "See an example"
            quiet, which fills this page under Reizen's example bar. */}
        {zero && people && (
          <StateScreen
            className="fr-state fr-first fr-zero"
            picture={{ main: HouseIcon.people, small: HouseIcon.plus }}
            line={t('ng.zeroLine')}
            action={{ label: t('ng.inviteGo'), onClick: invite, haptic: 'tick' }}
            quiet={{ label: t('mt.seeExample'), onClick: () => setExample(true), example: true }}
          />
        )}
        <ExCtx.Provider value={Boolean(ex)}>
        <MeetCtx.Provider value={meetCtx}>
          <div className="vr-main fr-main" id="f3-panel" role="tabpanel" aria-label={people ? t('vr.peopleNav') : t('fr.groups')}>
            {people && (
              <>
                {(hasTheirs || theirEmpty) && (
                  <div className="fr-label f3-their-h vr-a" style={{ '--t': 560 }}><h2 className="fr-label-h" id="f3-their-h" tabIndex={-1}>{t('f3.theirTrips')}</h2></div>
                )}
                <MonthChips bands={bands} labels={labels} onGo={go} />
                <div className={`fr-cols${first ? ' has-now' : ''}`}>
                  {first && (
                    <section className="fr-col fr-month" aria-labelledby="fr-month-h">
                      <div className="fr-label sr-only"><h3 className="fr-label-h" id="fr-month-h" tabIndex={-1}>{labels[first.key]}</h3></div>
                      <ul className="fr-mo-l">{firstItems}</ul>
                    </section>
                  )}
                  {(later.length > 0 || undatedRest.length > 0) && (
                    <div className="fr-col">
                      <section className="fr-later-sec" aria-labelledby="fr-later-h">
                        <div className="fr-label sr-only"><h3 className="fr-label-h" id="fr-later-h" tabIndex={-1}>{t('fr.later')}</h3></div>
                        <ul className="fr-mo-l">
                          {laterShown}
                        </ul>
                        {laterRest > 0 && (
                          <Pressable className="fr-more" haptic="tick" aria-expanded={false} onClick={() => setLaterAll(true)}>
                            <HouseIcon.plus size={16} />{t('fr.nMore', { n: laterRest })}
                          </Pressable>
                        )}
                      </section>
                    </div>
                  )}
                </div>
                {/* Nothing of theirs yet: Reizen's state picture and one line
                    (owner note 57), the way the empty Reizen list says it. */}
                {quiet && !theirEmpty && (
                  <StateScreen className="fr-state fr-quiet" picture={{ main: HouseIcon.people, small: HouseIcon.plus }} line={t('vr.quietCap')} />
                )}
                {/* Round 4 (owner notes 62 a, 63 e; V8Mensen): nothing of theirs yet is a drawn picture with the example. */}
                {theirEmpty && <TheirTripsEmpty onExample={() => setExample(true)} />}
              </>
            )}
            {!people && (
              <section className="fr-groups-sec f3-groups vr-a" style={{ '--t': 180 }} aria-label={t('fr.groups')}>
                <GroupCards items={groups} me={me} meName={meName} friendIds={friendIds} destinations={destinations} onOpen={onOpen}
                  onNew={onNew} newRef={newRef} newOpen={newOpen} />
              </section>
            )}
          </div>
          {newOpen && (
            <MenuSheet title={t('fr.newGroup')} labelId="fr-new-h" anchorRef={newRef} onClose={() => { setNewOpen(false); newRef.current?.focus(); }}>
              {(close) => (
                <>
                  {canCircle && <MenuRow icon={<HouseIcon.people size={20} />} onClick={() => { close(); onView('newcircle'); }}>{t('vr.newCircle')}</MenuRow>}
                  {canGroup && <MenuRow icon={<HouseIcon.euro size={20} />} onClick={() => { close(); onView('newgroup'); }}>{t('tg.newGroup')}</MenuRow>}
                </>
              )}
            </MenuSheet>
          )}
          {meetMenu && (
            <MenuSheet title={meetMenu.title} labelId="fr-meet-menu-h" anchorRef={{ current: meetMenu.el }}
              onClose={() => { const el = meetMenu.el; setMeetMenu(null); el?.focus?.(); }}>
              {(close) => (
                <MenuRow icon={<EyeOffIcon size={20} />} onClick={() => { const m = meetMenu.m; close(); onHide(m); }}>{t('fr.hideOverlap')}</MenuRow>
              )}
            </MenuSheet>
          )}
        </MeetCtx.Provider>
        </ExCtx.Provider>
      </div>
    </NamesCtx.Provider>
  );
}

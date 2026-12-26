import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, useSyncExternalStore, Suspense, startTransition, useDeferredValue } from 'react';
import { AppHeader } from './components/AppHeader.jsx';
import { ShellFaceContext } from './shell/ShellFaceContext.js';
import { useHasHeader } from './hooks/useIsDesktop.js';
import { setFooterNavigate } from './components/SiteFooter.jsx';
import { AnnouncementBar, PassExpiryBanner, BottomSlot } from './components/AnnouncementBar.jsx';
import { SettingsContext } from './components/SettingsLine.jsx';
import { CloseIcon } from './components/Icons.jsx';
import { crossTab } from './lib/sharedElement.js';
import { useDialogExit } from './lib/motion.js';
import { useFocusTrap } from './hooks/useFocusTrap.js';
import { SectionBoundary } from './components/ErrorBoundary.jsx';
import { MaintenanceGate } from './components/MaintenanceGate.jsx';
import { ExploreTab } from './browse/ExploreTab.jsx';
import { DestinationsTab } from './browse/DestinationsTab.jsx';
import Logo from './components/Logo.jsx';
import LoadingScreen from './components/LoadingScreen.jsx';
// The home page (T462). In the entry bundle, not lazy: it is what a first
// visit paints, and a lazy chunk cost that paint about 1.8 s on a slow
// phone (React suspends and renders the shell twice; T462 report).
import { HomePage } from './browse/home/HomePage.jsx';
// T1209 (G14): the new home, behind its flag (off until T1111-a); its own chunk.
import { homeVariant } from './browse/home/homeVariant.js';
// The module once fetched: drawn directly then, because React.lazy suspends
// once even for a chunk already loaded, and the shell's first effects would
// run before its retry.
let homeG14Ready = null;
const loadHomeG14 = () => import('./browse/home/HomeG14.jsx').then((m) => { homeG14Ready = m.default; return m; });
const HomeG14Lazy = React.lazy(loadHomeG14);
// The Style Studio carries Motion, so it loads the first time a door opens it.
const StyleStudio = React.lazy(() => import('./browse/styles/StyleStudio.jsx').then((m) => ({ default: m.StyleStudio })));
function HomeG14(props) {
  const Ready = homeG14Ready;
  if (Ready) return <Ready {...props} />;
  return <Suspense fallback={<TabFallback />}><HomeG14Lazy {...props} /></Suspense>;
}
// K1 round 3 (V7, V12): resolves once the shown trip or day page is drawn
// (mounted, not loading its plan, no loading block), or after `capMs`. The
// tab change's fade waits on it, so it never fades into a loading block.
// Polled by timer: a view transition holds rendering, and so rAF, meanwhile.
function pageDrawn(capMs = 1200) {
  const t0 = Date.now();
  const shown = (sel) => [...document.querySelectorAll(`main.app-main ${sel}`)].some((el) => !el.closest('.tab-keep-hidden'));
  return new Promise((resolve) => {
    const check = () => {
      const drawn = shown('.trip-planner-screen') && !shown('[aria-busy="true"]') && !shown('.tab-fallback');
      if (drawn || Date.now() - t0 > capMs) resolve();
      else setTimeout(check, 16);
    };
    check();
  });
}
const homeVariantNow = () => {
  let store = null;
  try { store = window.sessionStorage; } catch { store = null; }
  return homeVariant(window.location.search, store);
};
// With the G14 home chosen, fetch its chunk while the catalogue loads, so it
// paints the moment the shell does instead of one round trip later.
if (typeof window !== 'undefined' && homeVariantNow() === 'g14') loadHomeG14().catch(() => {});



import { tripDaysBetween, DEFAULT_LIFESTYLE } from './lib/runtime_pricing.js';
import { priceDays, priceDaysSliced, priceRequest } from './lib/price/index.js';
import { warmWays, flightFiles } from './lib/settings/index.js';
import { homePoint } from './lib/travelWay.js';
import { partyOf } from './lib/party.js';
import { loadStaysFor, setLiveBase, useStaysVersion } from './lib/staysData.js';
import { FirstRunContext } from './lib/firstRunContext.js';
import { normalizeTaste } from './lib/taste.js';
import { loadInitialState, tabHref, routeFromSearch, placeOf, VIEW_KEYS, countryFromHash, isForeignLink, readMirror } from './lib/urlState.js';
import { isOn } from './lib/flags.js';
import { usePlaceRows } from './hooks/usePlaceRows.js';
import { readFavList, isFav, favDestIds, favKey, toggleFav as toggleFavKey } from './lib/favorites.js';
import { noteSaved, noteUnsaved, loadSavedLists } from './lib/savedLists.js';
import { basisOf } from './lib/price/priceView.js';
import { stayMethod } from './lib/price/stayMethod.js';
import { trackFunnel, stepOfTab } from './lib/funnelCounts.js';
import { readTripShareFromUrl, decodeTripShare, readDayShareFromUrl } from './lib/shareLink.js';
import { readShareTokenFromUrl, stripShareTokenFromUrl } from './auth/tripShares.js';
import { readFriendHandleFromUrl, stripFriendHandleFromUrl, holdFriendHandle } from './auth/friends.js';
import { readGroupLink, stripGroupLink, holdGroupLink, joinByLink } from './auth/groupLinks.js';
import { linkSeats, holdClaim } from './auth/groupSeats.js';
import { OPEN_VRIENDEN } from './together/openVrienden.js';
import { resolveNames } from './together/placeNameCache.js';
import { togetherDestIds, refreshTogether } from './together/useTogether.js';
import { IconButton } from './components/ui/index.js';
import { readCoplanTokenFromUrl, stripCoplanTokenFromUrl, holdCoplanToken, acceptCoplanLink } from './auth/coplanners.js';
import { readGuideIdFromUrl, stripGuideIdFromUrl } from './community/guides.js';

import { readTrailFromUrl } from './lib/trails.js';
import { readDestFromUrl, destFromHash } from './lib/dossier.js';
import { readBeachFromUrl } from './lib/beaches.js';
import { readRegionFromUrl, regionFromHash } from './lib/regions.js';
import { readLakeFromUrl } from './lib/lakes.js';
import { readMountainFromUrl } from './lib/mountains.js';
import { readCycleFromUrl } from './lib/cycling.js';
import { readTripFromUrl } from './lib/trips.js';
import { loadTripDraft } from './planner/tripDraftStore.js';
import { tripsStore } from './planner/tripsStore.js';
import { prefetchTripPlan } from './auth/tripPlanStorage.js';
import { askResume, onPausedChange, pausedRun } from './planner/flow/flowMemory.js';
import { requestNowAdd } from './planner/flow/flowBack.js';
import { loadDeviceTrip } from './planner/deviceTripStore.js';
import { bindDayPlanCloud } from './planner/dayPlanSync.js';
import { AuthProvider, useAuth } from './auth/AuthContext.jsx';
import { I18nProvider, useI18n } from './i18n/index.jsx';
import { AuthModal } from './auth/AuthModal.jsx';
import { AuthGate } from './auth/AuthGate.jsx';
import { SharedTripView } from './auth/SharedTripView.jsx';
import { ResetPasswordScreen } from './auth/ResetPasswordScreen.jsx';
import { PaywallProvider } from './hooks/usePaywall.jsx';
import { LegalFromUrl } from './components/LegalFromUrl.jsx';
import { originHome, nearestOrigin } from './lib/origins.js';
import { airportsNear, originsWithin, DEFAULT_REACH } from './lib/airportReach.js';
import { loadSweptOrigins } from './lib/flights/flightData.js';
import { useAppData } from './hooks/useAppData.js';
import { Button } from './components/Button.jsx';
import { CATALOGUE_MODE, loadFullCatalogue } from './lib/appData.js';
import { readFirstVisit, markHomeSeen, FIRST_VISIT_OPENS_HOME } from './lib/homeVisit.js';
import { PASSES_ON } from './lib/pricing.js';
import { useDestinationSearch } from './hooks/useDestinationSearch.js';
import { useAccountSync } from './hooks/useAccountSync.js';
import { useUrlSync } from './hooks/useUrlSync.js';
import { useKeyboardOpen } from './hooks/useKeyboardOpen.js';
import { usePanelState } from './hooks/usePanelState.js';
import { loadStoredStyles, useTravelStyles } from './hooks/useTravelStyles.js';
import { StyleDock } from './components/dock/StyleDock.jsx';
import { PriceSheet } from './components/price/PriceSheet.jsx';
import { useFilterState } from './hooks/useFilterState.js';
import { useReach } from './lib/reach.js';
import { resolveWhen, whenMonth, xmFromSearch } from './lib/when.js';
import { gatewayCity } from './lib/rating.js';
import { reportPriceDrops, mayAsk } from './lib/priceDrop.js';
import { roundHomePoint } from './lib/shareKeys.js';
import { loadEmailPrefs } from './auth/account/emailPrefs.js';
import { ExploreBand } from './browse/band/ExploreBand.jsx';
// G12: the Settings sheet loads on its first open.
const SettingsSheet = React.lazy(() => import('./browse/settings/SettingsSheet.jsx').then((m) => ({ default: m.SettingsSheet })));
import { TabFallback } from './shell/TabFallback.jsx';
import { DayPlannerTab, PlanFlow, PricingPage, TripPlannerTab, screenReady, warmScreens, whenScreen } from './shell/lazyScreens.js';
import { AppOverlays } from './shell/AppOverlays.jsx';
import { useAppOpeners } from './shell/useAppOpeners.js';
import { useAppSettingsValue } from './shell/useAppSettingsValue.js';
import { markArrival } from './auth/mytrips/arrival.js';
import { keepListScroll, dropListScroll } from './auth/mytrips/listScroll.js';
import { LAYER_VIEWS, layerOf, layerState, layerStep, stepsToList, dayBackIsStep } from './shell/tripsLayer.js';

// Once someone picks "continue without an account" on the entry gate, don't
// ask again on this device, only a fresh sign-in should bring accounts back.
const GUEST_KEY = 'continent.guestMode.v1';
// A first visit with no link can open on the home page (T194); for now it
// opens on Explore (lib/homeVisit.js FIRST_VISIT_OPENS_HOME).
// Read here, once, at module load: a component initializer runs twice under
// StrictMode and the dossier reader strips the hash between the two passes,
// so a hash link would read as a first visit on the second pass.
const FIRST_VISIT = (() => {
  if (!FIRST_VISIT_OPENS_HOME) return false;
  try { return readFirstVisit(window.localStorage, window.location.search, window.location.hash); } catch { return false; }
})();

// Whether a trip plan is open on this device: what a bare `?tab=plan` and the
// Plan door open (T496). A draft with stops, or a saved plan being edited.
function hasPlanOpen() {
  const d = loadTripDraft();
  if (d && (d.planId || d.stops?.length)) return true;
  // T656: a trip made in the new flow is open from Create trip on, before it
  // has a route: the Plan door reopens its page, not the opening screen.
  try {
    const raw = window.localStorage.getItem('carta.plannerDraft.v1');
    return Boolean(raw && JSON.parse(raw)?.settings?.trip?.created);
  } catch { return false; }
}


// The pass picker used to be mounted here, in the account panel and in the
// day planner, each opening it on its own terms. It now lives inside
// PaywallProvider (hooks/usePaywall.jsx), which is the single place that
// decides when a traveller is asked and how often.


export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        {/* Inside AuthProvider because the gate lets admins through, and it
            cannot know who is asking before the session resolves. */}
        <MaintenanceGate>
          <TravelApp />
        </MaintenanceGate>
      </AuthProvider>
    </I18nProvider>
  );
}

// G12, D10 (lane 1, explore-top-2 profile): Explore is redrawn only when one
// of its own inputs changes, not on every render of the shell (a setting
// tap re-rendered all 18,000 of its elements in the tap's own task).
const ExploreTabKept = React.memo(ExploreTab);

// The latest handlers behind identities that never change, so a handler
// rebuilt on each render does not defeat ExploreTabKept's memo.
// A context value for Explore: while `hold` is on (a re-price runs) the value
// Explore last drew, else the live value, deferred, so a change reaches
// Explore's cards in a background render and never in the tap's own task.
function useHeldWhile(hold, value) {
  const later = useDeferredValue(value);
  const drawn = useRef(value);
  const out = hold ? drawn.current : later;
  useLayoutEffect(() => { drawn.current = out; });
  return out;
}

function useLatestHandlers(fns) {
  const ref = useRef(fns);
  useLayoutEffect(() => { ref.current = fns; });
  const [stable] = useState(() => Object.fromEntries(
    Object.keys(fns).map((k) => [k, (...a) => ref.current[k]?.(...a)]),
  ));
  return stable;
}

function TravelApp() {
  const { t, lang } = useI18n();
  const {
    configured: authConfigured, user, recoveryMode,
    loading: authLoading, emailConfirmed, dismissEmailConfirmed,
  } = useAuth();
  // State carried in the URL / localStorage (shareable + survives reload).
  const [init] = useState(() => loadInitialState());
  // The place the address names (T496, roadmap 1.15): read once at load,
  // old addresses included (LEGACY_TABS in lib/urlState.js). Null without a
  // query, when the visit's default decides.
  const [bootRoute] = useState(() => (typeof window !== 'undefined' && window.location.search
    ? routeFromSearch(window.location.search, { hasPlan: hasPlanOpen() })
    : null));
  // Read once at module load (FIRST_VISIT), marked seen by the effect.
  const firstVisit = FIRST_VISIT;
  useEffect(() => { try { markHomeSeen(window.localStorage); } catch { /* blocked */ } }, []);

  // Grouped UI state (see usePanelState / useFilterState).
  const {
    authModalOpen, setAuthModalOpen,
    authModalMode, setAuthModalMode, accountOpen, setAccountOpen,
    savedTripsOpen, setSavedTripsOpen,
  } = usePanelState();
  const {
    priceMode, setPriceMode, countryFilter, setCountryFilter, countryNot, setCountryNot,
    tripKinds, setTripKinds, ratingRange, setRatingRange, gemOnly, setGemOnly,
    unescoOnly, setUnescoOnly, topBeachOnly, setTopBeachOnly,
    bigOnly, setBigOnly,
    topPick, setTopPick, reachHours, setReachHours,
    sortKey, setSortKey, showFavOnly, setShowFavOnly,
  } = useFilterState(init);

  // Whether this visitor has already dismissed the entry gate as a guest.
  // Signing in overrides it automatically since `user` then takes priority.
  // Whether this visitor has said "continue without an account" before. Since
  // the gate stopped fronting the app this no longer suppresses anything on
  // load; it is kept because signing out clears it, which is how the gate
  // knows a returning stranger from someone who just left an account.
  const [, setGuestMode] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem(GUEST_KEY) === '1'
  );
  // Whether the entry gate has been asked for (see showGate below). False on
  // every cold start: browsing is the default.
  const [gateRequested, setGateRequested] = useState(false);
  // Which spoke the account panel opens on. The header's Friends button is
  // its own door into the same panel, so it says where to land. The nonce
  // remounts the panel on every such open: initialView only seeds state, so
  // without it a second press while the panel already stands open would do
  // nothing at all.
  const [adminOpen, setAdminOpen] = useState(false);
  const [accountView, setAccountView] = useState('home');
  const [accountEntry, setAccountEntry] = useState(0);
  // Together (T928): a page over the view like My trips and Account, with
  // its own sub-screen (tv=) and the friend or group it is about (tg=).
  const [togetherOpen, setTogetherOpen] = useState(false);
  const [togetherView, setTogetherView] = useState({ view: 'home', id: '' });
  // Somebody's invite link (#friend=<handle>). Read once at startup, like
  // every other hash this app answers, and stripped from the bar right away.
  const [pendingFriend, setPendingFriend] = useState(() => readFriendHandleFromUrl());
  useEffect(() => {
    if (pendingFriend) stripFriendHandleFromUrl();
  }, [pendingFriend]);
  // An invite opens the friends page as soon as there is an account to open
  // it for. A guest lands on the account hub instead, which is where signing
  // in is, and the handle waits: dropping it would waste the one tap the
  // sender was trying to save.
  // T928: the link opens Together's Add screen, the handle looked up there.
  // G16: a guest's handle is held through sign-in (holdFriendHandle) and
  // cleared once the signed-in Add screen has it.
  useEffect(() => {
    if (!pendingFriend) return;
    setSavedTripsOpen(false);
    setAccountOpen(false);
    setTogetherView({ view: user ? 'add' : 'home', id: '' });
    setTogetherOpen(true);
    holdFriendHandle(user ? null : pendingFriend);
  }, [pendingFriend, user, setAccountOpen, setSavedTripsOpen]);

  // G16 (block 6): any surface can open a friend or a Vrienden view
  // (together/openVrienden.js) without a prop chain.
  useEffect(() => {
    const on = (e) => openTogether(e.detail?.view || 'home', e.detail?.id || '');
    window.addEventListener(OPEN_VRIENDEN, on);
    return () => window.removeEventListener(OPEN_VRIENDEN, on);
  });

  // A kring link (#circle=<id>, G16): held through sign-in like the friend
  // handle, then the kring opens for its members. RLS answers nothing to a
  // non-member, so the page says the kring was not found and shows nothing.
  // K1 (owner 2026-12-09, migration 082): the link may carry a key
  // (#circle=<id>&k=<token>, #gtrip=<id>&k=<token>) that lets anyone with it
  // join, someone new to Viantra too: held through sign-up, then answered
  // once, and the group opens. A wrong or old key opens the group's "not
  // found" page, as a link without a key does for a non-member.
  const [pendingGroupLink, setPendingGroupLink] = useState(() => readGroupLink());
  useEffect(() => {
    const link = pendingGroupLink;
    if (!link) return undefined;
    stripGroupLink();
    if (!user) { holdGroupLink(link); setTogetherView({ view: 'home', id: '' }); setTogetherOpen(true); return undefined; }
    holdGroupLink(null);
    let live = true;
    const open = () => {
      if (!live) return;
      setSavedTripsOpen(false);
      setAccountOpen(false);
      setTogetherView({ view: link.kind === 'gtrip' ? 'group' : 'circle', id: link.id });
      setTogetherOpen(true);
      setPendingGroupLink(null);
    };
    if (!link.key) { open(); return () => { live = false; }; }
    const join = () => joinByLink(link)
      .then(() => refreshTogether())
      .catch((e) => console.warn('[group link] could not join:', e?.message || e))
      .finally(open);
    // 083 (owner 2026-12-10, "a bit like Tricount"): a group with named
    // seats asks "Who are you?" first; without open seats, or before 083
    // is applied, the link joins at once as before.
    linkSeats(link)
      .then((preview) => {
        if (!live) return;
        if (!preview?.seats?.length) { join(); return; }
        holdClaim({ link, ...preview });
        setSavedTripsOpen(false);
        setAccountOpen(false);
        setTogetherView({ view: 'who', id: link.id });
        setTogetherOpen(true);
        setPendingGroupLink(null);
      })
      .catch(() => { if (live) join(); });
    return () => { live = false; };
  }, [pendingGroupLink, user, setAccountOpen, setSavedTripsOpen]);

  // An invite to plan a trip together (#coplan=<token>, migration 052, T434).
  // Held in session storage until it is used, so a guest can sign in or
  // create an account first (Google leaves the page and comes back). Signed
  // in, the link is answered once: the trip joins My trips, which opens on it,
  // and one line in the bottom slot says what happened.
  const [pendingCoplan, setPendingCoplan] = useState(() => readCoplanTokenFromUrl());
  const [coplanNote, setCoplanNote] = useState('');
  useEffect(() => {
    if (!pendingCoplan) return;
    stripCoplanTokenFromUrl();
    holdCoplanToken(pendingCoplan);
  }, [pendingCoplan]);
  useEffect(() => {
    if (!pendingCoplan || authLoading) return undefined;
    if (!user) {
      if (authConfigured) { setAuthModalMode('signup'); setAuthModalOpen(true); }
      return undefined;
    }
    let live = true;
    const done = (status, label) => {
      if (!live) return;
      holdCoplanToken(null);
      setPendingCoplan(null);
      const key = { joined: 'coplan.linkJoined', own: 'coplan.linkOwn', blocked: 'coplan.linkBlocked', too_many: 'coplan.linkTooMany' }[status]
        || 'coplan.linkGone';
      setCoplanNote(t(key, { trip: label || t('saved.fallbackTrip') }));
      if (status === 'joined' || status === 'own') { setAccountOpen(false); setSavedTripsOpen(true); }
    };
    acceptCoplanLink(pendingCoplan).then((r) => done(r.status, r.label)).catch(() => done('gone'));
    return () => { live = false; };
  }, [pendingCoplan, user, authLoading, authConfigured, setAuthModalMode, setAuthModalOpen, setAccountOpen, setSavedTripsOpen, t]);
  useEffect(() => {
    if (!coplanNote) return undefined;
    const id = setTimeout(() => setCoplanNote(''), 8000);
    return () => clearTimeout(id);
  }, [coplanNote]);

  // A shortlist to decide on together (#together=<code>, T808,
  // lib/recommend/together.js TOGETHER_HASH): read once at startup, stripped
  // from the bar, opened as a sheet over whatever tab shows. No account: the
  // whole shortlist is in the code. Read here by hand so the first load does
  // not carry the shortlist code.
  const [togetherCode, setTogetherCode] = useState(() => {
    const h = typeof window === 'undefined' ? '' : window.location.hash || '';
    return h.startsWith('#together=') ? h.slice('#together='.length) : null;
  });
  useEffect(() => {
    if (togetherCode && window.location.hash.startsWith('#together=')) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, at startup

  // The published guides gallery, and a direct link to one of them
  // (#guide=<id>). Same rule as every other hash this app answers: read once
  // at startup, acted on, then stripped from the bar. A guide is readable
  // signed out, so this deliberately does not wait for an account.
  const [guidesOpen, setGuidesOpen] = useState(false);
  const [pendingGuide, setPendingGuide] = useState(() => readGuideIdFromUrl());
  useEffect(() => {
    if (!pendingGuide) return;
    stripGuideIdFromUrl();
    setAccountOpen(false);
    setSavedTripsOpen(false);
    setTogetherOpen(false);
    setGuidesOpen(true);
    // pendingGuide only ever moves to '' after this (openGuides, the gallery's
    // close), which returns early, so the link still opens the guide once.
  }, [pendingGuide, setAccountOpen, setSavedTripsOpen]);

  const openGuides = () => {
    setAccountOpen(false);
    setSavedTripsOpen(false);
    setTogetherOpen(false);
    setPendingGuide('');
    setGuidesOpen(true);
  };

  // My trips and Account are places with an address (T496, roadmap 1.15):
  // opening one writes one history step, so Back, and a phone's swipe back,
  // close it onto the view under it instead of leaving Viantra. A second press
  // on the door no longer closes it: a place is left by going to another
  // place or by Back, the way every section is.
  const pushOverlay = (key, opts) => {
    try {
      if (window.history.state?.cartaOverlay !== key) {
        window.history.pushState({ cartaOverlay: key }, '', tabHref(key, window.location.search, opts));
      }
    } catch { /* sandboxed: the page still opens */ }
  };
  const openAccountAt = (view) => {
    // The old Friends spoke lives on Together now (T928).
    if (view === 'friends') { openTogether('home'); return; }
    setGuidesOpen(false);
    setSavedTripsOpen(false);
    setTogetherOpen(false);
    setAccountView(view);
    setAccountEntry((n) => n + 1);
    if (!accountOpen) pushOverlay('account', { view });
    setAccountOpen(true);
  };
  // T933: a section change inside Account writes one history step, so its
  // address names the section and Back walks out of it. A step Back or
  // Forward already moved to is not written again.
  const onAccountView = useCallback((v) => {
    setAccountView(v);
    try {
      const cur = routeFromSearch(window.location.search, { hasPlan: hasPlanOpen() });
      if (cur.overlay === 'account' && (cur.accountView || 'home') !== v) {
        window.history.pushState({ cartaOverlay: 'account', av: v }, '', tabHref('account', window.location.search, { view: v }));
      }
    } catch { /* sandboxed: the section still shows */ }
  }, []);
  const openSaved = () => {
    setAccountOpen(false);
    setTogetherOpen(false);
    setGuidesOpen(false);
    if (!savedTripsOpen) { pushOverlay('trips'); markArrival(); }
    setSavedTripsOpen(true);
  };
  // Closed by its own control (Escape, a panel's close), a page steps back
  // over the entry its opening pushed, so the history holds no dead step;
  // the popstate handler below then closes it. Opened from an address, there
  // is no such entry and it simply closes.
  const closeOverlay = () => {
    if (window.history.state?.cartaOverlay && (accountOpen || savedTripsOpen || togetherOpen)) {
      try { window.history.back(); return; } catch { /* sandboxed */ }
    }
    setAccountOpen(false);
    setSavedTripsOpen(false);
    setTogetherOpen(false);
  };
  // Together (T928) and its sub-screens: the page is one history step, and
  // each sub-screen one more, so Back walks out of a friend's page onto the
  // page, then off the page.
  function openTogether(view = 'home', id = '') {
    // G16 (judge 3 fix 1): the place names start loading with the press, so
    // Vrienden opens with them in the reader's language.
    resolveNames(data?.destinations, togetherDestIds(), lang);
    setGuidesOpen(false);
    setSavedTripsOpen(false);
    setAccountOpen(false);
    const next = { view: view || 'home', id: id || '' };
    try {
      const st = window.history.state || {};
      if (st.cartaOverlay !== 'together' || st.tv !== next.view || (st.tg || '') !== next.id) {
        window.history.pushState({ cartaOverlay: 'together', tv: next.view, tg: next.id },
          '', tabHref('together', window.location.search, next));
      }
    } catch { /* sandboxed: the page still opens */ }
    setTogetherView(next);
    setTogetherOpen(true);
  }
  // My trips and the account hub cover the whole screen. The tab behind them
  // is inert while they are open, so Tab, a screen reader and the heading
  // outline stay inside the page the traveller is looking at (T186). React 18
  // has no boolean inert, so the attribute is written as an empty string.
  const behindPanel = savedTripsOpen || accountOpen || togetherOpen ? '' : undefined;

  // One door into a section, whatever pressed it: the header tabs, the brand
  // mark, the phone's bottom bar and the empty-shelf links all land on the
  // tab AND clear whatever was standing over it. Account and My trips are
  // full-height pages on desktop (z-index 56, everything below the bar), so a
  // switch that left one open moved the underline to Explore while Explore
  // stayed hidden behind the account page: the tab said one thing and the
  // screen said another.
  //
  // Stable: the handovers further down take it as a dependency, and every
  // setter it closes over is a useState setter.
  //
  // A section change also writes one history entry (T381, the navigation
  // rule), so the browser's and the phone's Back return to the previous
  // section instead of leaving Viantra. `replace` is for the doors that open a
  // section at boot from a shared link: they must not add an entry the
  // traveller never asked for.
  const activeTabRef = useRef(null);
  // Whether My trips or Account stands over the view, for the stable door
  // below: leaving one for the view under it is still a step in the history.
  const overlayOpenRef = useRef(false);
  overlayOpenRef.current = accountOpen || savedTripsOpen || togetherOpen;
  const savedOpenRef = useRef(false);
  savedOpenRef.current = savedTripsOpen;
  // K1 (trip overview, decision 2026-12-10): a trip opened from My trips is a
  // layer of Reizen (shell/tripsLayer.js). Read from the history entry, so a
  // reload or a step back onto the trip keeps it.
  const [tripsLayer, setTripsLayer] = useState(() => {
    try { return layerOf(window.history.state); } catch { return null; }
  });
  const tripsLayerRef = useRef(tripsLayer);
  // B4: the trip page (or day) of the layer a dock tap left, { view, id }, or null.
  const lastTripRef = useRef(null);
  // Back on the layer any other way (Back, Forward, a door) makes the memory moot.
  useEffect(() => { if (tripsLayer) lastTripRef.current = null; }, [tripsLayer]);
  //
  // A real section change by the traveller moves (T391, rule R5): the new
  // tab fades in and rises 8 px through crossTab() in lib/sharedElement.js,
  // while the header and the bar stay put. A boot door (`replace`) and a
  // press on the section already showing change nothing on screen, so they
  // commit at once.
  // K1 round 3 (V12): a section whose chunk is not in yet is waited for
  // (whenScreen, capped) before anything changes, so the tap goes straight
  // from this screen to that one instead of through a loading block.
  // The planners also wait for the full catalogue (they read every place).
  const goToTabRef = useRef(null);
  const partialRef = useRef(false);
  const goToTab = useCallback((key, opts = {}) => {
    if (!PASSES_ON && key === 'pricing') key = 'map'; // no pricing page while the app is free
    const needAll = partialRef.current && (key === 'trip' || key === 'day');
    if (!opts.replace && !opts.ready && (!screenReady(key) || needAll)) {
      const all = needAll ? Promise.race([loadFullCatalogue().catch(() => {}), new Promise((r) => { setTimeout(r, 1500); })]) : null;
      Promise.all([whenScreen(key), all])
        // One frame for the catalogue's snapshot to reach `data`.
        .then(() => new Promise((r) => { requestAnimationFrame(() => r()); }))
        .then(() => goToTabRef.current(key, { ...opts, ready: true }));
      return;
    }
    const from = activeTabRef.current;
    const pushed = Boolean(!opts.replace && from && (key !== from || overlayOpenRef.current));
    // K1: the trip layer of Reizen. A My trips door (opts.from 'trips') opens
    // it; a move between the trip page and its days keeps it; anything else
    // leaves it. The list's scroll is kept for the way back.
    const layer = layerStep({ key, from, via: opts.from, current: tripsLayerRef.current, listOpen: savedOpenRef.current, pushed });
    if (opts.from === 'trips' && savedOpenRef.current) keepListScroll();
    const layerChanged = JSON.stringify(layer) !== JSON.stringify(tripsLayerRef.current);
    tripsLayerRef.current = layer;
    const commit = () => {
      setSavedTripsOpen(false);
      setAccountOpen(false);
      setTogetherOpen(false);
      setTripsLayer(layer);
      setActiveTab(key);
    };
    if (pushed) {
      // The Explore category rides along (T498), so the address names the
      // layer on screen, not a default.
      try { window.history.pushState({ cartaTab: key, ...layerState(layer) }, '', tabHref(key, undefined, opts.cat ? { cat: opts.cat, q: opts.q } : {})); } catch { /* sandboxed */ }
    }
    else if (opts.cat && key === from) {
      // One layer to another inside Explore: the same step, a new name.
      try {
        window.history.replaceState(window.history.state, '',
          `${tabHref(key, undefined, { cat: opts.cat, q: opts.q })}${window.location.hash}`);
      } catch { /* sandboxed */ }
    }
    else if (layerChanged) {
      // No new step, but the trip layer came or went: the entry says so.
      try {
        const st = { ...(window.history.state || {}) };
        delete st.cartaFrom; delete st.cartaDepth; delete st.cartaList;
        window.history.replaceState({ ...st, ...layerState(layer) }, '', window.location.href);
      } catch { /* sandboxed */ }
    }
    activeTabRef.current = key;
    if (opts.replace || !from || key === from) commit();
    else crossTab(commit, key === 'trip' || key === 'day' ? pageDrawn : null);
  }, [setSavedTripsOpen, setAccountOpen]);
  goToTabRef.current = goToTab;
  // The entry gate is NOT a front door any more.
  //
  // It used to be the first thing every visitor saw: a full-screen sign-in
  // takeover in front of an app whose whole proposition is browsing real
  // places. That asked strangers to commit before they had seen anything,
  // and it is also what a crawler sees, so the catalogue read as login-walled
  // content. A first visit now lands straight on Destinations; signing in is
  // one press on the header's account button, and the surfaces that genuinely
  // need an account (saving, sharing, exporting) already ask for one at the
  // moment they are used, through PaywallProvider / AuthModal.
  //
  // The gate survives for the one case it was actually good at: a deliberate
  // sign-out, where the likely intent is to switch accounts rather than to
  // start browsing anonymously.
  const showGate = authConfigured && !authLoading && !user && !recoveryMode && gateRequested;

  // Day plans shadow to the account whenever someone is signed in (and fall
  // back to local-only for guests). Keyed on the id, not the user object,
  // so token refreshes with a fresh object don't re-run the merge.
  const dayPlanUserId = authConfigured && user ? user.id : null;
  useEffect(() => { bindDayPlanCloud(dayPlanUserId); }, [dayPlanUserId]);

  // A deliberate sign-out brings the gate up, because the likely next move is
  // signing into a different account rather than browsing anonymously. It is
  // the only thing that raises it; "continue without an account" lowers it and
  // the app carries on where it was.
  const prevUserRef = useRef(null);
  useEffect(() => {
    if (prevUserRef.current && !user) {
      localStorage.removeItem(GUEST_KEY);
      setGuestMode(false);
      setGateRequested(true);
    }
    prevUserRef.current = user;
  }, [user]);

  // Which top-level section is showing: Destinations (the catalogue +
  // published trips), Map (the browse/search experience), Trip planner, or
  // Day planner. A RETURN visit opens on Destinations, so the thing a
  // returning traveller sees is real places. A FIRST visit with no link opens
  // on the home page (`firstVisit`, T194), which is the landing page and
  // carries a live receipt. (The localStorage mirror's remembered tab is
  // deliberately ignored.)
  // A query string, though, means the view was shared or reloaded, so it
  // decides which tab opens. The encoder omits `tab` for the map (it is the
  // URL's implicit default), so a link carrying filters but no tab is a map
  // link. `tab=home` is the landing page (T209), which is also the home page
  // (owner decision 2026-10-07); a first visit with no link opens on it (T194).
  // T496: the places are Explore, Plan, My trips and Account; Explore opens
  // on Places (owner T489-h), so a return visit with no link lands there.
  const urlTab = bootRoute && VIEW_KEYS.includes(bootRoute.view) ? (!PASSES_ON && bootRoute.view === 'pricing' ? 'map' : bootRoute.view) : null;
  const [activeTab, setActiveTab] = useState(urlTab || (firstVisit ? 'home' : 'map'));
  if (activeTabRef.current === null) activeTabRef.current = activeTab;

  // An address that names My trips or Account opens that page over the
  // default view, once, at boot (`?tab=account&view=friends` lands on the
  // spoke it names).
  useEffect(() => {
    if (bootRoute?.overlay === 'account') {
      setAccountView(bootRoute.accountView || 'home');
      setAccountOpen(true);
    } else if (bootRoute?.overlay === 'trips') {
      setSavedTripsOpen(true);
    } else if (bootRoute?.overlay === 'together') {
      setTogetherView({ view: bootRoute.togetherView || 'home', id: bootRoute.togetherId || '' });
      setTogetherOpen(true);
    }
    // Once, at boot: bootRoute never changes.
  }, [bootRoute, setAccountOpen, setSavedTripsOpen]);

  // T809 (owner 2026-10-29): the Plan door from another place always opens
  // the Plan home, which lists every trip on this device; pressed inside
  // Plan it keeps the view on screen. (It used to return to the last Plan
  // view or the plan in progress, T496.)
  // The trip open in the planner, from the device's list of trips: the two
  // planner tabs remount when it changes, since they read their draft once.
  const activeTripId = useSyncExternalStore(tripsStore.subscribe, tripsStore.getActiveId);
  /** Load an account plan (or the device's kept trip) into the list: its own
   *  entry when it has one, else a new trip, never over another trip. */
  // K1 (trip overview): `from` 'trips' opens the trip as a layer of Reizen
  // (every My trips door, Plan's own saved trip and Vrienden's trips).
  const openPlanInListRef = useRef(null);
  const openPlanInList = useCallback((planId, from, fetched = false) => {
    // K1 round 3 (V7): a trip this device holds no entry for opens empty and
    // loads after; its plan is fetched first (capped), so the page draws
    // with its trip and not a loading block.
    const wantId = planId && typeof planId === 'object' ? planId.id : planId;
    if (!fetched && typeof wantId === 'string' && wantId && !tripsStore.list().some((x) => x.meta?.planId === wantId)) {
      prefetchTripPlan(wantId).then(() => openPlanInListRef.current(planId, from, true));
      return;
    }
    if (planId && typeof planId === 'object' && planId.device) {
      const key = loadDeviceTrip()?.key;
      tripsStore.openOrStart((m) => Boolean(key) && m.deviceKey === key);
    } else if (planId && typeof planId === 'object' && planId.id) {
      // K1 (G15 phase 2): a door to one tab of the trip, Costs from Today.
      // K1 round 3 (V12): and Edit ({ id, edit }); it used to match no entry,
      // so every Edit started a new empty trip and showed the new-trip
      // question for a moment before the trip loaded into it.
      tripsStore.openOrStart((m) => m.planId === planId.id);
    } else if (planId) {
      tripsStore.openOrStart((m) => m.planId === planId);
    }
    setPendingTripPlanId(planId);
    goToTab('trip', from ? { from } : {});
  }, [goToTab]);
  openPlanInListRef.current = openPlanInList;

  // The one door for a place or a view, whatever pressed it: the header, the
  // dock, the page face, the logo, Account's "How Viantra works" and the
  // home page.
  // A view key (map, places, trip, day) passes straight to goToTab.
  const goTo = (key) => {
    // K1 round 3 (V12): Reizen, Vrienden and Plan wait for their chunk first
    // (capped), so the old screen stays until the new one can draw.
    const screenKey = key === 'plan' ? 'planstart' : key;
    if (!screenReady(screenKey)) { whenScreen(screenKey).then(() => goToRef.current(key)); return; }
    // K1 (trip overview): a place chosen here leaves the trip layer; Reizen
    // itself shows the list, where it stood.
    // K1 Reizen round 2 (B4): a place chosen from a trip page (or its day)
    // keeps where the trip stood, so Reizen comes back to it; Reizen pressed
    // on the trip page itself is a plain re-tap and opens the list.
    const inLayerNow = Boolean(tripsLayerRef.current) && !overlayOpenRef.current && LAYER_VIEWS.includes(activeTabRef.current);
    if (key !== 'trips') {
      if (inLayerNow) lastTripRef.current = { view: activeTabRef.current, id: tripsStore.getActiveId() };
      dropListScroll();
      tripsLayerRef.current = null;
      setTripsLayer(null);
    }
    if (key === 'trips') {
      const back = lastTripRef.current;
      lastTripRef.current = null;
      if (!inLayerNow && back && back.id === tripsStore.getActiveId()) { goToTab(back.view, { from: 'trips' }); return; }
      openSaved();
      return;
    }
    if (key === 'together') { openTogether('home'); return; }
    if (key === 'account') {
      // Pressing Account on Account goes back to its first page.
      if (accountOpen) { setAccountView('home'); setAccountEntry((n) => n + 1); return; }
      openAccountAt('home');
      return;
    }
    if (key === 'explore') { goToTab('map'); return; }
    // T895 (owner, plan days board 2026-10-30): Plan always opens the Plan
    // overview, from inside a trip or a day too, so it is never a dead end.
    if (key === 'plan') {
      // K1 (reel tabs v2): with a question run paused by its cross, the +
      // ("Continue") picks it up: in the trip, or on the Plan question.
      const run = pausedRun(tripsStore.getActiveId());
      if (run?.where === 'trip') { goToTab('trip'); return; }
      if (run) askResume();
      goToTab('planstart');
      return;
    }
    goToTab(key);
  };
  const goToRef = useRef(goTo);
  goToRef.current = goTo;
  // The site footer's links (T594) go through this same door: a place or view
  // key, an Explore category (opts.cat) or the FAQ in Account.
  useEffect(() => {
    setFooterNavigate((key, opts) => {
      if (key === 'faq') { openAccountAt('faq'); return; }
      if (key === 'places') { goToTab('places', { cat: opts?.cat }); return; }
      goTo(key);
    });
  });

  const [selectedId, setSelectedId] = useState(init.selectedId ?? null);

  // Pick any depart date and any return date. Trip length (nights) is derived
  // and synced into choices.trip_days for components that read it.
  const [departDate, setDepartDate] = useState(init.departDate ?? null);
  const [returnDate, setReturnDate] = useState(init.returnDate ?? null);
  // T578: how fixed the dates are. null: these dates; 'month': any days in
  // the month of departDate; 'any': whenever is cheapest. The dates stay set
  // either way, so every screen that needs a pair still has one.
  const [dateFlex, setDateFlex] = useState(init.dateFlex ?? null);
  // T663 (B7): the Explore month filter (xm) is the app's "when" while it is
  // on, so the destination page and every price follow the month the cards
  // show. ExploreTab owns the control and reports it here.
  const [exploreMonth, setExploreMonth] = useState(() => xmFromSearch(window.location.search));

  const [choices, setChoices] = useState({
    group_size: init.group_size ?? 2,   // two, stated wherever it applies (T100); data defaults no longer decide it
    // T579: of those seats, how many are children (2 to 11); babies (under 2)
    // sit on a lap and are counted apart (lib/travelWay.js partyOf).
    children: init.children ?? 0,
    babies: init.babies ?? 0,
    trip_days: 7,
    baggage_key: init.baggage_key ?? 'priority_10kg',
    // 'any' | 'plane' | 'train' | 'bus' | 'car' (T582: the settings line's
    // way button; any way prices the cheapest that reaches a place).
    transport_mode: init.transport_mode ?? 'any',
    // How expensive to sleep: 'dorm'|'private'|'home'|'hotel3'|'hotel4'|'hotel5'.
    // Home (entire place) is the classic anchor; the rest price from measured
    // city tiers where they exist and honestly fall back where they don't.
    stay_tier: init.stay_tier ?? 'home',
    origin: init.origin ?? null,   // departure airport IATA; defaulted from data on load
    // Where a DRIVE starts: { name, lat, lon }, named by the traveller. Car
    // mode prices nothing until this is set, so a road trip is never quietly
    // costed from the departure airport (see needsDriveHome).
    drive_home: init.drive_home ?? null,
    // T860: the home airports the traveller would fly from (IATA codes the
    // sweep covers), and how they were chosen: a reach in hours (1, 2, 3)
    // or 'pick'. Empty until the reach question is answered; the flight
    // then leaves from `origin` alone, as before.
    origins: Array.isArray(init.origins) ? init.origins : [],
    airport_hours: init.airport_hours ?? null,
    lifestyle: { ...DEFAULT_LIFESTYLE, ...(init.lifestyle || {}) },
    // G12 (D10): the Settings model's fields (lib/settings/model.js); null
    // means "not set" and readSettings migrates today's state.
    date_mode: init.date_mode ?? null,
    when_month: init.when_month ?? null,
    trip_nights: init.trip_nights ?? null,
    price_span: init.price_span ?? null,
    origin_kind: init.origin_kind ?? null,
    origin_country: init.origin_country ?? null,
    here_town: init.here_town ?? null,
    // T694: every price per person ('pp') or for the whole group ('total').
    price_view: init.price_view === 'total' ? 'total' : 'pp',
    // T695: the items switched off in the opened price (lib/price PRICE_ITEMS).
    price_excluded: Array.isArray(init.price_excluded) ? init.price_excluded : [],
    // T764: the taste profile (lib/taste.js); null answers are "No preference".
    taste: normalizeTaste(init.taste),
    // The traveller's named travel styles (lib/travelStyles.js): kept in
    // choices so the account sync carries them, read from this device first.
    travel_styles: loadStoredStyles(),
  });
  const travelStyles = useTravelStyles(choices, setChoices);
  // The studio's opener, read through a ref so the doors below stay stable
  // callbacks while the styles change (setOpen follows the store).
  const openStudioRef = useRef(travelStyles.setOpen);
  openStudioRef.current = travelStyles.setOpen;

  // Shortlist (favorites) + list controls, also persisted in the URL.
  //
  // A Set of `kind:id` KEYS, not bare ids: anything the app opens a page for
  // can be shortlisted, not only a priced destination. readFavList migrates
  // the old bare-id form (see lib/favorites.js), so a stored state or a link
  // written before this change still restores its places.
  const [favorites, setFavorites] = useState(() => readFavList(init.favorites || []));

  // Planner tabs mount on first visit and then stay alive (hidden) so a quick
  // look at another tab never wipes an in-progress plan.
  const [visitedTabs, setVisitedTabs] = useState(() => new Set(['map', urlTab || (firstVisit ? 'home' : 'map')]));
  useEffect(() => {
    trackFunnel(stepOfTab(activeTab));
    setVisitedTabs((prev) => (prev.has(activeTab) ? prev : new Set([...prev, activeTab])));
  }, [activeTab]);
  // A day plan chosen from the Saved-trips overview: handed to DayPlannerTab,
  // which opens it and then clears this again.
  const [pendingDayPlanId, setPendingDayPlanId] = useState(null);
  // Same idea for a multi-stop trip plan chosen from the Saved-trips overview,
  // handed to TripPlannerTab.
  const [pendingTripPlanId, setPendingTripPlanId] = useState(null);
  // A shared link always wins over a signed-in user's synced settings, so
  // opening someone's link never gets silently overridden by your own saved
  // preferences. Old: any query counted, so a reload of the device's own
  // address skipped the account pull (J-2). E9 new: only a query this device's
  // mirror does not already hold is someone else's (lib/urlState.js isForeignLink).
  const [cameFromUrl] = useState(() => typeof window !== 'undefined'
    && (isOn('E9') ? isForeignLink(window.location.search, readMirror()) : !!window.location.search));

  // A whole TRIP shared as a link (see lib/shareLink.js): the hash payload is
  // captured synchronously before useUrlSync's first URL write would drop it,
  // decoded async, then offered in a confirm dialog rather than silently
  // replacing whatever plan is already in the recipient's planner.
  // A SAVED trip shared by token (#shared=<uuid>, see auth/tripShares.js).
  // Unlike #trip=, the payload is not in the link: the token is fetched
  // through get_shared_trip, which is what lets the owner withdraw it and what
  // keeps the ledger and the booking references out of the reader's hands.
  // Read once at startup for the same reason the trip hash is, and stripped
  // from the address bar right away so a reload does not reopen it.
  const [shareToken, setShareToken] = useState(() => readShareTokenFromUrl());
  useEffect(() => {
    if (shareToken) stripShareTokenFromUrl();
    // Stripping the hash never re-reads it: the token is state read once at
    // startup, and its only later change (dismiss, to null) strips nothing.
  }, [shareToken]);

  const [sharedTripRaw] = useState(() => readTripShareFromUrl());
  const [sharedTrip, setSharedTrip] = useState(null);
  const [pendingSharedTrip, setPendingSharedTrip] = useState(null);
  // The offer is a dialog (T401): focus moves in, Tab stays inside, Escape
  // closes it, and every way out leaves in --dur-2.
  const shareOfferRef = useRef(null);
  const shareExit = useDialogExit(() => setSharedTrip(null));
  useFocusTrap(shareOfferRef, shareExit.close, { enabled: !!sharedTrip });

  // The hand-offs INTO the planners from a destination or feature page, and
  // their shareable forms (`?tab=trip&cc=BE`, `?tab=day&dest=BRU`,
  // `?tab=day&feat=trail:AT:63478`, see lib/urlState.js). Each is consumed by
  // the planner it names and cleared again, the same pattern as
  // pendingSharedTrip: the tab reads it once, does its thing, and calls back.
  //   daySeed:  { destId } | { feature: { kind, cc, id, name?, lat?, lon? } }
  // G12 L14: `?tab=trip&cc=BE` is no longer a seed the wizard reads; it goes
  // through openPlan like a country page's Plan a trip here (see below).
  const linkTripCc = useRef(init.tripSeedCc || '');
  const [pendingDaySeed, setPendingDaySeed] = useState(() => (
    init.daySeedDest ? { destId: init.daySeedDest }
      : init.daySeedFeat ? { feature: init.daySeedFeat } : null
  ));
  useEffect(() => {
    if (!sharedTripRaw) return undefined;
    let live = true;
    decodeTripShare(sharedTripRaw).then((d) => { if (live && d) setSharedTrip(d); });
    return () => { live = false; };
  }, [sharedTripRaw]);

  // A single TRAIL shared as a link (#trail=63478&tc=AL, see lib/trailExport.js):
  // read once at startup and handed to the Destinations tab, which loads that
  // country's published trips and opens the trail's own page. The hash carries
  // nothing else, so the recipient's saved dates, origin and lifestyle survive
  // opening someone else's trail.
  const [pendingTrail, setPendingTrail] = useState(() => readTrailFromUrl());
  useEffect(() => {
    if (pendingTrail) goToTab('places', { replace: true });
  }, [pendingTrail, goToTab]);

  // A day plan shared as a link (#day=..., T433): read once at startup and
  // handed to the Day planner, which opens it as a plan of the recipient's own.
  const [sharedDayRaw, setSharedDayRaw] = useState(() => readDayShareFromUrl());
  useEffect(() => {
    if (sharedDayRaw) goToTab('day', { replace: true });
  }, [sharedDayRaw, goToTab]);

  // A single DESTINATION shared as a link (#dest=gem:valbona, see
  // lib/dossier.js): read once at startup, then the full-screen destination
  // page opens over whichever tab loads. Same contract as the trail hash: it
  // carries nothing else, so the recipient's own state survives.
  const [pendingDest] = useState(() => readDestFromUrl());
  useEffect(() => {
    if (pendingDest) setSelectedId(pendingDest);
    // Once, at boot: pendingDest has no setter, so it never changes, and the
    // hash was already stripped by the reader.
  }, [pendingDest]);

  // A single BEACH shared as a link (#beach=gr-navagio-Q1234&bc=GR, see
  // lib/beaches.js), read the same way and for the same reasons: the hash
  // carries nothing else, so opening someone else's beach leaves the
  // recipient's own dates, origin and lifestyle exactly where they were.
  const [pendingBeach, setPendingBeach] = useState(() => readBeachFromUrl());
  useEffect(() => {
    if (pendingBeach) goToTab('places', { replace: true });
  }, [pendingBeach, goToTab]);

  // And a single LAKE (#lake=si-lake-bled-Q207302&lc=SI, see lib/lakes.js).
  // Same hash, same reasons.
  const [pendingLake, setPendingLake] = useState(() => readLakeFromUrl());
  useEffect(() => {
    if (pendingLake) goToTab('places', { replace: true });
  }, [pendingLake, goToTab]);

  // And a single MOUNTAIN (#mtn=ch-matterhorn-Q1090&mc=CH, lib/mountains.js).
  const [pendingMountain, setPendingMountain] = useState(() => readMountainFromUrl());
  useEffect(() => {
    if (pendingMountain) goToTab('places', { replace: true });
  }, [pendingMountain, goToTab]);

  // And a single CYCLE ROUTE or TOUR (#cycle=63478&cc=GB, #tour=slug, see
  // lib/cycling.js). The reader has existed since the layer shipped and was
  // never called, so a shared cycle link opened the app on whatever tab the
  // recipient was last on and dropped the route. It is also the door a region
  // page needs: cycling is the largest layer on those pages.
  const [pendingCycle, setPendingCycle] = useState(() => readCycleFromUrl());
  useEffect(() => {
    if (pendingCycle) goToTab('places', { replace: true });
  }, [pendingCycle, goToTab]);

  // A shared REGION link (#region=COAST:ES-LUZ-CADIZ, see lib/regions.js).
  // Not a tab: the region page is a hoisted overlay like DestinationPage,
  // so it opens over whatever tab the recipient was on.
  const [pendingRegion, setPendingRegion] = useState(() => readRegionFromUrl());

  // A shared TRIP link (#itin=at-salzburg-vienna-chain-5d, see lib/trips.js),
  // read once at startup and handed to the Destinations tab, exactly like a
  // shared trail, beach, lake or mountain. The hash carries nothing else, so
  // opening someone else's itinerary leaves the recipient's own dates, origin
  // and lifestyle where they were.
  const [pendingTrip, setPendingTrip] = useState(() => readTripFromUrl());
  // One country, handed to the Destinations tab from the planner's brief.
  const [pendingCountry, setPendingCountry] = useState(null);
  // One category, handed to the Destinations tab from the home page's trip
  // kinds (T462) or a journey link.
  const [pendingCategory, setPendingCategory] = useState(() => bootRoute?.cat || null);
  // One search, handed to Explore from the home page (T462): { facets } is a
  // guided question, { open: true } opens the search panel itself.
  const [pendingExploreSeed, setPendingExploreSeed] = useState(null);
  const clearExploreSeed = useCallback(() => setPendingExploreSeed(null), []);
  const openExploreSearch = useCallback((seed) => {
    setPendingExploreSeed({ ...seed });
    goToTab('map');
  }, [goToTab]);
  useEffect(() => {
    if (pendingTrip) goToTab('places', { replace: true });
  }, [pendingTrip, goToTab]);

  // G12 B2 (S15): "Add to <trip>" from a place page, for the trip page's Add stop.
  const [pendingAddStop, setPendingAddStop] = useState(null);
  const clearPendingAddStop = useCallback(() => setPendingAddStop(null), []);
  // What openPlan reads at the tap (the catalogue, Explore's settings), set below once known.
  const planCtxRef = useRef({});
  const {
    openPlan, planChoice, resolvePlanChoice,
    openExploreSection, pendingStyle, setPendingStyle, planOpen, planInner, setPlanInner,
    openTripStyles, onJourneyClosed, pendingJourney, clearPendingJourney, bootJourney,
    openTripInPlanner, openTripForCountry, openDayForDest, openDayForFeature,
    openTripFromDay, openFeature, openJourneyPage, countryPage, setCountryPage, openCountryPage,
    leaveCountryPage, regionPushedRef, regionHandoffRef, openRegionPage,
  } = useAppOpeners({
    goToTab, setCountryFilter, setPendingBeach, setPendingCategory, setPendingCountry,
    setPendingCycle, setPendingDaySeed, setPendingLake, setPendingMountain, setPendingRegion,
    setPendingSharedTrip, setPendingTrail, setPendingTrip, setPendingTripPlanId,
    setPendingAddStop, planCtxRef,
  });
  // Leaving the region page for another surface: its entry stays.
  const leaveRegionPage = useCallback(() => {
    setPendingRegion((cur) => {
      if (cur) regionHandoffRef.current = true;
      return null;
    });
  }, [regionHandoffRef]);
  const prevRegionRef = useRef(pendingRegion?.id ?? null);
  useEffect(() => {
    const was = prevRegionRef.current;
    const now = pendingRegion?.id ?? null;
    prevRegionRef.current = now;
    const handoff = regionHandoffRef.current;
    regionHandoffRef.current = false;
    if (!was || now) return;
    try {
      if (!handoff && window.history.state?.cartaRegion === was) window.history.back();
    } catch { /* sandboxed */ }
  }, [pendingRegion, regionHandoffRef]);

  // Where a page opened FROM the country or region page returns to (owner
  // note on T489-a: back paths land where you came from). The trail, beach
  // or week opens in the Explore view under these hoisted pages, so the
  // page it came from steps aside and comes back when that page closes.
  const [returnTo, setReturnTo] = useState(null);   // { kind, id, label }
  const openFeatureFrom = useCallback((from, layer, ref) => {
    setReturnTo(from);
    if (countryPage) leaveCountryPage();
    leaveRegionPage();
    openFeature(layer, ref);
  }, [openFeature, leaveCountryPage, leaveRegionPage, countryPage]);
  const onReturn = useCallback(() => {
    const r = returnTo;
    setReturnTo(null);
    if (!r) return;
    if (r.kind === 'country') openCountryPage(r.id);
    else if (r.kind === 'region') openRegionPage(r.id);
  }, [returnTo, openCountryPage, openRegionPage]);
  const destReturn = useMemo(
    () => (returnTo ? { label: returnTo.label, onReturn } : null),
    [returnTo, onReturn],
  );


  // Stable identity: this lands on every Explore card, so a fresh function
  // per render would defeat the card's React.memo.
  //
  // The kind defaults to 'dest' because the priced catalogue is where the
  // star started and where most of the call sites still are; a trail or a
  // beach page passes its own. One function, so there is one place that
  // knows how a wish is written down.
  // `cc` is required for the layers published one file per country (a trail,
  // a beach, a lake, a mountain, a cycle route); without it favKey refuses to
  // write a key it could never resolve again, and the star would do nothing.
  // T925: a save records the day price Viantra shows at that moment, so My
  // trips can say how it moved since (lib/savedLists.js); an unsave keeps
  // the record a minute for an Undo.
  const favoritesRef = useRef(favorites);
  favoritesRef.current = favorites;
  const dayPricesRef = useRef(null);
  const bedMethodRef = useRef(null);
  // The save records the basis its price stood on (month, stay style, lifestyle).
  const choicesRef = useRef(choices);
  choicesRef.current = choices;
  const toggleFav = useCallback((id, kind = 'dest', cc = '') => {
    const key = favKey(kind, id, cc);
    if (key) {
      if (favoritesRef.current?.has(key)) noteUnsaved(key);
      else noteSaved(key, kind === 'dest' ? dayPricesRef.current?.get?.(id)?.dayEur ?? null : null, Date.now(), basisOf(choicesRef.current), bedMethodRef.current);
    }
    setFavorites((prev) => toggleFavKey(prev, kind, id, cc));
  }, []);

  // The shortlist as the rest of the app asks about it: a membership test
  // that takes the pair, and the destination-only view the Explore surfaces
  // (cards, list rows, the compare panel) still filter by.
  const isFavorite = useCallback((id, kind = 'dest', cc = '') => isFav(favorites, kind, id, cc), [favorites]);
  const favDests = useMemo(() => new Set(favDestIds(favorites)), [favorites]);

  // Sync trip_days into choices whenever the dates change. trip_days is
  // derived from the dates, so a write from elsewhere (useAppData's data
  // default, for one) that disagrees with them is put back as well.
  const tripDays = choices.trip_days;
  useEffect(() => {
    const days = tripDaysBetween(departDate, returnDate);
    if (days > 0 && days !== tripDays) {
      setChoices((prev) => ({ ...prev, trip_days: days }));
    }
  }, [departDate, returnDate, tripDays]);

  // Free-text location search (city / country). Ephemeral, not persisted in the
  // URL, and applied to the filtered set so the list AND map narrow together.
  const [locationQuery, setLocationQuery] = useState('');
  // Debounced for the actual filter/map pipeline so every keystroke doesn't
  // force the grid to reconcile hundreds of cards; the input stays instant since
  // it reads `locationQuery`, not this.
  const [debouncedLocationQuery, setDebouncedLocationQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedLocationQuery(locationQuery), 180);
    return () => clearTimeout(t);
  }, [locationQuery]);


  const closeOverlayRef = useRef(closeOverlay);
  closeOverlayRef.current = closeOverlay;
  // Escape closes the top-most dismissable surface (the shared-trip offer,
  // then Account / My trips, then the destination detail). Gives keyboard
  // users a way out that the click-outside backdrop alone never provided, and
  // it is the exit those two slide-overs rely on now that their cross is
  // desktop-only.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (sharedTrip) { setSharedTrip(null); return; }
      if (guidesOpen) { setGuidesOpen(false); return; }
      if (accountOpen || savedTripsOpen) { closeOverlayRef.current(); return; }
      if (selectedId) { setSelectedId(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sharedTrip, guidesOpen, accountOpen, savedTripsOpen, selectedId, setAccountOpen, setSavedTripsOpen]);

  // Back and Forward (T381, the navigation rule). goToTab writes one history
  // entry per section change; stepping through them restores that section and
  // closes whatever page stood over the tab, the same clearing goToTab does,
  // so the bar never marks one section while another shows.
  useEffect(() => {
    const onPop = () => {
      const route = routeFromSearch(window.location.search, { hasPlan: hasPlanOpen() });
      // Back closes the Style Studio with the page it stood over.
      openStudioRef.current(false);
      // A step that names a place (#dest=, T444) reopens it; any other step
      // closes the page.
      setSelectedId(destFromHash());
      // The country page follows its own step the same way (#country=, T498).
      setCountryPage(countryFromHash(window.location.hash));
      // And the region page (#region=, T504): its own step shows it; a step
      // of a page standing over it (a place, an item page) leaves it as it
      // is; any other step closes a region this session opened.
      const st = window.history.state || {};
      const rid = regionFromHash(window.location.hash);
      const ownStep = rid && st.cartaRegion === rid && !st.cartaPlaces && !st.cartaDest;
      setPendingRegion((cur) => {
        if (ownStep) return cur?.id === rid ? cur : { id: rid };
        if (rid && st.cartaRegion === rid) return cur;
        if (!regionPushedRef.current) return cur;
        regionPushedRef.current = false;
        return null;
      });
      // My trips and Account have their own steps (T496): stepping onto one
      // opens it over the view that was showing.
      setAccountOpen(route.overlay === 'account');
      // T933: each Account section is a step of its own.
      if (route.overlay === 'account') setAccountView(route.accountView || 'home');
      setSavedTripsOpen(route.overlay === 'trips');
      setTogetherOpen(route.overlay === 'together');
      if (route.overlay === 'together') setTogetherView({ view: route.togetherView || 'home', id: route.togetherId || '' });
      // K1 (trip overview): a step onto the trip page or a day of the trip
      // layer opens it as part of Reizen again; any other step leaves it.
      const lay = !route.overlay && LAYER_VIEWS.includes(route.view) ? layerOf(st) : null;
      tripsLayerRef.current = lay;
      setTripsLayer(lay);
      if (route.overlay) return;
      if (route.cat) setPendingCategory(route.cat);
      activeTabRef.current = route.view;
      setActiveTab(route.view);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [setSavedTripsOpen, setAccountOpen, setCountryPage, regionPushedRef]);

  // Opening a place is one step in the history (T444, the Explore check):
  // Back, and a phone's swipe back, close the page onto the list it came
  // from instead of leaving Viantra, and the address names the place (#dest=,
  // the deep link readDestFromUrl reads at boot), so it can be shared or
  // reopened. Stable, so every Explore card's memo survives parent renders.
  const openDetail = useCallback((id) => {
    if (id) trackFunnel('place_opened');
    try {
      if (id && window.history.state?.cartaDest !== id) {
        window.history.pushState({ ...(window.history.state || {}), cartaDest: id }, '',
          `${window.location.pathname}${window.location.search}#dest=${encodeURIComponent(id)}`);
      }
    } catch { /* sandboxed: the page still opens */ }
    setSelectedId(id);
  }, []);
  // Closed by its own controls (the back arrow, Escape, the backdrop), the
  // page steps back over the entry its opening pushed, so the history holds
  // no dead step. A hand-off to another tab has pushed its own entry first,
  // and Back itself has already moved, so neither steps back twice.
  const prevSelectedRef = useRef(selectedId);
  useEffect(() => {
    const was = prevSelectedRef.current;
    prevSelectedRef.current = selectedId;
    if (was && !selectedId && window.history.state?.cartaDest === was) {
      try { window.history.back(); } catch { /* sandboxed */ }
    } else if (was && !selectedId && destFromHash() === was) {
      // Opened from an address (T507): there is no step to go back over, so
      // the address stops naming the place and a reload does not reopen it.
      try { window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`); } catch { /* sandboxed */ }
    }
  }, [selectedId]);

  // Fetch app_data.json, apply its defaults into `choices`, and derive the
  // fare-date bounds used to default/clamp the depart & return pickers.
  const {
    data, error, dateBounds, needRecords, defaultDates,
  } = useAppData(init, setChoices, departDate, setDepartDate, returnDate, setReturnDate, choices.origin,
    choices.origins?.length ? choices.origins : null, choices.drive_home);
  // T860: which home airports the sweep has prices for (IATA -> priced days).
  const [sweptOrigins, setSweptOrigins] = useState(null);
  useEffect(() => {
    let alive = true;
    loadSweptOrigins().then((o) => { if (alive) setSweptOrigins(o); });
    return () => { alive = false; };
  }, []);

  // 'viewport' catalogue mode (T059, lib/catalogue.js): only the Explore
  // tab can work from the countries it has on screen, because its map lists
  // what the viewport holds. Every other tab ranks or searches the whole of
  // Europe, and a shared link can name a place anywhere, so either one asks
  // for the full catalogue. A place opened by id needs only its own country.
  // The deep-link states are read once at load, so this is decided once.
  const deepLinked = !!(pendingFriend || pendingCoplan || pendingGuide || shareToken || sharedTripRaw || sharedDayRaw
    || pendingTrail || pendingDest || pendingBeach || pendingLake || pendingMountain
    || pendingCycle || pendingRegion || pendingTrip || bootJourney || countryPage);
  useEffect(() => {
    if (CATALOGUE_MODE !== 'viewport') return;
    if (activeTab !== 'map' || deepLinked) loadFullCatalogue().catch(() => {});
  }, [activeTab, deepLinked]);

  // The partial catalogue of the default mode (T271, lib/appData.js): every
  // place has its rank-tier record, enough for the Destinations and Explore
  // screens to rank, filter, price and draw their cards, and the shards fill
  // in after the first paint. A session that arrived through a link waits
  // for the full catalogue, as it always did, because the page it opens can
  // read any place in full; so does a planner tab, which reads every place.
  // An opened place fetches its own shard first.
  const partial = !!data?.partial;
  const [linkedAtLoad] = useState(deepLinked);
  useEffect(() => {
    if (CATALOGUE_MODE !== 'all' || !partial) return;
    // The landing page (T209) prices from the rank tier too, so it is a
    // default screen in this sense and does not hold the shards up.
    if (linkedAtLoad || !['places', 'map', 'home', 'planstart', 'pricing'].includes(activeTab)) loadFullCatalogue().catch(() => {});
  }, [partial, activeTab, linkedAtLoad]);
  partialRef.current = partial;
  useEffect(() => {
    if (selectedId && (CATALOGUE_MODE === 'viewport' || partial)) needRecords([selectedId]).catch(() => {});
  }, [selectedId, partial, needRecords]);

  // Change the departure airport, reprices the whole app from the new origin,
  // and moves the drive-comparison's home to that airport so plane and car both
  // depart from the same place (no stale "fly from X but drive from Brussels").
  // Declared after `data` is available so the callback can read meta.origins.
  const setOrigin = useCallback((code) => setChoices((prev) => ({
    ...prev,
    origin: code,
    home: originHome(data, code) ?? prev.home,
  })), [data]);
  // T577: where the traveller starts, any town in Europe or their own
  // location: it becomes the start of every road and rail way, and the
  // nearest priced airport becomes the flight's origin.
  const setFrom = useCallback((placePt) => setChoices((prev) => {
    if (!placePt || !Number.isFinite(placePt.lat) || !Number.isFinite(placePt.lon)) {
      return { ...prev, drive_home: null };
    }
    const code = nearestOrigin(data, placePt) || prev.origin;
    // T860: a new town ticks its own airports at the reach already chosen
    // (a hand-picked list belonged to the old town: the default reach).
    const hours = prev.airport_hours === 'pick' ? DEFAULT_REACH : prev.airport_hours;
    const origins = hours
      ? originsWithin(airportsNear(data?.meta, placePt, { covered: sweptOrigins }), hours)
      : prev.origins;
    // Owner default 12 (logic wave 0a): the home point is kept, and synced to
    // the account, at 0.01 degree (about 1 km), never the exact spot.
    const pt = roundHomePoint(placePt.lat, placePt.lon);
    return {
      ...prev,
      origin: code,
      home: { lat: pt.lat, lon: pt.lon },
      drive_home: { name: placePt.name || '', lat: pt.lat, lon: pt.lon, iso2: placePt.iso2 || null, country: placePt.country || '' },
      origins: origins || [],
      airport_hours: hours || null,
    };
  }), [data, sweptOrigins]);
  // T860: the airports in reach, as the reach question and the settings
  // line's From set them: a reach in hours or 'pick', and the ticked codes.
  const setAirports = useCallback((codes, hours) => setChoices((prev) => ({
    ...prev,
    origins: Array.isArray(codes) ? [...new Set(codes)] : [],
    airport_hours: hours ?? prev.airport_hours ?? null,
  })), []);

  // Stable callback props for the two planner tabs. Both are memoized and both
  // stay mounted behind display:none, so a fresh arrow here re-rendered two
  // 3,000-line components (and up to four live MapLibre contexts) on every
  // lifestyle slider tick and every search keystroke. Every "where you sleep
  // and eat" door opens the Style Studio at that step of the active style
  // (Style Studio, G12).
  const openStyleSpend = useCallback(() => openStudioRef.current({ view: 'edit', step: 'spend' }), []);
  // What a page opened over the shell names in its back control (carta-design
  // "Navigation": the back control names the list it returns to; T474): the
  // surface it closes back to.
  const backToLabel = savedTripsOpen ? t('nav.saved')
    : accountOpen ? t('nav.account')
      : ({ explore: t('nav.explore'), plan: t('nav.plan'), home: t('nav.home') }[placeOf(activeTab)]
        || t('detail.backToList'));
  // One door to the sign-in dialog (G12, owner point 9). A build without the
  // Supabase variables used to swallow the press silently (the dialog only
  // renders when auth is configured), which is how "Sign in on Together does
  // nothing" reproduces; now it says so. The mode is always set, so a dialog
  // last left on "Create account" never reopens there. An onClick hands an
  // event in, which is not a mode.
  const [authOffNote, setAuthOffNote] = useState(false);
  const requestAuth = useCallback((mode) => {
    if (!authConfigured) { setAuthOffNote(true); return; }
    setAuthModalMode(typeof mode === 'string' ? mode : 'signin');
    setAuthModalOpen(true);
  }, [authConfigured, setAuthModalMode, setAuthModalOpen]);
  useEffect(() => {
    if (!authOffNote) return undefined;
    const id = setTimeout(() => setAuthOffNote(false), 10000);
    return () => clearTimeout(id);
  }, [authOffNote]);
  // The day planner's two hand-offs, stable for the same reason (T192): as
  // inline arrows they gave DayPlannerTab new props on every App render.
  const planTripFromDay = useCallback(() => goToTab('trip'), [goToTab]);
  const clearPendingTripPlan = useCallback(() => setPendingTripPlanId(null), []);
  const clearPendingSharedTrip = useCallback(() => setPendingSharedTrip(null), []);
  const clearPendingDayPlan = useCallback(() => setPendingDayPlanId(null), []);
  const clearPendingDaySeed = useCallback(() => setPendingDaySeed(null), []);
  // T659: Plan's "Add a past trip" opens My trips on the past-trip form.
  const [pastAtOpen, setPastAtOpen] = useState(false);
  const planDay = useCallback((target) => {
    setPendingDayPlanId(target); // { planId|null, stopIndex, dayIndex }
    goToTab('day');
  }, [goToTab]);

  // K1 (trip overview, decision 2026-12-10): the trip layer of Reizen. It is
  // on while the trip page or a day shows with no page over it.
  const inTripsLayer = Boolean(tripsLayer) && !savedTripsOpen && !accountOpen && !togetherOpen
    && LAYER_VIEWS.includes(activeTab);
  // K1 round 3 (V12): while Reizen, Vrienden or a trip shows, the screens
  // their doors open load on idle, so a tap draws the next screen at once.
  useEffect(() => {
    if (!savedTripsOpen && !togetherOpen && !inTripsLayer) return undefined;
    const idle = window.requestIdleCallback || ((f) => window.setTimeout(f, 400));
    const stop = window.cancelIdleCallback || window.clearTimeout;
    const id = idle(() => {
      warmScreens('trip', 'day', 'together', 'trips');
      // Every trip and day door needs the full catalogue (T271), so it comes in now.
      if (partial) loadFullCatalogue({ background: true }).catch(() => {});
    });
    return () => stop(id);
  }, [savedTripsOpen, togetherOpen, inTripsLayer, partial]);
  const openSavedRef = useRef(openSaved);
  openSavedRef.current = openSaved;
  // Back on the trip page, and All trips: the My trips list. Steps back over
  // the layer when the list is under it (where it stood is kept), else opens it.
  const leaveTripsLayer = useCallback(() => {
    const n = stepsToList(tripsLayerRef.current);
    if (n) { try { window.history.go(-n); return; } catch { /* sandboxed */ } }
    openSavedRef.current();
  }, []);
  // A day's Back: one step to the trip page when it came from there, else the list.
  const dayLayerBack = useCallback(() => {
    if (dayBackIsStep(tripsLayerRef.current)) { try { window.history.back(); return; } catch { /* sandboxed */ } }
    leaveTripsLayer();
  }, [leaveTripsLayer]);
  const goPlanHome = useCallback(() => goToTab('planstart'), [goToTab]);
  // One colour to the very top (owner 2026-12-10, as My trips): while the
  // layer shows, the status bar and the ground under it are the page's sand.
  useEffect(() => {
    if (!inTripsLayer) return undefined;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"][data-app]');
    const sand = getComputedStyle(root).getPropertyValue('--plan-sand').trim();
    if (!sand) return undefined;
    meta?.setAttribute('content', sand);
    root.classList.add('is-trip-layer');
    return () => {
      root.classList.remove('is-trip-layer');
      if (meta) meta.setAttribute('content', meta.dataset.app);
    };
  }, [inTripsLayer]);

  // choices.drive_home is set by setFrom above (the From picker in the
  // settings line, T577); the URL key `dh` restores it. T370-c closed
  // 2026-11-12.

  // Where you sleep, set from the trip page's Lifestyle slider (T173). The
  // same field the travel style's bed writes, so the two never disagree.
  const setStayTier = useCallback((tier) => {
    setChoices((prev) => ({ ...prev, stay_tier: tier }));
  }, []);

  // How much width the scrollbar takes out of a tab panel. The panels
  // (.explore-tab, .places-tab) scroll and the top bar does not, so wherever
  // the scrollbar is a real gutter rather than a macOS-style overlay, the bar
  // was that much wider than the cards inside those panels and the Passes
  // chip overhung the toolbar's right edge.
  //
  // Measured off the panel that is actually on screen rather than a synthetic
  // probe: a detached test div reports the platform default, which is not
  // always what the panel gets, and the hidden panels behind a tab hop
  // measure zero. The panels reserve the gutter unconditionally
  // (scrollbar-gutter: stable), so the number does not move when a list grows
  // past one screen.
  //
  // Nothing measurable means nothing to write, rather than zero: the planner
  // tabs have no scrolling panel at all, and neither does the first render,
  // before the data lands. Writing 0 in those two cases made the bar's right
  // edge jump the gutter's width on every hop to a planner and back, and left
  // the Passes chip overhanging on the very first paint until the first tab
  // switch corrected it. `data` is in the deps for the second half of that:
  // the panels only exist once it has arrived.
  const dataReady = !!data;
  useEffect(() => {
    const apply = () => {
      let gutter = null;
      for (const el of document.querySelectorAll('.explore-tab, .places-tab')) {
        if (el.offsetWidth > 0) { gutter = el.offsetWidth - el.clientWidth; break; }
      }
      if (gutter === null) return;
      // Written only when it changes: a custom property set on the root
      // restyles the whole page (G12, D10 lane 1 round 4).
      if (document.documentElement.style.getPropertyValue('--sbw') !== `${gutter}px`) {
        document.documentElement.style.setProperty('--sbw', `${gutter}px`);
      }
    };
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [activeTab, dataReady]);

  // Keep --filter-h in sync with the filter bar's real height. The bar uses
  // min-height + wraps its controls; everything below it is positioned at
  // top: var(--filter-h), so measuring the bar keeps the map/panels flush no
  // matter how many rows the filters wrap into. A callback ref (rather than an
  // effect keyed on some other state) so it attaches the instant the node
  // mounts, the loading/gate/data branches above can each be the one that
  // first renders the real filter bar, and only the ref attaching is a
  // reliable signal for that.
  const filterBarRoRef = useRef(null);
  const filterBarRef = useCallback((el) => {
    if (filterBarRoRef.current) {
      filterBarRoRef.current.disconnect();
      filterBarRoRef.current = null;
    }
    if (!el || typeof ResizeObserver === 'undefined') return;
    const apply = () => {
      // Only a real change is written (see --sbw above).
      const h = `${el.offsetHeight}px`;
      if (document.documentElement.style.getPropertyValue('--filter-h') !== h) {
        document.documentElement.style.setProperty('--filter-h', h);
      }
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    filterBarRoRef.current = ro;
  }, []);

  // A reference-stable view of `choices` for pricing: it only changes identity
  // when a field composeTrip actually reads changes. trip_days is display-only
  // (derived from the dates and synced back into choices), so excluding it stops
  // that write from triggering a SECOND full reprice of ~24,800 destinations on
  // every date change, on top of the one the date change itself already causes.
  const pricingChoices = useMemo(
    () => choices,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- value key: the fields composeTrip reads, so a trip_days write does not reprice the catalogue
    [choices.group_size, choices.baggage_key,
      choices.transport_mode, choices.stay_tier, choices.origin, choices.home, choices.lifestyle,
      choices.children, choices.babies,
      choices.origin_pref, choices.car_model, choices.accommodation_model, choices.drive_home],
  );

  // The current origin's travel-time table (public/reach/{IATA}.json), or null
  // when that origin has none. Null keeps the reach filter inert AND tells the
  // filter bar to show its quiet "no data yet" state instead of dead chips.
  // Its only reader is Explore's filter rail (reachAvailable/reachHours live
  // there), so it stays unfetched on every other tab; a shared link with an
  // `rh` value still fetches straight away, wherever it lands.
  const wantReach = activeTab === 'map' || reachHours != null;
  const reachMinutes = useReach(wantReach ? choices.origin : null);

  // Price every destination for the current dates/choices, for the
  // Destinations tab's price chips. The Explore tab reads no fares, so they
  // are priced only while that tab shows (G12, D10: a start town pick on
  // Explore spent about 11 s at 4x CPU here). The pr range left the URL in
  // T697, so no restored range needs them either.
  const {
    pricedAll, availableCountries, priceRange, setPriceRange, priceBounds,
  } = useDestinationSearch({
    data, departDate, returnDate, choices: pricingChoices,
    locationQuery: debouncedLocationQuery, countryFilter, countryNot, priceMode, tripKinds,
    ratingRange, gemOnly, unescoOnly, topBeachOnly, bigOnly, topPick,
    reachHours, reachMinutes,
    initialPriceRange: init.priceRange,
    enabled: activeTab === 'places',
  });

  // Keep the URL + localStorage in sync so the view is shareable and survives a
  // reload (debounced; runs only once data has loaded). See useUrlSync.
  // The bottom nav steps aside while a text field has focus on a phone (T401).
  useKeyboardOpen();
  useUrlSync(!!data, {
    departDate, returnDate, choices, priceMode, countryFilter, countryNot, dateFlex,
    tripKinds, priceRange, priceBounds, selectedId, favorites, sortKey, showFavOnly,
    ratingRange, gemOnly, unescoOnly, topBeachOnly, bigOnly, topPick, reachHours,
    // The address names the place on screen: a page over the view wins.
    activeTab: accountOpen ? 'account' : savedTripsOpen ? 'trips' : togetherOpen ? 'together' : activeTab,
  });

  // Sync a signed-in user's filter/lifestyle preferences with their account,
  // and expose the "save"/"load a saved trip" actions.
  const { handleLoadTrip } = useAccountSync({
    user, cameFromUrl,
    // A departure airport restored from the URL/local mirror must survive the
    // account-settings pull, so a changed "flying from" stays put app-wide.
    hasLocalOrigin: !!init.origin,
    choices, setChoices,
    priceMode, setPriceMode,
    countryFilter, setCountryFilter,
    tripKinds, setTripKinds,
    ratingRange, setRatingRange,
    gemOnly, setGemOnly,
    unescoOnly, setUnescoOnly,
    topBeachOnly, setTopBeachOnly,
    sortKey, setSortKey,
    favorites, setFavorites,
    selectedId, setSelectedId,
    departDate, setDepartDate,
    returnDate, setReturnDate,
    setAccountOpen, setAuthModalOpen,
  });

  // A lite record (T271) is not enough for the destination page: it opens
  // once the place's own shard is in, which the effect above asked for.
  const selectedRec = data && selectedId ? data.destinations[selectedId] : null;
  const selectedDest = selectedRec && !selectedRec._lite ? selectedRec : null;

  // T755: a gateway airport (#dest=CIA, a card of flight search) opens its
  // city (FCO, Rome); the address is rewritten in place, no history step.
  useEffect(() => {
    if (!data?.destinations || !selectedId) return;
    const to = gatewayCity(selectedId, data.destinations);
    if (to === selectedId) return;
    try {
      if (window.location.hash.startsWith('#dest=')) {
        window.history.replaceState({ ...(window.history.state || {}), cartaDest: to }, '',
          `${window.location.pathname}${window.location.search}#dest=${encodeURIComponent(to)}`);
      }
    } catch { /* sandboxed: the page still opens */ }
    setSelectedId(to);
  }, [data, selectedId]);

  // The Explore page's two price-level indices, computed once per dataset and
  // shared by the grid and the open destination panel.
  // Recomputed whenever the travel style changes a stay tier, a party
  // size or a single frequency. That is 3,038 destinations repriced in about
  // 7 ms, which is why there is no loading state anywhere near it: the grid
  // simply renders the new numbers on the next frame.
  // T534: the bed prices night by night for the traveller's own dates (a
  // week across July and August pays both months); repriced when a
  // country's stays arrive. T663: every price on every screen comes from one
  // price request (lib/price/), so Viantra's suggested week reads as any time,
  // a month as that month, and the Explore month filter wins (B5, B7, V7).
  const staysVersion = useStaysVersion();
  useEffect(() => {
    if (!data) return;
    setLiveBase(data.meta?.stays?.url, data.meta?.stays?.built);
    loadStaysFor(data.destinations);
  }, [data]);
  const ownDates = !!(departDate && returnDate && defaultDates
    && (departDate !== defaultDates.start || returnDate !== defaultDates.end));
  const requestNow = useMemo(
    () => priceRequest({ choices, departDate, returnDate, dateFlex, ownDates, xm: exploreMonth }),
    [choices, departDate, returnDate, dateFlex, ownDates, exploreMonth],
  );
  // G12, D10 (audit-perf.md cause 3): one start-town pick re-priced the
  // catalogue four times, because each write to `choices` made a new request
  // even where the request's contents stayed the same. It keeps its identity
  // while its value is the same, so only a change that moves a price prices.
  const requestKey = JSON.stringify(requestNow);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- value key: the request's contents, not its identity
  const request = useMemo(() => requestNow, [requestKey]);
  // G12, D10 (explore-top-2): the catalogue's first pricing runs in the
  // render, so the first paint has figures. Every later one (a setting, the
  // stays arriving) is priced in short slices off the render
  // (priceDaysSliced) and swapped in whole, in a transition: until then the
  // screens keep the last complete answer with the request it was priced
  // for, never half old and half new figures. A newer request aborts an
  // older one.
  // Round 3: a new catalogue object (a start town re-routes every place, the
  // full catalogue replaces the lite one about 20 s into a load) is priced
  // the same way, in slices, while the screens keep the last whole answer.
  const [repriced, setRepriced] = useState(null);
  const hasData = !!data;
  const firstPriced = useMemo(() => {
    if (!hasData) return null;
    // One mark per catalogue re-price: scripts/perf_explore.mjs counts them.
    globalThis.performance?.mark?.('carta:reprice');
    return { data, request, staysVersion, indices: priceDays(data.destinations, request) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the app's first pricing only; every later one is priced in slices below
  }, [hasData]);
  const priced = repriced ?? firstPriced;
  // Marks for scripts/perf_explore.mjs: each catalogue Explore draws, and
  // the full one (the lite catalogue's shards all in), so a run can tell the
  // late swap's cost from the load's.
  const drawnData = priced?.data || null;
  useEffect(() => {
    if (!drawnData) return;
    globalThis.performance?.mark?.('carta:explore-data');
    if (!drawnData.partial) globalThis.performance?.mark?.('carta:catalogue-full');
  }, [drawnData]);
  useEffect(() => {
    if (!data || !priced || (priced.data === data && priced.request === request && priced.staysVersion === staysVersion)) return undefined;
    const ctl = new AbortController();
    globalThis.performance?.mark?.('carta:reprice');
    // Round 3: the way there for every place is worked out ahead in slices
    // too (Explore's useExploreRows then finds it cached), with the inputs
    // the settings context gives Explore (useAppSettingsValue).
    const ways = {
      destinations: data.destinations, files: flightFiles(data), request,
      mode: choices.transport_mode || 'any',
      home: homePoint({ drive_home: choices.drive_home || null, origin: choices.origin }, data),
      party: partyOf({ group_size: choices.group_size, children: choices.children || 0, babies: choices.babies || 0 }),
      signal: ctl.signal,
    };
    priceDaysSliced(data.destinations, request, { signal: ctl.signal })
      .then((indices) => (indices && !ctl.signal.aborted ? warmWays(ways).then(() => indices) : null))
      .then((indices) => {
        if (!indices || ctl.signal.aborted) return;
        startTransition(() => setRepriced({ data, request, staysVersion, indices }));
      });
    return () => ctl.abort();
    // `choices` is read for the ways only; a change that moves a way moves the request or the data too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, request, staysVersion, priced]);
  const exploreIndices = priced?.indices ?? null;
  // The request the figures on screen were priced for (it trails `request`
  // while a re-price runs), for the screens that show both.
  const pricedRequest = priced?.request ?? request;
  dayPricesRef.current = exploreIndices;
  // The way the figures on screen priced their beds: they trail the stays files while a re-price runs.
  const bedMethod = stayMethod(priced?.staysVersion ?? 0);
  bedMethodRef.current = bedMethod;
  // T944: a saved place whose day price fell clearly since it was saved is
  // reported to the notify function, only for an account with price drops
  // on, at most once a day from this device (lib/priceDrop.js). Quiet.
  useEffect(() => {
    if (!user?.id || !exploreIndices || !data?.destinations || !favorites?.size || !mayAsk()) return undefined;
    let live = true;
    const timer = setTimeout(async () => {
      const res = await loadEmailPrefs(user.id);
      if (!live || res.state !== 'ok' || !res.prefs.price_drops) return;
      reportPriceDrops({
        favorites,
        meta: loadSavedLists().meta,
        priceOf: (id) => exploreIndices.get?.(id)?.dayEur ?? null,
        nameOf: (id) => data.destinations[id]?.city || '',
        method: bedMethod,
      });
    }, 4000);
    return () => { live = false; clearTimeout(timer); };
  }, [user?.id, exploreIndices, data, favorites, bedMethod]);
  // The catalogue as rows, for the country and region pages (T498), computed
  // only while one of them shows.
  const placeRows = usePlaceRows(data, exploreIndices, !!(countryPage || pendingRegion));

  // What a first-run receipt reads and writes (T099, lib/firstRunContext.js):
  // given once here, so the destination page and the trip page price the
  // same trip from the same inputs without a prop chain through each tab.
  const firstRun = useMemo(() => ({
    data, choices, setChoices, setOrigin, indices: exploreIndices, bedMethod, priceRequest: pricedRequest,
    departDate, returnDate, setDepartDate, setReturnDate, defaultDates, dateBounds,
  }), [data, choices, setOrigin, exploreIndices, bedMethod, pricedRequest, departDate, returnDate, defaultDates, dateBounds]);

  // The settings line's values (T381, components/SettingsLine.jsx): every
  // global input a price depends on, given once so any surface can show or
  // read them. The dates count as the traveller's own only when they differ
  // from the pair Viantra picked, which is also when there is a travel month.
  const setParty = useCallback((n) => {
    setChoices((prev) => ({ ...prev, group_size: Math.max(1, Math.round(n)) }));
  }, []);
  // T579: the party as adults, children and babies. The seats (adults plus
  // children) stay group_size, which every price already reads.
  const setPartyParts = useCallback(({ adults, children, babies, teens }) => {
    setChoices((prev) => {
      const kids = Math.max(0, Math.round(children ?? prev.children ?? 0));
      const grown = Math.max(1, Math.round(adults ?? ((prev.group_size || 2) - (prev.children || 0))));
      // W3-L1 (E2): teens are counted inside the adults, so they never exceed them less one.
      const teen = isOn('E2') && teens != null ? { teens: Math.min(Math.max(0, Math.round(teens)), grown - 1) } : {};
      return { ...prev, group_size: grown + kids, children: kids, babies: Math.max(0, Math.round(babies ?? prev.babies ?? 0)), ...teen };
    });
  }, []);
  const setTransportMode = useCallback((mode) => {
    setChoices((prev) => ({ ...prev, transport_mode: mode }));
  }, []);
  const setPriceView = useCallback((view) => {
    setChoices((prev) => ({ ...prev, price_view: view === 'total' ? 'total' : 'pp' }));
  }, []);
  const setPriceExcluded = useCallback((list) => {
    setChoices((prev) => ({ ...prev, price_excluded: Array.isArray(list) ? list : [] }));
  }, []);
  // T649: the one reader of the traveller's "when" (lib/when.js); travelMonth
  // is its start month, `when` the whole answer (exact, month or any). T663:
  // the Explore month filter takes part, as it does in the price request.
  const when = useMemo(
    () => resolveWhen({ dateFlex, departDate, returnDate, ownDates, xm: exploreMonth }),
    [dateFlex, departDate, returnDate, ownDates, exploreMonth],
  );
  const travelMonth = whenMonth(when);
  const { settings } = useAppSettingsValue({
    availableCountries, choices, countryFilter, countryNot, data, dateBounds, dateFlex,
    defaultDates, departDate, exploreMonth, openStyleSpend, ownDates, request, returnDate,
    setAirports, setCountryFilter, setCountryNot, setDateFlex, setDepartDate, setExploreMonth,
    setFrom, setOrigin, setParty, setPartyParts, setPriceExcluded, setPriceView, setReturnDate,
    setTransportMode, sweptOrigins, travelMonth, when, setChoices,
  });
  planCtxRef.current = { destinations: data?.destinations, exploreModel: settings.model };
  // G12 L14: a `?tab=trip&cc=XX` link opens Plan on that country through the
  // one door, once the catalogue can name it (openPlan reads it at the tap).
  useEffect(() => {
    const cc = linkTripCc.current;
    if (!cc || !data?.destinations) return;
    linkTripCc.current = '';
    openTripForCountry(cc);
  }, [data?.destinations, openTripForCountry]);
  // The travel styles ride on the same context, so the style disc, the
  // planner's Who screen and the trip settings read one store.
  const settingsValue = useMemo(() => ({ ...settings, travelStyles, openStyleSpend }), [settings, travelStyles, openStyleSpend]);
  const planFromReceipt = useCallback((p) => openTripForCountry(p?.iso2, p?.id), [openTripForCountry]);
  // G12, D10 (lane 1, explore-top-2 profile): every Explore card reads the
  // settings and first-run contexts, so a setting change redrew all of them
  // at once, in the tap's own task (2 s at 4x CPU), and again when the new
  // prices landed. Explore gets its own copies: while a re-price runs they
  // keep what its figures were priced with (the values it last drew), so
  // prices and the settings they answer stay together; then the new values
  // arrive in the same transition as the new prices. A change that moves no
  // price reaches Explore deferred. The band and the Settings sheet read the
  // live values.
  const exploreHandlers = useLatestHandlers({
    openGuides, openCountryPage, openExploreSection, openTripStyles, openTripInPlanner,
    showExplore: () => goToTab('map'),
  });
  const repricing = !!priced && (priced.data !== data || priced.request !== request || priced.staysVersion !== staysVersion);
  const exploreSettings = useHeldWhile(repricing, settingsValue);
  const exploreFirstRun = useHeldWhile(repricing, firstRun);

  // Which parts of the settings line each tab shows. Explore and Destinations
  // price from every input. The Trip planner keeps its own origin, dates and
  // party, so the line there carries only what it reads from the shell. The
  // landing page demonstrates its own inputs, and nothing in the Day planner
  // reads these, so neither shows a line. Hidden under My trips and Account,
  // which are pages of their own.
  // T961: on a phone, Explore and its five layers search from the dock (one
  // pill and Ask Viantra) in place of the line's four buttons. A search moves
  // to the kind's view with the Where text; Places with none opens every
  // place, as its overview's empty Search did.
  const dockSearch = useCallback(({ kind, q }) => {
    if (kind === 'places') {
      openExploreSection('places');
      setLocationQuery(q);
      return;
    }
    openExploreSection(kind, undefined, q);
  }, [openExploreSection]);
  const settingsParts = savedTripsOpen || accountOpen || togetherOpen ? null
    : activeTab === 'map' || activeTab === 'places' ? undefined
      // The Trip planner carries its Lifestyle on its own price card and its
      // Who step (T432), so the shell's line would only repeat it.
      : null;

  // The Plan door's state: an unsaved trip plan with stops is on this device
  // (the dot on the dock's + and on the header's "Plan a trip"). Re-read
  // when the traveller moves between sections, which is when the planner has
  // just written its draft.
  // The place on screen, which the header and the bottom nav mark.
  // K1 (trip overview): the trip layer is Reizen, never Plan.
  const place = accountOpen ? 'account' : savedTripsOpen ? 'trips' : togetherOpen ? 'together'
    : inTripsLayer ? 'trips' : placeOf(activeTab);
  // K1 (reel tabs v2): a question run paused by its cross counts too.
  const [pausedTick, setPausedTick] = useState(0);
  useEffect(() => onPausedChange(() => setPausedTick((n) => n + 1)), []);
  const planInProgress = useMemo(() => {
    const d = loadTripDraft();
    return !!(d && !d.planId && d.stops?.length) || !!pausedRun(tripsStore.getActiveId());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a localStorage read, refreshed on a section change and when a page over the tab closes
  }, [activeTab, savedTripsOpen, accountOpen, pausedTick]);

  // The header carries the places from 1024 px; below it the dock and the
  // page face do, and no header is drawn at all (K1, reel tabs v2).
  const hasHeader = useHasHeader();
  const appHeader = !hasHeader ? null : (
    <AppHeader
      user={user}
      place={place}
      onNavigate={goTo}
      planInProgress={planInProgress}
      onSignIn={requestAuth}
    />
  );

  // What the page face reads (components/PageFace.jsx): the same four
  // things the header's account door gets. A new object each render, like
  // the header's props: goTo is this render's own closure.
  const shellFace = { user, place, onNavigate: goTo, onSignIn: requestAuth };

  if (recoveryMode) {
    return <ResetPasswordScreen />;
  }

  // A shared trip opens BEFORE the entry gate and before the session resolves,
  // and that ordering is the feature: a share whose first screen asks the
  // reader to sign up does not get opened. The token is the only credential
  // this screen needs, so it never waits on auth.
  if (shareToken) {
    return (
      <SharedTripView
        token={shareToken}
        destinations={partial ? undefined : data?.destinations}
        onDismiss={() => setShareToken(null)}
      />
    );
  }

  // Resolve whether there's an existing session before deciding whether to
  // show the entry gate, otherwise a returning signed-in user would flash
  // the gate for a moment on every load. Both waits keep the opening screen
  // up (G5, LoadingScreen.jsx), so the hand-over is one lift, not a cut.
  if (authConfigured && authLoading) {
    return <LoadingScreen />;
  }

  if (showGate) {
    return (
      <>
        <AuthGate
          onSignIn={() => { setAuthModalMode('signin'); setAuthModalOpen(true); }}
          onSignUp={() => { setAuthModalMode('signup'); setAuthModalOpen(true); }}
          onGuest={() => {
            localStorage.setItem(GUEST_KEY, '1');
            setGuestMode(true);
            setGateRequested(false);
          }}
        />
        {authModalOpen && (
          <AuthModal initialMode={authModalMode} onClose={() => setAuthModalOpen(false)} />
        )}
      </>
    );
  }

  if (error) {
    return (
      <div className="loading-screen">
        <Logo size={56} />
        <div className="name">Viantra</div>
        <div className="sub">{t('shell.loadErrorHelp')}</div>
        <Button variant="primary" style={{ marginTop: 18 }} onClick={() => window.location.reload()}>
          {t('shell.retry')}
        </Button>
      </div>
    );
  }

  if (!data || (partial && linkedAtLoad)) {
    return <LoadingScreen />;
  }

  return (
    /* Every paid surface in the app asks this provider for permission, and it
       owns the one pass modal. It sits inside TravelApp rather than beside
       AuthProvider because the sign-in handoff is TravelApp's own modal. */
    <PaywallProvider
      onSignIn={() => requestAuth('signin')}
      /* "See all prices" in the pass sheet and Account's Your plan (T503,
         T497-a): the pricing page is a place, so it is a tab change. */
      onOpenPricing={() => goToTab('pricing')}
    >
    <FirstRunContext.Provider value={firstRun}>
    <SettingsContext.Provider value={settingsValue}>
    <ShellFaceContext.Provider value={shellFace}>
    <div className="app" onClick={() => setSelectedId(null)}>
      {/* The one way past the chrome for a keyboard (T496, 1.3a): first in
          the tab order, out of sight until it has focus. */}
      <a
        className="skip-link btn btn-secondary"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          document.getElementById('main')?.focus();
        }}
      >
        {t('a11y.skipToContent')}
      </a>
      {/* Below 1024 px the bar is bare: no header in it, only Explore's
          band. The element stays, because it is what --filter-h measures
          and it carries the top inset. */}
      <header className={`top-bar${hasHeader ? '' : ' is-bare'}${place === 'plan' && planInner ? ' is-hidden' : ''}`} ref={filterBarRef} onClick={(e) => e.stopPropagation()}>
        {/* G12 (Explore top, decision.md APPROVED 2026-11-18): on Explore
            and its five layers the band under the header holds the search,
            Settings and the settings in one line, on every width, so it
            never scrolls away. */}
        {settingsParts === undefined ? (
          <ExploreBand head={appHeader} places={activeTab === 'map'} onSearch={dockSearch}
            onPickCategory={openExploreSection} onOpenPlace={openDetail} />
        ) : appHeader}
      </header>

      {/* A trip arrived via share link: offer it, never silently apply it. */}
      {sharedTrip && (
        <div className={`guide-overlay shell-scrim${shareExit.leaving ? ' is-leaving' : ''}`} onClick={shareExit.close}>
          {/* One of the dialog family (T391): the one scrim, 12 px, the one
              close, and dialog semantics with its title as its name. */}
          <div
            className={`guide-modal share-trip-modal shell-dialog${shareExit.leaving ? ' is-leaving' : ''}`}
            ref={shareOfferRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-trip-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="shell-close" onClick={shareExit.close} aria-label={t('a11y.close')}>
              <CloseIcon size={16} />
            </button>
            <h2 className="guide-title" id="share-trip-title">{t('share.tripTitle')}</h2>
            <p className="share-trip-name">
              <b>{sharedTrip.label || t('share.aTrip')}</b>
              {', '}
              {sharedTrip.stops.length} {t(sharedTrip.stops.length === 1 ? 'share.stopOne' : 'share.stopMany')}
            </p>
            <p className="fare-notice-text">{t('share.tripBody')}</p>
            {!!(loadTripDraft()?.stops?.length) && (
              <p className="fare-notice-text share-trip-warn">{t('share.replaceWarn')}</p>
            )}
            <div className="share-trip-actions">
              <button
                className="guide-next"
                onClick={() => {
                  setPendingSharedTrip(sharedTrip);
                  setSharedTrip(null);
                  goToTab('trip');
                }}
              >
                {t('share.open')}
              </button>
              <button className="share-trip-dismiss" onClick={shareExit.close}>
                {t('share.dismiss')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* The content landmark (T496, 1.3a): every view, so the skip link
          lands past the chrome. Pages laid over it (My trips, Account, a
          destination) are their own regions. */}
      <main id="main" className="app-main" tabIndex={-1}>
      {/* The Explore tab: the catalogue as a readable grid, no map and no
          fares. Keep-alive like the planners, so scroll position, the open
          panel and the loaded images survive a tab hop. */}
      {visitedTabs.has('map') && (
        <div className={activeTab === 'map' ? undefined : 'tab-keep-hidden'} inert={behindPanel}>
          <SectionBoundary name="explore">
          <div onClick={(e) => e.stopPropagation()}>
            <FirstRunContext.Provider value={exploreFirstRun}>
            <SettingsContext.Provider value={exploreSettings}>
            <ExploreTabKept
              /* The catalogue its figures were priced on: a new one reaches
                 Explore with its prices, in one transition. */
              data={priced?.data ?? data}
              isActive={activeTab === 'map'}
              /* A page standing over the tab (a destination, My trips,
                 Account) owns the one h1 (T411, rows T410-c and the quality
                 floor's two-h1 screens). */
              pageOver={!!selectedDest || savedTripsOpen || accountOpen || !!countryPage || !!pendingRegion}
              locationQuery={locationQuery}
              setLocationQuery={setLocationQuery}
              countryFilter={countryFilter}
              setCountryFilter={setCountryFilter}
              countryNot={countryNot}
              tripKinds={tripKinds}
              setTripKinds={setTripKinds}
              ratingRange={ratingRange}
              setRatingRange={setRatingRange}
              gemOnly={gemOnly}
              setGemOnly={setGemOnly}
              unescoOnly={unescoOnly}
              setUnescoOnly={setUnescoOnly}
              topBeachOnly={topBeachOnly}
              setTopBeachOnly={setTopBeachOnly}
              bigOnly={bigOnly}
              setBigOnly={setBigOnly}
              topPick={topPick}
              setTopPick={setTopPick}
              reachHours={reachHours}
              setReachHours={setReachHours}
              reachAvailable={!!reachMinutes}
              reachMinutes={reachMinutes}
              sortKey={sortKey}
              setSortKey={setSortKey}
              showFavOnly={showFavOnly}
              setShowFavOnly={setShowFavOnly}
              favorites={favDests}
              onToggleFav={toggleFav}
              selectedId={selectedId}
              onSelect={openDetail}
              indices={exploreIndices}
              onOpenStyleSpend={openStyleSpend}
              onOpenGuides={exploreHandlers.openGuides}
              onOpenCountry={exploreHandlers.openCountryPage}
              onPickCategory={exploreHandlers.openExploreSection}
              onOpenStyles={exploreHandlers.openTripStyles}
              seed={pendingExploreSeed}
              onSeedConsumed={clearExploreSeed}
              onPlanTrip={exploreHandlers.openTripInPlanner}
              onShowExplore={exploreHandlers.showExplore}
              isMock={!!data.meta?.is_mock}
            />
            </SettingsContext.Provider>
            </FirstRunContext.Provider>
          </div>

          </SectionBoundary>
        </div>
      )}

      {/* The Style Studio (G12): every style door (the corner disc, a price's
          bed and food, the planner, the account) opens this one sheet over
          whatever is on screen; nothing else edits a style. */}
      {travelStyles.open && (
        <Suspense fallback={null}>
          <StyleStudio onClose={() => travelStyles.setOpen(false)} />
        </Suspense>
      )}
      {/* G12: the style disc, the travel style's corner door on My
          trips (Explore has its style cards); a tap opens the studio. Plan's bar owns the bottom there, and a
          full page (a place, a country, a region, the account) has its own
          foot, so the corner stays empty on those. */}
      <StyleDock hidden={!(place === 'trips' && !inTripsLayer) || !!selectedDest || !!countryPage || !!pendingRegion} />
      {/* G12 (Explore top): Settings, mounted once so every door (the band's
          button and chips, the search's "You search as" rows) reaches it. */}
      <Suspense fallback={null}>
        <SettingsSheet />
      </Suspense>
      {/* D10, G12: the receipt a card's figure opens; one mount, so a
          card carries only its button (priceSheetStore). Plan this trip
          starts the trip planner on the place's country with it as a stop. */}
      <PriceSheet data={data} onPlan={planFromReceipt} />

      {/* The home page (T462, which replaced the T209 landing receipt): what
          Viantra does, a live demo of it, and a door to each part. Not kept
          alive like the tabs: it holds nothing worth keeping. */}
      {activeTab === 'home' && (
        <div inert={behindPanel} onClick={(e) => e.stopPropagation()}>
          <SectionBoundary name="home">
          {homeVariantNow() === 'g14' ? (
            <HomeG14
              data={data}
              choices={choices}
              pageOver={!!selectedDest || savedTripsOpen || accountOpen || !!countryPage || !!pendingRegion}
              onNavigate={goTo}
              onOpenDest={openDetail}
              onOpenJourney={openJourneyPage}
            />
          ) : (
          <HomePage
            data={data}
            indices={exploreIndices}
            pageOver={!!selectedDest || savedTripsOpen || accountOpen || !!countryPage || !!pendingRegion}
            onNavigate={goTo}
            onSearch={openExploreSearch}
            onCategory={openExploreSection}
            onOpenDest={openDetail}
            onOpenTrips={openSaved}
          />
          )}
          </SectionBoundary>
        </div>
      )}

      {/* The Destinations tab: the catalogue and the published trips as a
          browsable section of their own. Picking a place hands over to the
          map tab, where the detail panel already knows how to price it. */}
      {visitedTabs.has('places') && (
        <div className={`explore-dest-view${activeTab === 'places' ? '' : ' tab-keep-hidden'}`} inert={behindPanel} onClick={(e) => e.stopPropagation()}>
          <SectionBoundary name="places">
          <DestinationsTab
            data={data}
            pricedAll={pricedAll}
            availableCountries={availableCountries}
            onSelectDest={openDetail}
            stayTier={choices.stay_tier || 'home'}
            lifestyle={choices.lifestyle}
            onOpenStyleSpend={openStyleSpend}
            onChangeStayTier={setStayTier}
            origin={choices.origin}
            openTrail={pendingTrail}
            onOpenTrailConsumed={() => setPendingTrail(null)}
            openBeach={pendingBeach}
            onOpenBeachConsumed={() => setPendingBeach(null)}
            openLake={pendingLake}
            onOpenLakeConsumed={() => setPendingLake(null)}
            openMountain={pendingMountain}
            onOpenMountainConsumed={() => setPendingMountain(null)}
            openCycle={pendingCycle}
            onOpenCycleConsumed={() => setPendingCycle(null)}
            openTrip={pendingTrip}
            onOpenTripConsumed={() => setPendingTrip(null)}
            onOpenTripInPlanner={openTripInPlanner}
            onPlanSeed={openPlan}
            openCountry={pendingCountry}
            onOpenCountryConsumed={() => setPendingCountry(null)}
            openCategory={pendingCategory}
            onOpenCategoryConsumed={() => setPendingCategory(null)}
            openJourney={pendingJourney}
            onOpenJourneyConsumed={clearPendingJourney}
            onJourneyClosed={onJourneyClosed}
            isFavorite={isFavorite}
            onToggleFav={toggleFav}
            onAddToDay={openDayForFeature}
            isActive={activeTab === 'places'}
            onPickCategory={openExploreSection}
            onOpenCountryPage={openCountryPage}
            onOpenRegion={openRegionPage}
            openStyle={pendingStyle}
            onOpenStyleConsumed={() => setPendingStyle(null)}
            returnTo={destReturn}
            indices={exploreIndices}
          />
          </SectionBoundary>
        </div>
      )}

      {/* Planner tabs stay MOUNTED once visited and just hide: a quick hop to
          another tab and back keeps the open plan, picks and scroll intact.
          MapLibre (v4, ResizeObserver) resizes itself when shown again. */}
      {visitedTabs.has('trip') && (
        <div className={activeTab === 'trip' ? undefined : 'tab-keep-hidden'} inert={behindPanel}>
          <SectionBoundary name="trip">
          <Suspense fallback={<TabFallback warm />}>
            {/* The planners read every place in full, so a tab opened while
                the catalogue is still partial (T271) waits for the rest. */}
            {partial ? <TabFallback warm /> : <TripPlannerTab
              key={activeTripId}
              data={data}
              user={user}
              authConfigured={authConfigured}
              onRequestAuth={requestAuth}
              openPlanId={pendingTripPlanId}
              onOpenPlanConsumed={clearPendingTripPlan}
              openSharedTrip={pendingSharedTrip}
              onSharedTripConsumed={clearPendingSharedTrip}
              addStopSeed={pendingAddStop}
              onAddStopConsumed={clearPendingAddStop}
              origin={choices.origin}
              onChangeOrigin={setOrigin}
              lifestyle={choices.lifestyle}
              stayTier={choices.stay_tier || 'home'}
              favorites={favorites}
              onPlanDay={planDay}
              onOpenJourney={openJourneyPage}
              onOpenStyleSpend={openStyleSpend}
              onPlanHome={inTripsLayer ? leaveTripsLayer : goPlanHome}
              inTrips={inTripsLayer}
              active={activeTab === 'trip' && behindPanel === undefined}
            />}
          </Suspense>
          </SectionBoundary>
        </div>
      )}
      {visitedTabs.has('day') && (
        <div className={activeTab === 'day' ? undefined : 'tab-keep-hidden'} inert={behindPanel}>
          <SectionBoundary name="day">
          <Suspense fallback={<TabFallback warm />}>
            {partial ? <TabFallback warm /> : <DayPlannerTab
              key={activeTripId}
              data={data}
              user={user}
              authConfigured={authConfigured}
              openPlanId={pendingDayPlanId}
              onOpenPlanConsumed={clearPendingDayPlan}
              favorites={favorites}
              onRequestAuth={requestAuth}
              onPlanTrip={planTripFromDay}
              // K1 Plan round 2 (lane F, a03): "Reis toevoegen" adds the trip under way as it is (Plan's on-trip Tell).
              onAddTrip={() => { requestNowAdd(); goPlanHome(); }}
              onOpenDest={openDetail}
              onOpenFeature={openFeature}
              daySeed={pendingDaySeed}
              onDaySeedConsumed={clearPendingDaySeed}
              onOpenTrip={openTripFromDay}
              onPlanHome={inTripsLayer ? leaveTripsLayer : goPlanHome}
              onBack={inTripsLayer ? dayLayerBack : null}
              backLabel={inTripsLayer && !dayBackIsStep(tripsLayer) ? t('dayws.backToTripNamed', { name: t('nav.dockTrips') }) : ''}
              onOpenStyleSpend={openStyleSpend}
              costs={exploreIndices}
              priceRequest={pricedRequest}
              stayTier={choices.stay_tier || 'home'}
              lifestyle={choices.lifestyle}
              groupSize={choices.group_size || 1}
              sharedDayRaw={sharedDayRaw}
              onSharedDayConsumed={() => setSharedDayRaw(null)}
            />}
          </Suspense>
          </SectionBoundary>
        </div>
      )}

      {/* Plan with nothing in progress (T654, replacing the two tiles of
          T496): the opening, the trip-kind sheet and the setup questions.
          Not kept alive: its answers live in the planner draft. */}
      {activeTab === 'planstart' && (
        <div inert={behindPanel} onClick={(e) => e.stopPropagation()}>
          <SectionBoundary name="planstart">
          <Suspense fallback={<TabFallback />}>
            <PlanFlow
              pageOver={!!selectedDest || savedTripsOpen || accountOpen || !!countryPage || !!pendingRegion}
              onNavigate={goTo}
              onCreated={() => goTo('trip')}
              onAddPast={() => { setPastAtOpen(true); goTo('trips'); }}
              onOpenJourney={(id) => openFeature('journey', { id })}
              /* K1 (trip overview): a saved trip opened from Plan lands in Reizen. */
              onOpenPlan={(id) => openPlanInList(id, 'trips')}
              openAt={planOpen}
              onLandTrip={(shared) => { setPendingSharedTrip(shared); goTo('trip'); }}
              destinations={data?.destinations}
              onInnerChange={setPlanInner}
            />
          </Suspense>
          </SectionBoundary>
        </div>
      )}

      {/* The Trip Pass prices, a place with its own address (T496). */}
      {activeTab === 'pricing' && PASSES_ON && (
        <div inert={behindPanel} onClick={(e) => e.stopPropagation()}>
          <SectionBoundary name="pricing">
          <Suspense fallback={<TabFallback />}>
            {/* A cold /pricing visit has no page to go back to: Back opens Explore. */}
            <PricingPage onBack={() => (window.history.length > 1 ? window.history.back() : goTo('explore'))} />
          </Suspense>
          </SectionBoundary>
        </div>
      )}
      </main>

      {/* The full-screen region page, hoisted for the same reason the
          destination page is: a shared Costa de la Luz link opens over
          whatever tab the recipient happens to be on. */}
      {/* The country page (T498, roadmap 1.3b D): hoisted like the region
          and destination pages, so it opens over every view; the region and
          destination pages it opens stand over it, and closing them lands
          back on it. */}
      <AppOverlays
        accountEntry={accountEntry} accountOpen={accountOpen} accountView={accountView}
        adminOpen={adminOpen} authConfigured={authConfigured} authModalMode={authModalMode}
        authModalOpen={authModalOpen} backToLabel={backToLabel} choices={choices} setChoices={setChoices}
        closeOverlay={closeOverlay} countryPage={countryPage} data={data}
        defaultDates={defaultDates} departDate={departDate}
        exploreIndices={exploreIndices} favDests={favDests} favorites={favorites} goTo={goTo}
        goToTab={goToTab} guidesOpen={guidesOpen} handleLoadTrip={handleLoadTrip}
        isFavorite={isFavorite} leaveCountryPage={leaveCountryPage}
        leaveRegionPage={leaveRegionPage} onAccountView={onAccountView}
        openDayForDest={openDayForDest} openDetail={openDetail}
        openExploreSection={openExploreSection} openFeature={openFeature}
        openFeatureFrom={openFeatureFrom} openStyleSpend={openStyleSpend}
        openPlanInList={openPlanInList} openRegionPage={openRegionPage} openSaved={openSaved}
        openTogether={openTogether} openTripForCountry={openTripForCountry}
        openTripInPlanner={openTripInPlanner} openTripStyles={openTripStyles}
        openPlan={openPlan} planChoice={planChoice} resolvePlanChoice={resolvePlanChoice}
        pastAtOpen={pastAtOpen} pendingFriend={pendingFriend} pendingGuide={pendingGuide}
        pendingRegion={pendingRegion} place={place} placeRows={placeRows}
        planInProgress={planInProgress} savedTripsOpen={savedTripsOpen}
        selectedDest={selectedDest} selectedId={selectedId} setAdminOpen={setAdminOpen}
        requestAuth={requestAuth} setAuthModalOpen={setAuthModalOpen}
        setCountryPage={setCountryPage} setGuidesOpen={setGuidesOpen}
        setPastAtOpen={setPastAtOpen}
        setPendingDayPlanId={setPendingDayPlanId} setPendingGuide={setPendingGuide}
        setPendingRegion={setPendingRegion} setPendingTrip={setPendingTrip}
        setSavedTripsOpen={setSavedTripsOpen} setSelectedId={setSelectedId}
        setTogetherCode={setTogetherCode} togetherCode={togetherCode}
        togetherOpen={togetherOpen} togetherView={togetherView} toggleFav={toggleFav}
      />

      {/* One bottom slot for every transient message (T381, carta-design
          "Bottom slot"): above the bottom nav on a phone, bottom centre on
          desktop, newest on top, never over the nav or each other. Oldest
          first in the DOM; the slot stacks them in reverse. */}
      <BottomSlot>
        {/* The site notice from site_config, switched on from the admin
            panel. Renders nothing unless one is live. */}
        <AnnouncementBar />
        {/* A pass expires quietly by design, so the only warning is this one. */}
        <PassExpiryBanner />
        {coplanNote && (
          <div className="confirm-toast" role="status" onClick={(e) => e.stopPropagation()}>
            {coplanNote}
            <IconButton label={t('a11y.close')} className="confirm-toast-close" onClick={() => setCoplanNote('')}>
              <CloseIcon size={16} />
            </IconButton>
          </div>
        )}
        {authOffNote && (
          <div className="confirm-toast" role="status" onClick={(e) => e.stopPropagation()}>
            {t('auth.off')}
            <IconButton label={t('a11y.close')} className="confirm-toast-close" onClick={() => setAuthOffNote(false)}>
              <CloseIcon size={16} />
            </IconButton>
          </div>
        )}
        {emailConfirmed && (
          <div className="confirm-toast" role="status" onClick={(e) => e.stopPropagation()}>
            <span className="confirm-toast-check" aria-hidden="true">✓</span>
            {t('toast.emailConfirmed')}
            <button
              type="button"
              className="confirm-toast-close"
              onClick={dismissEmailConfirmed}
              aria-label={t('a11y.close')}
            >
              <CloseIcon size={16} />
            </button>
          </div>
        )}
      </BottomSlot>
    </div>
    </ShellFaceContext.Provider>
    </SettingsContext.Provider>
    </FirstRunContext.Provider>
    {/* ?legal=terms|privacy|imprint opens the matching text on load; the
        address Stripe Checkout and store forms point at. */}
    <LegalFromUrl />
    </PaywallProvider>
  );
}

import { createElement, lazy, useState } from 'react';

// A failed dynamic import is almost always a stale bundle: the client is still
// running an old index.html whose chunk hashes no longer exist on the server
// (common on mobile Safari / installed PWAs after a redeploy). Safari reports
// this as "Importing a module script failed." Rather than surface that as a
// crash, force one hard reload to fetch the fresh manifest, guarding against a
// reload loop so a genuinely-broken chunk still eventually shows the error.
const CHUNK_RELOAD_KEY = 'continent.chunkReloaded.v1';

function lazyWithReload(factory) {
  return lazy(async () => {
    try {
      const mod = await factory();
      try { window.sessionStorage.removeItem(CHUNK_RELOAD_KEY); } catch {}
      return mod;
    } catch (err) {
      let alreadyReloaded = false;
      try { alreadyReloaded = !!window.sessionStorage.getItem(CHUNK_RELOAD_KEY); } catch {}
      if (!alreadyReloaded) {
        try { window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1'); } catch {}
        window.location.reload();
        // Never resolve: keep the Suspense fallback up until the reload lands,
        // so React doesn't render the error state in the meantime.
        return new Promise(() => {});
      }
      throw err;
    }
  });
}

// K1 round 3 (V12, owner: never a flash of another screen first): a screen a
// door can load ahead (`load()`) and wait for (`whenScreen`). React 18's lazy
// suspends on its first render even when the chunk is already in, which
// showed the loading block for a frame; once `load()` has resolved, a new
// instance draws the module directly. Each instance keeps the kind it
// mounted with, so a screen kept alive never remounts when the chunk lands.
function screen(factory, pick, withReload = true) {
  let Comp = null;
  let pending = null;
  const load = () => {
    if (!pending) {
      pending = factory().then((m) => { Comp = pick(m); return m; });
      pending.catch(() => { pending = null; });
    }
    return pending;
  };
  const Lazy = (withReload ? lazyWithReload : lazy)(() => load().then((m) => ({ default: pick(m) })));
  function Screen(props) {
    const [Kind] = useState(() => Comp || Lazy);
    return createElement(Kind, props);
  }
  Screen.load = load;
  Screen.isReady = () => Boolean(Comp);
  return Screen;
}

// Code-split the two planner tabs (maplibre-gl rides along with them), so the
// first paint only ships the browse UI shell. The Explore tab itself no
// longer mounts a map at all.
export const TripPlannerTab = screen(() => import('../planner/TripPlannerTab.jsx'), (m) => m.TripPlannerTab);

export const DayPlannerTab = screen(() => import('../planner/DayPlannerTab.jsx'), (m) => m.DayPlannerTab);

// The Plan place with nothing open (T654): the opening, the trip-kind sheet
// and a new trip's setup questions. Lazy, with the planners' sheet.
export const PlanFlow = screen(() => import('../planner/flow/PlanFlow.jsx'), (m) => m.PlanFlow);

// The back office. Lazy because it ships to one account in the whole user
// base, and every traveller would otherwise pay for its bytes.
export const AdminPage = lazyWithReload(() => import('../admin/AdminPage.jsx').then((m) => ({ default: m.AdminPage })));

// The Trip Pass prices, a place with its own address (T496, owner T488-d).
// The page itself is T497's; App only gives it a route.
export const PricingPage = lazyWithReload(() => import('../pass/PricingPage.jsx'));

// The guides gallery streams in on demand: it is a whole browse surface
// plus the trip map, and most sessions never open it.
export const GuidesPanel = lazy(() => import('../community/GuidesPanel.jsx').then((m) => ({ default: m.GuidesPanel })));

export const RegionPage = lazy(() => import('../browse/RegionPage.jsx').then((m) => ({ default: m.RegionPage })));

export const CountryPage = lazy(() => import('../browse/CountryPage.jsx').then((m) => ({ default: m.CountryPage })));

// My trips is its own chunk with its own stylesheet (T434): nothing of it is
// needed before the traveller opens it.
export const SavedTripsPanel = screen(() => import('../auth/SavedTripsPanel.jsx'), (m) => m.SavedTripsPanel, false);

export const TogetherPage = screen(() => import('../together/TogetherPage.jsx'), (m) => m.TogetherPage, false);

// The screen behind each place key a door opens (App's goTo and goToTab).
const SCREEN_OF = { trip: TripPlannerTab, day: DayPlannerTab, planstart: PlanFlow, trips: SavedTripsPanel, together: TogetherPage };

/** Start loading the screens behind these place keys (the doors on screen). */
export function warmScreens(...keys) {
  keys.forEach((k) => { SCREEN_OF[k]?.load().catch(() => { /* the door's own load reports it */ }); });
}

/** True when the place key's screen can draw at once (or has no chunk of its own). */
export function screenReady(key) {
  return !SCREEN_OF[key] || SCREEN_OF[key].isReady();
}

/**
 * Resolves when the place key's screen can draw, or after `capMs`, whichever
 * is first, so a slow network still moves on (to the loading block). Never rejects.
 */
export function whenScreen(key, capMs = 1500) {
  const s = SCREEN_OF[key];
  if (!s || s.isReady()) return Promise.resolve();
  return Promise.race([s.load().catch(() => {}), new Promise((r) => { setTimeout(r, capMs); })]);
}

export const TogetherSheet = lazy(() => import('../planner/finder/FindingTrips.jsx').then((m) => ({ default: m.TogetherSheet })));

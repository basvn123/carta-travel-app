/**
 * The opening screen (G5, K1, HANDBOOK "Opening screen"; owner choice "A, De
 * poort", 2026-12-12). The markup is static in index.html so it paints in the
 * first frame, the same frame as the iPhone launch image; the name rises by
 * CSS alone (06-boot-splash.css). This module opens the gate once the bundle
 * has loaded and nothing holds it:
 *
 *   1. the name fades, the cream mark fades so the app shows through the
 *      arch while the V stays (the logo becomes a window),
 *   2. the gate grows until the window passes every edge of the screen and
 *      the panes slide off with it (transform and opacity only),
 *   3. the splash is done and the browser bar goes back to the stone ground.
 *
 * Who holds it: LoadingScreen.jsx while the app waits on the session or the
 * data (holdBootSplash / releaseBootSplash). BootSplashSettle in main.jsx
 * calls settleBootSplash after the first commit, so a screen that never waits
 * (the styleguide, a shared trip, the gate, an error) opens it at once.
 *
 * Imported first by main.jsx. No React here: the splash lives outside #root.
 */

/** On a first open the name is seen this long from first paint before the gate opens. */
export const NAME_MS = 850;
/** After this long on screen, one plain line says it is slow. */
export const SLOW_MS = 4000;
/** An open within this long of the last one skips the name's dwell. */
export const RECENT_MS = 30 * 60 * 1000;
/** The open: the window shows at OPEN_AT, the zoom runs ZOOM_MS from there. */
export const OPEN_AT = 100;
export const ZOOM_MS = 620;
const FADE_MS = 180;
const LAST_FADE_MS = 120;
const ZOOM_EASE = 'cubic-bezier(0.6, 0, 0.2, 1)';
/* localStorage, not sessionStorage: iOS starts an installed app in a new
   session on every cold launch, so a session key would never say "recent". */
const SEEN_KEY = 'carta.splash.lastOpen.v2';

/* Temporarily off (owner, 2026-11-22) until the new opening (2026-12-12). */
export const SPLASH_OFF = false;

/* ---- Pure parts (tests/bootSplash.test.mjs) ---------------------------- */

/**
 * How long the splash still waits before the gate opens, once nothing holds
 * it. Only a first open in a while waits for the name to be seen; a recent
 * open, a tap, automation and reduced motion never keep the app waiting.
 */
export function openDelay({ now, shownAt, recent, skip, automated }) {
  if (automated || recent || skip) return 0;
  return Math.max(0, Math.min(NAME_MS, shownAt + NAME_MS - now));
}

/** True when the last open was under RECENT_MS ago. */
export function isRecent(lastOpen, now) {
  const t = Number(lastOpen);
  return Number.isFinite(t) && t > 0 && now - t >= 0 && now - t < RECENT_MS;
}

/* The mark in its own units (viewBox 96 64 320 384): the window is the arch
   minus the V. The zoom's origin sits on the mark's centre line above the
   V's tip, so the tip slides out at the bottom as the window grows. */
export const ORIGIN = { u: 256, v: 150 };
/* The panes' inner edges in mark units: halfway into the frame's 80-unit
   margin round the mark (frame 16 -16 to 496 528, mark 96 64 to 416 448).
   A pane that only touched the frame's edge let a hairline of the app show
   once the zoom had softened that edge. */
export const PANE_AT = { t: 24, b: 488, l: 56, r: 456 };
const inWindow = (u, v) => {
  const arch = v <= 448 && u >= 96 && u <= 416 && (v >= 224 || (u - 256) ** 2 + (v - 224) ** 2 <= 160 * 160);
  const inV = v >= 236 && v <= 448 && Math.abs(u - 256) <= ((v - 236) * 78) / 212;
  return arch && !inV;
};

/**
 * The smallest zoom at which every point of a W x H screen lies in the
 * window, for a mark `aw` px wide whose origin point is at (ox, oy).
 */
export function coverScale({ W, H, aw, ox, oy }) {
  const s = aw / 320;
  const ok = (k) => {
    for (let i = 0; i <= 12; i += 1) {
      for (let j = 0; j <= 24; j += 1) {
        const x = (W * i) / 12;
        const y = (H * j) / 24;
        if (!inWindow(ORIGIN.u + (x - ox) / (s * k), ORIGIN.v + (y - oy) / (s * k))) return false;
      }
    }
    return true;
  };
  let k = 2;
  while (!ok(k) && k < 160) k += 0.5;
  return k * 1.03;
}

/* ---- The page ---------------------------------------------------------- */
const doc = typeof document !== 'undefined' ? document : null;
const splash = () => (doc ? doc.getElementById('boot-splash') : null);
const automated = () => typeof navigator !== 'undefined' && navigator.webdriver === true;
const reducedMotion = () => typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const isShown = (el) => !!el && el.dataset.state !== 'done' && getComputedStyle(el).display !== 'none';

function recentOpen() {
  try { return isRecent(window.localStorage.getItem(SEEN_KEY), Date.now()); } catch { return false; }
}
function markSeen() {
  try { window.localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* storage blocked */ }
}

function restoreThemeColor() {
  const meta = doc?.querySelector('meta[name="theme-color"][data-app]');
  if (meta) meta.setAttribute('content', meta.dataset.app);
}
function splashThemeColor() {
  const meta = doc?.querySelector('meta[name="theme-color"][data-app]');
  const ground = getComputedStyle(doc.documentElement).getPropertyValue('--brand-mark').trim();
  if (meta && ground) meta.setAttribute('content', ground);
}

let holds = 0;
let shownAt = 0;
let pendingTimer = 0;
let pendingFrame = 0;
const pending = () => !!(pendingTimer || pendingFrame);
let slowTimer = 0;
let opening = null;
let fadeTimer = 0;
let skip = false;
let words = { slow: '' };

/* ---- Words ----------------------------------------------------------- */
function showSlow() {
  const el = splash();
  const line = el?.querySelector('[data-boot="slow"]');
  if (line && isShown(el) && el.dataset.state !== 'opening') line.textContent = words.slow;
}
function startSlowTimer(from) {
  clearTimeout(slowTimer);
  splash()?.querySelector('[data-boot="slow"]')?.replaceChildren();
  const wait = Math.max(0, SLOW_MS - (performance.now() - from));
  slowTimer = setTimeout(() => { slowTimer = -1; showSlow(); }, wait);
}

/** LoadingScreen passes the words in the reader's language. */
export function setBootSplashWords({ slow = '' } = {}) {
  words = { slow };
  if (slowTimer === -1) showSlow();
}

/* ---- Hold, release, open --------------------------------------------- */
function cancelOpen(el) {
  clearTimeout(fadeTimer);
  fadeTimer = 0;
  // Our WAAPI animations only; CSS animations (they carry animationName) belong to the sheet.
  el.getAnimations({ subtree: true }).forEach((a) => { if (!('animationName' in a)) a.cancel(); });
  opening = null;
}

function finish() {
  const el = splash();
  clearTimeout(slowTimer);
  if (!el) return;
  el.dataset.state = 'done';
  cancelOpen(el);
  restoreThemeColor();
  markSeen();
}

function runOpen() {
  pendingFrame = 0;
  const el = splash();
  if (holds > 0 || !el || el.dataset.state === 'done' || opening) return;
  if (!isShown(el) || automated() || reducedMotion()) { finish(); return; }
  const mark = el.querySelector('.boot-mark');
  const gate = el.querySelector('.boot-gate');
  if (!mark || !gate) { finish(); return; }

  // Geometry from what is on screen: the mark's box gives its size and place.
  const box = mark.getBoundingClientRect();
  const W = el.clientWidth;
  const H = el.clientHeight;
  const aw = box.width;
  const s = aw / 320;
  const ox = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const oy = cy + (ORIGIN.v - 256) * s;
  const k = coverScale({ W, H, aw, ox, oy });
  // Where each pane's inner edge rests, from the origin (06-boot-splash.css).
  const d = {
    t: (PANE_AT.t - ORIGIN.v) * s, b: (PANE_AT.b - ORIGIN.v) * s, l: (PANE_AT.l - ORIGIN.u) * s, r: (PANE_AT.r - ORIGIN.u) * s,
  };
  const oyc = oy - cy; // the origin from the gate's centre

  el.dataset.state = 'opening';
  el.querySelector('[data-boot="slow"]')?.replaceChildren();
  const timing = { duration: ZOOM_MS, delay: OPEN_AT, easing: ZOOM_EASE, fill: 'forwards' };
  const anims = [];
  const name = el.querySelector('.boot-name');
  if (name) anims.push(name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }));
  anims.push(mark.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, delay: OPEN_AT - 20, fill: 'forwards' }));
  // The gate scales about the origin; at rest it is the 3x frame shown at 1/3.
  anims.push(gate.animate([
    { transform: `translate(0px, ${oyc}px) scale(1) translate(0px, ${-oyc}px) scale(0.333333)` },
    { transform: `translate(0px, ${oyc}px) scale(${k}) translate(0px, ${-oyc}px) scale(0.333333)` },
  ], timing));
  // Each pane's inner edge rides on the frame's edge: it moves by (k - 1) times its distance from the origin.
  const pane = (cls, axis, dist) => {
    const p = el.querySelector(cls);
    if (p) anims.push(p.animate([{ transform: `translate${axis}(0px)` }, { transform: `translate${axis}(${(k - 1) * dist}px)` }], timing));
  };
  pane('.boot-pane-t', 'Y', d.t);
  pane('.boot-pane-b', 'Y', d.b);
  pane('.boot-pane-l', 'X', d.l);
  pane('.boot-pane-r', 'X', d.r);
  opening = anims;
  // A last soft fade of the whole splash, so no sub-pixel rim is what the eye
  // lands on. Started by a timer, not as a delayed animation: an opacity
  // animation on the splash puts it in its own compositor surface from the
  // moment it exists, and that surface drew the moving bottom pane's last row
  // of pixels a quarter see-through for the whole zoom (a light line in the
  // window's width on the screen's bottom edge).
  fadeTimer = setTimeout(() => {
    fadeTimer = 0;
    if (opening !== anims) return;
    const last = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LAST_FADE_MS, fill: 'forwards' });
    anims.push(last);
    last.finished.then(() => { if (opening === anims) finish(); }, () => {});
  }, OPEN_AT + ZOOM_MS - LAST_FADE_MS);
}

function scheduleOpen() {
  if (pending() || holds > 0) return;
  const el = splash();
  if (!el || el.dataset.state === 'done' || opening) return;
  const delay = openDelay({
    now: performance.now(), shownAt, recent: recentOpen(), skip, automated: automated() || reducedMotion(),
  });
  // A tick first (StrictMode releases and holds again in the same commit),
  // then two frames so the app under it has painted before the window opens.
  pendingTimer = setTimeout(() => {
    pendingTimer = 0;
    pendingFrame = requestAnimationFrame(() => { pendingFrame = requestAnimationFrame(runOpen); });
  }, Math.max(16, delay));
}
function clearPending() {
  clearTimeout(pendingTimer);
  cancelAnimationFrame(pendingFrame);
  pendingTimer = 0;
  pendingFrame = 0;
}

/** Keep the splash up (the app is still waiting). Returns nothing. */
export function holdBootSplash() {
  const el = splash();
  if (!el || SPLASH_OFF) return;
  holds += 1;
  clearPending();
  const wasShown = isShown(el) && el.dataset.state !== 'opening';
  // The name was seen already: when this hold ends, open without a second dwell.
  if (opening) { skip = true; cancelOpen(el); }
  // Shown again later in a visit: at rest, no second arrival.
  if (el.dataset.state === 'done' || el.dataset.state === 'opening') el.classList.add('no-intro');
  el.dataset.state = 'held';
  if (!wasShown) {
    shownAt = performance.now();
    splashThemeColor();
    startSlowTimer(shownAt);
  }
}

/** The app stopped waiting. The gate opens when nothing else holds it. */
export function releaseBootSplash() {
  holds = Math.max(0, holds - 1);
  if (holds === 0) scheduleOpen();
}

/** After the first commit: open unless a screen is holding it. */
export function settleBootSplash() {
  if (holds === 0) scheduleOpen();
}

/* ---- At module load ---------------------------------------------------- */
(function boot() {
  const el = splash();
  if (!el) return;
  if (SPLASH_OFF) { el.dataset.state = 'done'; restoreThemeColor(); return; }
  if (!isShown(el)) { restoreThemeColor(); return; }
  // Shown since the first paint (a plain app load, not a prerendered page).
  const paint = performance.getEntriesByName?.('first-contentful-paint')?.[0];
  shownAt = paint ? paint.startTime : 0;
  startSlowTimer(shownAt);
  // A tap skips the name's dwell; it never opens the gate onto an app that is
  // still loading. On click, not pointerdown: the open turns taps through to the
  // app, and iOS aims a tap where the finger lifts, so a skip on the way down
  // could press whatever lay under the logo.
  el.addEventListener('click', () => {
    skip = true;
    if (holds === 0 && pendingTimer) { clearPending(); scheduleOpen(); }
  });
}());

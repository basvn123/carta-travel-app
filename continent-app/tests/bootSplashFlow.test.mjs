// G5, K1: the opening screen's hold, release and open (src/lib/bootSplash.js)
// on a fake page. Each case loads a fresh copy of the module (a query string
// on its URL), so its hold count and timers start clean. What breaks quietly
// here is a gate that opens onto an app still loading, one that never opens,
// or a name the traveller has to watch twice.
import test from 'node:test';
import assert from 'node:assert/strict';

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
let caseNo = 0;

function fakeAnimation() {
  let done;
  const finished = new Promise((r) => { done = r; });
  return { finished, cancelled: false, cancel() { this.cancelled = true; }, end: () => done() };
}

function fakeNode(name, log) {
  const node = {
    name,
    animations: [],
    animate(frames, opts) {
      const a = fakeAnimation();
      a.frames = frames;
      a.opts = opts;
      node.animations.push(a);
      log.push(name);
      return a;
    },
    getBoundingClientRect: () => ({ left: 147, top: 277, width: 96, height: 115.2 }),
    replaceChildren() { node.textContent = ''; },
    textContent: '',
  };
  return node;
}

/** A page with a #boot-splash, a clock we move by hand and stubbed timers' friends. */
async function page({ lastOpen = null, now = 0 } = {}) {
  const log = [];
  const parts = {};
  for (const sel of ['.boot-mark', '.boot-gate', '.boot-name', '.boot-pane-t', '.boot-pane-b', '.boot-pane-l', '.boot-pane-r', '[data-boot="slow"]']) {
    parts[sel] = fakeNode(sel, log);
  }
  const handlers = {};
  const classes = new Set();
  const el = fakeNode('#boot-splash', log);
  Object.assign(el, {
    dataset: {},
    clientWidth: 390,
    clientHeight: 797,
    classList: { add: (c) => classes.add(c), has: (c) => classes.has(c) },
    querySelector: (sel) => parts[sel] || null,
    addEventListener: (type, fn) => { handlers[type] = fn; },
    getAnimations: () => [el, ...Object.values(parts)].flatMap((n) => n.animations),
  });
  const meta = { dataset: { app: '#eef0ea' }, content: '#b5532c', setAttribute(k, v) { if (k === 'content') meta.content = v; } };
  const store = new Map(lastOpen ? [['carta.splash.lastOpen.v2', String(lastOpen)]] : []);
  const clock = { now };

  const saved = {};
  const set = (key, value) => {
    saved[key] = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  set('document', {
    getElementById: (id) => (id === 'boot-splash' ? el : null),
    querySelector: (sel) => (sel.startsWith('meta') ? meta : null),
    documentElement: {},
  });
  set('window', {
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    matchMedia: () => ({ matches: false }),
  });
  set('getComputedStyle', (node) => ({
    display: node === el && el.dataset.state === 'done' ? 'none' : 'block',
    getPropertyValue: () => '#b5532c',
  }));
  // Every timer the module starts in this case is cleared when the case ends.
  const realSet = setTimeout;
  const realClear = clearTimeout;
  const timers = new Set();
  set('setTimeout', (fn, ms) => { const id = realSet(fn, ms); timers.add(id); return id; });
  set('clearTimeout', (id) => realClear(id));
  set('requestAnimationFrame', (fn) => globalThis.setTimeout(fn, 0));
  set('cancelAnimationFrame', (id) => realClear(id));
  set('performance', { now: () => clock.now, getEntriesByName: () => [] });
  set('navigator', { webdriver: false });

  caseNo += 1;
  const mod = await import(`../src/lib/bootSplash.js?flow=${caseNo}`);
  const restore = () => {
    timers.forEach((id) => realClear(id));
    for (const [key, d] of Object.entries(saved)) {
      if (d) Object.defineProperty(globalThis, key, d); else delete globalThis[key];
    }
  };
  const gateOpens = () => parts['.boot-gate'].animations.length;
  // The splash's last fade starts by a timer near the zoom's end (no compositor
  // surface for the whole open); wait for it, then let it finish.
  const endOpen = async () => {
    for (let i = 0; i < 100 && !el.animations.length; i += 1) await sleep(20);
    el.animations.at(-1).end();
    await sleep(0);
  };
  return { mod, el, gate: parts['.boot-gate'], meta, store, clock, handlers, classes, gateOpens, endOpen, restore };
}

test('StrictMode holds, releases and holds again in one commit: the gate stays shut', async () => {
  const p = await page({ now: 10_000 });
  try {
    p.mod.holdBootSplash();
    p.mod.releaseBootSplash();
    p.mod.holdBootSplash();
    await sleep(60);
    assert.equal(p.gateOpens(), 0);
    assert.equal(p.el.dataset.state, 'held');
  } finally { p.restore(); }
});

test('a screen that never waits opens the gate at once, and the end puts the page back', async () => {
  const p = await page({ now: 10_000 });
  try {
    p.mod.settleBootSplash();
    await sleep(60);
    assert.equal(p.gateOpens(), 1, 'the gate zoom started');
    assert.equal(p.el.dataset.state, 'opening');
    await p.endOpen();
    assert.equal(p.el.dataset.state, 'done');
    assert.equal(p.meta.content, '#eef0ea', 'the browser bar is back on the stone ground');
    assert.ok(p.store.get('carta.splash.lastOpen.v2'), 'the open is remembered');
  } finally { p.restore(); }
});

test('a first open waits for the name; a recent one does not', async () => {
  const first = await page({ now: 0 });
  try {
    first.mod.settleBootSplash();
    await sleep(60);
    assert.equal(first.gateOpens(), 0, 'the name is still being seen');
  } finally { first.restore(); }
  const again = await page({ now: 0, lastOpen: Date.now() - 60_000 });
  try {
    again.mod.settleBootSplash();
    await sleep(60);
    assert.equal(again.gateOpens(), 1);
  } finally { again.restore(); }
});

test('a tap cuts the name short once nothing holds the gate, never while the app loads', async () => {
  const p = await page({ now: 0 });
  try {
    p.mod.holdBootSplash();
    p.handlers.click();
    await sleep(60);
    assert.equal(p.gateOpens(), 0, 'still loading: the tap does not open the gate');
    p.mod.releaseBootSplash();
    await sleep(60);
    assert.equal(p.gateOpens(), 1, 'released after a tap: no dwell');
  } finally { p.restore(); }
  const q = await page({ now: 0 });
  try {
    q.mod.settleBootSplash();
    await sleep(40);
    assert.equal(q.gateOpens(), 0);
    q.handlers.click();
    await sleep(60);
    assert.equal(q.gateOpens(), 1, 'the tap during the dwell opens it');
  } finally { q.restore(); }
});

test('a wait that starts during the open shuts the gate at rest and reopens it without a second dwell', async () => {
  const p = await page({ now: 10_000 });
  try {
    p.mod.settleBootSplash();
    await sleep(60);
    assert.equal(p.gateOpens(), 1);
    p.mod.holdBootSplash();
    assert.equal(p.el.dataset.state, 'held');
    assert.ok(p.classes.has('no-intro'), 'shown at rest, no second arrival');
    assert.ok(p.gate.animations.every((a) => a.cancelled), 'the open was cancelled');
    await sleep(800);
    assert.equal(p.el.animations.length, 0, 'the cancelled open never fades the held splash');
    p.mod.releaseBootSplash();
    await sleep(60);
    assert.equal(p.gateOpens(), 2, 'it opens again at once');
    await p.endOpen();
    assert.equal(p.el.animations.length, 1, 'one last fade, from the reopened gate');
    assert.equal(p.el.dataset.state, 'done');
  } finally { p.restore(); }
});

test('the slow line shows once SLOW_MS has passed, in the words LoadingScreen hands over, and goes with the open', async () => {
  // The page has been up past SLOW_MS (first paint at 0, now 5 s).
  const p = await page({ now: 5000 });
  try {
    const line = p.el.querySelector('[data-boot="slow"]');
    p.mod.holdBootSplash();
    await sleep(20);
    p.mod.setBootSplashWords({ slow: 'Taking longer than usual' });
    assert.equal(line.textContent, 'Taking longer than usual');
    p.clock.now = 60_000;
    p.mod.releaseBootSplash();
    await sleep(60);
    assert.equal(p.gateOpens(), 1);
    assert.equal(line.textContent, '', 'no words over the opening gate');
  } finally { p.restore(); }
});

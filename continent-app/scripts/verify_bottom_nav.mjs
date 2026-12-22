// Headless verify for the dock (K1; the floating tab bar since the
// owner's screen recording of 2026-12-10, terracotta since the owner chose it
// that day). Below 1024 px: one terracotta capsule 21 px in from each side
// and as low as the home indicator allows, five places of equal weight
// (Home, Explore, the +, Friends, My trips), the place showing on a white
// pill that slides on a change of place, no header, Account
// through the page face. From 1024 px: the header, no dock.
//
//   node scripts/verify_bottom_nav.mjs [url]      (default http://localhost:$CARTA_PORT or 4173)
//
// What it checks:
//   1. The bar's contents and order, the + and its word, 48 px targets, the
//      terracotta, five equal slots, the pill behind the place showing.
//   2. Centred: the + on the centre line (360, 390, 820, 1023).
//   3. Floating: 21 px in from each side (8 px under 390, centred at 440 px on a tablet), 10
//      px over the bottom edge; with a 34 px bottom inset 21 px over it and
//      --bottom-nav-h 83 px.
//   4. No header below 1024; at 1024 the header shows and the dock is gone.
//   5. The face: on Home, Explore, Plan, My trips and Friends (390 and 820),
//      44 px, top right, covered by nothing; signed out it is the Sign in
//      pill, which opens the dialog, with the door to Account beside it.
//   6. Words: at 360 px in six languages nothing clips or overlaps.
//   7. States: a draft says Continue; the pill slides on a change of place and
//      not under reduced motion; the keyboard class hides the bar at 820.
//   8. Navigation by [data-nav], each place marked and addressed; Back
//      closes Account.
//   9. Explore's map: the List pill clear of the dock.
// Not covered here: the signed-in face (needs an account) and the Friends
// badge (needs a signed-in state); tests/dockNav.test.mjs and
// tests/pageFace.test.mjs read both from source.
// Screenshots to shots/bottom-nav-*.png.

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const URL = process.argv[2] || `http://localhost:${process.env.CARTA_PORT || 4173}/`;
mkdirSync('shots', { recursive: true });

const browser = await chromium.launch();
const errors = [];
const checks = [];
const check = (label, ok, note = '') => { checks.push({ label, ok, note }); };
const NOISE = /ERR_TUNNEL_CONNECTION_FAILED|ERR_FAILED|Failed to load resource|blocked by CORS policy/;

const open = async ({ width, height, lang = 'en', query = '', draft = false, reducedMotion = 'no-preference', safeTop = 0 }) => {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
  const page = await context.newPage();
  const tag = `${width}${query}`;
  page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message.split('\n')[0]}`));
  // T1089: the container has no network; a blocked request is not an app error.
  page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(`${tag} console: ${m.text().slice(0, 120)}`); });
  await page.addInitScript(([l, d, top]) => {
    // A top inset from the first paint, as a device gives it (the shell
    // measures the top bar once it mounts).
    if (top) {
      const set = () => { if (!document.documentElement) return false; document.documentElement.style.setProperty('--safe-top', `${top}px`); return true; };
      if (!set()) { const mo = new MutationObserver(() => { if (set()) mo.disconnect(); }); mo.observe(document, { childList: true }); }
    }
    try {
      localStorage.setItem('continent.lang.v1', l);
      localStorage.setItem('continent.guestMode.v1', '1');
      localStorage.setItem('continent.homeSeen.v1', '1');
      localStorage.setItem('carta.welcomeSeen.v1', '1');
      localStorage.setItem('continent.mapGuideDismissed.v1', '1');
      if (d) localStorage.setItem('carta.tripDraft.v1', JSON.stringify({ stops: [{ id: 'verify' }] }));
      else if (!sessionStorage.getItem('verify.kept')) localStorage.removeItem('carta.tripDraft.v1');
      sessionStorage.setItem('verify.kept', '1');
    } catch { /* storage unavailable */ }
  }, [lang, draft, safeTop]);
  await page.goto(URL + query, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForSelector('.bottom-nav, .app-header', { state: 'attached', timeout: 60000 });
  await page.waitForTimeout(1500);
  return page;
};

const active = (page) => page.locator('.bottom-nav-item.active .bottom-nav-label').first().innerText().catch(() => '');

// 1. The bar at 390.
let page = await open({ width: 390, height: 844 });
const labels = await page.locator('.bottom-nav .bottom-nav-item[data-nav] .bottom-nav-label').allInnerTexts();
check('bar labels are Home, Explore, Plan, Friends, My trips',
  labels.length === 5 && /^home$/i.test(labels[0].trim()) && /explore/i.test(labels[1]) && /^plan$/i.test(labels[2].trim())
  && /friends/i.test(labels[3]) && /my trips/i.test(labels[4]), labels.join(' | '));
const keys = await page.locator('.bottom-nav [data-nav]').evaluateAll((els) => els.map((e) => e.dataset.nav));
check('order in the bar: home, explore, plan, together, trips', keys.join(',') === 'home,explore,plan,together,trips', keys.join(','));
check('no Account item in the bar', !labels.some((l) => /account/i.test(l)));
check('the + is in the bar, once', (await page.locator('.bottom-nav .bottom-nav-plus').count()) === 1);
check('the + is a link to Plan', /[?&]tab=plan/.test(await page.locator('.bottom-nav-plus').getAttribute('href') || ''));
const glass = await page.evaluate(() => {
  const nav = document.querySelector('.bottom-nav');
  const cs = getComputedStyle(nav);
  const r = nav.getBoundingClientRect();
  return {
    left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom, h: r.height,
    radius: parseFloat(cs.borderTopLeftRadius), blur: cs.backdropFilter || cs.webkitBackdropFilter || 'none',
    bg: cs.backgroundColor, shadow: cs.boxShadow, rim: getComputedStyle(nav, '::before').backgroundImage,
  };
});
check('the bar floats 21 px in from each side and 10 px over the bottom edge, 62 px tall',
  Math.abs(glass.left - 21) <= 0.5 && Math.abs(glass.right - 21) <= 0.5 && Math.abs(glass.bottom - 10) <= 0.5 && Math.round(glass.h) === 62, JSON.stringify(glass));
check('the bar is a solid terracotta capsule with a rim and a shadow, no blur',
  glass.radius >= 31 && glass.blur === 'none' && glass.bg === 'rgb(165, 74, 38)' && glass.shadow !== 'none' && /gradient/.test(glass.rim), JSON.stringify(glass));
const slots = await page.evaluate(() => {
  const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
  const items = [...document.querySelectorAll('.bottom-nav-item[data-nav]')].map((e) => e.getBoundingClientRect());
  const centres = items.map((r) => r.left + r.width / 2);
  const steps = centres.slice(1).map((c, i) => c - centres[i]);
  const pillW = document.querySelector('.bottom-nav-ind').getBoundingClientRect().width;
  return { w: items.map((r) => Math.round(r.width)), h: items.map((r) => Math.round(r.height)), steps, firstPill: centres[0] - pillW / 2 - nav.left, lastPill: nav.right - (centres[4] + pillW / 2) };
});
check('five equal slots', Math.max(...slots.steps) - Math.min(...slots.steps) <= 1, slots.steps.join(', '));
check('the first and last pill sit 4 px from the bar\'s ends', Math.abs(slots.firstPill - 4) <= 1 && Math.abs(slots.lastPill - 4) <= 1, JSON.stringify(slots));
check('every place is at least 48 px tall (--tap-main)', slots.h.every((h) => h >= 48), slots.h.join(', '));
check('every place is at least 44 px wide', slots.w.every((w) => w >= 44), slots.w.join(', '));
const baseline = await page.evaluate(() => [...document.querySelectorAll('.bottom-nav-item[data-nav] .bottom-nav-label')].map((e) => Math.round(e.getBoundingClientRect().bottom * 2) / 2));
check('every word stands on one line (within 1 px)', Math.max(...baseline) - Math.min(...baseline) <= 1, baseline.join(', '));
check('Explore is the default place', /explore/i.test(await active(page)));
const pillAt = async () => page.evaluate(() => {
  const ind = document.querySelector('.bottom-nav-ind').getBoundingClientRect();
  const item = document.querySelector('.bottom-nav-item.active')?.getBoundingClientRect();
  if (!item) return { on: document.querySelector('.bottom-nav-ind').dataset.on };
  return { dx: Math.abs((ind.left + ind.width / 2) - (item.left + item.width / 2)), dy: Math.abs((ind.top + ind.height / 2) - (item.top + item.height / 2)), w: Math.round(ind.width), h: Math.round(ind.height), on: document.querySelector('.bottom-nav-ind').dataset.on };
});
const capsule = await pillAt();
check('the pill stands behind the place showing, 74 x 54 px', capsule.on === 'true' && capsule.dx <= 1 && capsule.dy <= 1 && capsule.w === 74 && capsule.h === 54, JSON.stringify(capsule));
await page.screenshot({ path: 'shots/bottom-nav-bar.png' });

// 8. Navigation by [data-nav].
await page.locator('.bottom-nav [data-nav="plan"]').click({ timeout: 60000 });
await page.waitForTimeout(2000);
check('the + opens the Plan screen', (await page.locator('.pf, .pfx, #main').filter({ visible: true }).count()) > 0);
check('the address names Plan', /[?&]tab=plan/.test(page.url()), page.url());
check('on Plan the + is marked and the pill stands behind it',
  (await page.locator('.bottom-nav-plus[aria-current="page"]').count()) === 1
  && (await pillAt()).on === 'true' && (await pillAt()).dx <= 1, JSON.stringify(await pillAt()));
await page.screenshot({ path: 'shots/bottom-nav-plan.png' });

await page.locator('.bottom-nav [data-nav="explore"]').click({ timeout: 60000 });
await page.waitForTimeout(1500);
check('Explore opens Places', await page.locator('.explore-tab').isVisible().catch(() => false));

await page.locator('.bottom-nav [data-nav="trips"]').click({ timeout: 60000 });
const slid = await page.evaluate(() => ({ pill: document.querySelector('.bottom-nav-ind').getAnimations().length, copy: document.querySelector('.bottom-nav-sel').getAnimations().length }));
check('a change of place slides the pill and its terracotta copy', slid.pill > 0 && slid.copy > 0, JSON.stringify(slid));
await page.waitForTimeout(1200);
// The copy inside the pill lies exactly over the row: the place under the
// pill reads terracotta where its white word is.
const lined = await page.evaluate(() => {
  const real = document.querySelector('.bottom-nav-item[data-nav="trips"] .bottom-nav-label').getBoundingClientRect();
  const copy = [...document.querySelectorAll('.bottom-nav-sel .bottom-nav-label')][4].getBoundingClientRect();
  return { dx: Math.abs(real.left - copy.left), dy: Math.abs(real.top - copy.top), color: getComputedStyle([...document.querySelectorAll('.bottom-nav-sel .bottom-nav-label')][4]).color };
});
check('the pill settles behind My trips, its terracotta copy over the word', (await pillAt()).dx <= 1 && lined.dx <= 0.5 && lined.dy <= 0.5, JSON.stringify({ ...(await pillAt()), ...lined }));
check('My trips is marked and addressed', /my trips/i.test(await active(page)) && /[?&]tab=trips/.test(page.url()), page.url());
await page.screenshot({ path: 'shots/bottom-nav-saved.png' });

await page.locator('.bottom-nav [data-nav="together"]').click({ timeout: 60000 });
await page.waitForTimeout(1200);
check('Friends is marked and addressed', /friends/i.test(await active(page)) && /[?&]tab=together/.test(page.url()), page.url());

await page.locator('.bottom-nav [data-nav="home"]').click({ timeout: 60000 });
await page.waitForTimeout(1500);
check('Home is marked and addressed', /^home$/i.test((await active(page)).trim()) && /[?&]tab=home/.test(page.url()), page.url());
await page.locator('.bottom-nav [data-nav="explore"]').click({ timeout: 60000 });
await page.waitForTimeout(1200);

// Account is the page face: signed out, the Sign in pill with the person
// disc beside it; the disc opens Account and the bar marks nothing.
check('Signed out, Sign in is the page pill, once', (await page.locator('.page-face .signin-pill:visible').count()) === 1);
await page.locator('.page-face .account-door:visible').first().click();
await page.waitForTimeout(1200);
check('the face opens the account page', await page.locator('.account-panel.ap').isVisible());
check('Account has an address', /[?&]tab=account/.test(page.url()), page.url());
check('on Account the bar marks nothing', (await page.locator('.bottom-nav-item.active').count()) === 0);
// K1 (the account round): "How Viantra works" stands under Help.
check('Account carries Help', await page.locator('.account-panel.ap a[href*="view=help"]').isVisible());
check('Account shows no face of its own', (await page.locator('.page-face:visible').count()) === 0);
await page.screenshot({ path: 'shots/bottom-nav-account.png' });

// Back closes Account (each page is a step in the history).
await page.goBack();
await page.waitForTimeout(800);
check('Back closes Account', !(await page.locator('.account-panel.ap').isVisible().catch(() => false)));
await page.locator('.page-face .signin-pill:visible').first().click();
// A build without Supabase keys has no accounts: requestAuth then says so in
// a status note instead of opening the dialog. Either proves the pill is wired.
const signIn = await page.locator('.auth-modal[role="dialog"], .confirm-toast[role="status"]').first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
check('the Sign in pill calls requestAuth (the dialog, or the accounts-off note in a build without keys)', signIn);
await page.context().close();

// 2 and 3 and 4. Centred, floating, no header, at each width below 1024.
for (const [width, height] of [[360, 780], [390, 844], [820, 1180], [1023, 800]]) {
  page = await open({ width, height });
  const g = await page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav');
    const plus = r(nav.querySelector('.bottom-nav-plus'));
    const tb = document.querySelector('.top-bar');
    return {
      n: nav.querySelectorAll('.bottom-nav-item[data-nav]').length, centre: plus.left + plus.width / 2,
      left: r(nav).left, right: r(nav).right, bottom: r(nav).bottom, width: r(nav).width,
      header: [...document.querySelectorAll('.app-header')].filter((e) => r(e).height > 0).length,
      scrollX: document.documentElement.scrollWidth - innerWidth, iw: innerWidth, ih: innerHeight,
      bare: tb ? tb.classList.contains('is-bare') : false,
    };
  });
  const side = Math.max(width < 390 ? 8 : 21, (g.iw - 440) / 2);   // a small phone's bar is wider, so its words clear the pill
  check(`${width}: five places`, g.n === 5, String(g.n));
  check(`${width}: the + is on the centre line within 1 px`, Math.abs(g.centre - g.iw / 2) <= 1, `${g.centre} vs ${g.iw / 2}`);
  check(`${width}: the bar floats centred, ${Math.round(side)} px in, 10 px over the bottom edge`,
    Math.abs(g.left - side) <= 0.5 && Math.abs(g.iw - g.right - side) <= 0.5 && Math.abs(g.ih - g.bottom - 10) <= 0.5, `${g.left}, ${g.right}, ${g.bottom}`);
  check(`${width}: no header, the top bar is bare`, g.header === 0 && g.bare);
  check(`${width}: no horizontal scroll`, g.scrollX <= 0, String(g.scrollX));

  // Plan, with nothing in the bar above it: the top bar is no taller than the top inset.
  await page.locator('.bottom-nav [data-nav="plan"]').click({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('.top-bar').getBoundingClientRect().height <= 1, null, { timeout: 15000 }).catch(() => {});
  const barH = await page.evaluate(() => document.querySelector('.top-bar').getBoundingClientRect().height);
  check(`${width}: on Plan the top bar is only the top inset`, barH <= 1, String(barH));

  // A 34 px home indicator, through the token (a headless browser has no env() inset).
  await page.evaluate(() => { document.documentElement.style.setProperty('--safe-bottom', '34px'); });
  await page.waitForTimeout(200);
  const inset = await page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav');
    const probe = document.createElement('div');
    probe.style.height = 'var(--bottom-nav-h)';
    document.body.append(probe);
    const navH = r(probe).height;
    probe.remove();
    return { bottom: r(nav).bottom, items: Math.max(...[...nav.querySelectorAll('.bottom-nav-item[data-nav]')].map((e) => r(e).bottom)), navH, ih: innerHeight };
  });
  // As low as possible (owner 2026-12-10): 21 px over the edge, the indicator in that gap.
  check(`${width}, 34 px inset: the bar floats 21 px over the bottom edge`, Math.abs(inset.ih - inset.bottom - 21) <= 0.5, JSON.stringify(inset));
  check(`${width}, 34 px inset: every place stays 21 px clear of the edge`, inset.items <= inset.ih - 21 + 0.5, String(inset.items));
  check(`${width}, 34 px inset: --bottom-nav-h is 83 px`, Math.round(inset.navH) === 83, String(inset.navH));
  await page.context().close();
}

// 4. From 1024 the header shows and the dock is gone.
page = await open({ width: 1024, height: 800 });
const wide = await page.evaluate(() => {
  const nav = document.querySelector('.bottom-nav');
  const probe = document.createElement('div');
  probe.style.height = 'var(--bottom-nav-h)';
  document.body.append(probe);
  const navH = probe.getBoundingClientRect().height;
  probe.remove();
  return { dock: nav ? getComputedStyle(nav).display : 'absent', header: document.querySelector('.app-header')?.getBoundingClientRect().height || 0, navH, face: [...document.querySelectorAll('.page-face')].filter((e) => e.getBoundingClientRect().width > 0).length };
});
check('1024: the header shows', wide.header > 0, String(wide.header));
check('1024: the dock is display none and --bottom-nav-h is 0', (wide.dock === 'none' || wide.dock === 'absent') && wide.navH === 0, JSON.stringify(wide));
check('1024: no page face (the header carries the door)', wide.face === 0);
await page.context().close();

// 5. The face on the five places, at 390 and 820, also with a 47 px top inset.
// My trips has no face of its own: Account and Sign in stand in its head.
const PLACES = { Home: '?tab=home', Explore: '', Plan: '?tab=plan', Friends: '?tab=together' };
// Plan's head rises 8 px into the strip under the clock, as the approved comp
// (note 87); the clock and the battery end above that.
const RISE = { Plan: 8 };
for (const [width, height] of [[390, 844], [820, 1180]]) {
  for (const [name, query] of Object.entries(PLACES)) {
    page = await open({ width, height, query });
    const face = async () => page.evaluate(() => {
      const faces = [...document.querySelectorAll('.page-face')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[inert], .tab-keep-hidden'); });
      if (faces.length !== 1) return { count: faces.length };
      const f = faces[0];
      const r = f.getBoundingClientRect();
      // Covered by nothing: each of its controls is the top element at its own centre.
      const covered = [...f.querySelectorAll('a, button')].filter((c) => { const b = c.getBoundingClientRect(); const at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !(at && c.contains(at)); }).length;
      // Shares pixels with no other control that is on top of the page.
      const hits = [...document.querySelectorAll('a, button, input')].filter((c) => {
        if (f.contains(c) || c.closest('.bottom-nav, [inert], .tab-keep-hidden')) return false;
        const b = c.getBoundingClientRect();
        if (!b.width || !b.height) return false;
        if (!(b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1)) return false;
        const at = document.elementFromPoint(Math.max(b.left, r.left) + 1, Math.max(b.top, r.top) + 1);
        return Boolean(at && c.contains(at));
      }).map((c) => (c.getAttribute('aria-label') || c.textContent || c.className).trim().slice(0, 24));
      const safeTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;
      return { count: 1, top: r.top, right: innerWidth - r.right, h: r.height, w: r.width, covered, hits, safeTop };
    });
    let f = await face();
    check(`${width} ${name}: one face, at least 44 px`, f.count === 1 && f.h >= 44 && f.w >= 44, JSON.stringify(f));
    if (f.count === 1) {
      check(`${width} ${name}: the face is near the right edge and on screen`, f.right >= 0 && f.right <= width * 0.2 && f.top >= 0, `right ${f.right}, top ${f.top}`);
      check(`${width} ${name}: nothing covers the face and it covers no control`, f.covered === 0 && f.hits.length === 0, `covered ${f.covered}; hits ${f.hits.join(' | ')}`);
      await page.context().close();
      page = await open({ width, height, query, safeTop: 47 });
      f = await face();
      check(`${width} ${name}: with a 47 px top inset the face starts at or below it`, f.count === 1 && f.top >= 47 - (RISE[name] || 0) - 0.5, JSON.stringify({ top: f.top }));
      check(`${width} ${name}: with a 47 px top inset nothing covers the face`, f.count === 1 && f.covered === 0, JSON.stringify({ covered: f.covered }));
    }
    if (width === 390) await page.screenshot({ path: `shots/bottom-nav-face-${name.replace(/\s+/g, '-').toLowerCase()}.png` });
    await page.context().close();
  }
}

// 6. Words at 360 px, six languages, with a draft (the longer + word).
for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
  page = await open({ width: 360, height: 780, lang, draft: true });
  const w = await page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect();
    const nav = r(document.querySelector('.bottom-nav'));
    const words = [...document.querySelectorAll('.bottom-nav-item[data-nav] .bottom-nav-label')].map((e) => ({ t: e.textContent.trim(), l: r(e).left, r: r(e).right }));
    const bad = [];
    words.forEach((a, i) => {
      if (a.l < nav.left + 4 || a.r > nav.right - 4) bad.push(`${a.t} leaves the bar`);
      if (i && a.l < words[i - 1].r + 2) bad.push(`${words[i - 1].t} touches ${a.t}`);
    });
    const clipped = [...document.querySelectorAll('.bottom-nav-item[data-nav] .bottom-nav-label')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent);
    return { bad, clipped, n: words.length, words: words.map((p) => p.t).join(' | ') };
  });
  check(`360 ${lang}: five words, none clipped`, w.n === 5 && w.clipped.length === 0, w.clipped.join(' | ') || w.words);
  check(`360 ${lang}: no word touches a neighbour or leaves the bar`, w.bad.length === 0, w.bad.join('; '));
  await page.context().close();
}

// 7. States. A draft: the + says Continue, carries the dot and says so to a screen reader.
page = await open({ width: 390, height: 844, draft: true });
check('a draft: the + word is "Continue"', /^continue$/i.test((await page.locator('.bottom-nav-plus .bottom-nav-label').innerText()).trim()));
check('a draft: the dot is on the +', (await page.locator('.bottom-nav-plus .bottom-nav-draft').count()) === 1);
check('a draft: the link says a plan is in progress', /in progress/i.test(await page.locator('.bottom-nav-plus').innerText()));
await page.screenshot({ path: 'shots/bottom-nav-draft.png' });
await page.context().close();

// Reduced motion: no slide; the pill stands at once behind the new place.
page = await open({ width: 390, height: 844, reducedMotion: 'reduce' });
await page.locator('.bottom-nav [data-nav="trips"]').click({ timeout: 60000 });
// The reduced-motion floor (02-base.css) turns any change into a 0.01 ms
// transition; only a real animation counts.
const still = await page.evaluate(() => ['.bottom-nav-sel', '.bottom-nav-ind', '.bottom-nav'].map((q) => document.querySelector(q).getAnimations().filter((a) => !(a instanceof CSSTransition)).length));
check('reduced motion: no slide, nothing animates', still.every((n) => n === 0), still.join(', '));
await page.waitForTimeout(300);
check('reduced motion: the pill stands behind My trips', (await pillAt()).dx <= 1, JSON.stringify(await pillAt()));
await page.context().close();

// The keyboard: the class hides the bar and gives its room back, at 820 too.
page = await open({ width: 820, height: 1180 });
await page.evaluate(() => document.documentElement.classList.add('kbd-open'));
const kbd = await page.evaluate(() => getComputedStyle(document.querySelector('.bottom-nav')).display);
check('820: kbd-open hides the dock', kbd === 'none', kbd);
await page.context().close();

// Explore's map: the List pill stands clear of the dock.
for (const [w, h] of [[390, 844], [820, 1180]]) {
  page = await open({ width: w, height: h, query: '?tab=map&xw=map' });
  const pill = page.locator('.xmap-listpill').first();
  if (await pill.isVisible().catch(() => false)) {
    const gap = await page.evaluate(() => {
      const p = document.querySelector('.xmap-listpill').getBoundingClientRect();
      const d = document.querySelector('.bottom-nav').getBoundingClientRect();
      const side = p.right <= d.left || p.left >= d.right;
      return side ? 99 : Math.round(d.top - p.bottom);
    });
    check(`${w}: the map's List pill is 8 px or more above the dock`, gap >= 8, `${gap} px`);
  } else if (w === 390) check('390: the map shows its List pill', false, 'no .xmap-listpill');
  await page.context().close();
}

const failed = checks.filter((c) => !c.ok);
console.log('=== dock verify ===  target:', URL);
for (const c of checks) console.log(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.note && !c.ok ? ': ' + c.note : ''}`);
console.log(`CHECKS: ${checks.length}  |  TOTAL ERRORS: ${errors.length}  |  FAILED CHECKS: ${failed.length}`);
errors.slice(0, 10).forEach((e) => console.log('  ' + e));

await browser.close();
process.exit(errors.length || failed.length ? 1 : 0);

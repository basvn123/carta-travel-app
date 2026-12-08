// Headless verify for the dock (K1, reel tabs v2; a flat bar since the
// owner's note 12 on checkpoint F; it replaces the T496 bar of three). Below 1024 px: Home, Explore | + | Friends,
// My trips, flush on the bottom edge, the + opening Plan, the place showing in
// a capsule, no header, Account through the page face. From 1024 px: the
// header, no dock.
//
//   node scripts/verify_bottom_nav.mjs [url]      (default http://localhost:$CARTA_PORT or 4173)
//
// What it checks:
//   1. The bar's contents and order, the + and its word, 48 px targets.
//   2. Symmetric: two places each side, equal sides, the + on the centre line
//      (360, 390, 820, 1023).
//   3. Flush: the bar touches left, right and bottom; with a 34 px bottom
//      inset its paper still reaches the edge and every item stays 14 px
//      clear of it.
//   4. No header below 1024; at 1024 the header shows and the dock is gone.
//   5. The face: on Home, Explore, Plan, My trips and Friends (390 and 820),
//      44 px, top right, covered by nothing; signed out it is the Sign in
//      pill, which opens the dialog, with the door to Account beside it.
//   6. Words: at 360 px in six languages nothing clips or overlaps.
//   7. States: a draft says Continue; reduced motion stops the capsule and
//      the ripple; the keyboard class hides the bar at 820.
//   8. Navigation by [data-nav], each place marked and addressed; Back
//      closes Account.
//   9. Explore's map: the List pill clear of the raised +.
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
const labels = await page.locator('.bottom-nav .bottom-nav-label').allInnerTexts();
check('bar labels are Home, Explore | Friends, My trips',
  labels.length === 4 && /^home$/i.test(labels[0].trim()) && /explore/i.test(labels[1])
  && /friends/i.test(labels[2]) && /my trips/i.test(labels[3]), labels.join(' | '));
const keys = await page.locator('.bottom-nav [data-nav]').evaluateAll((els) => els.map((e) => e.dataset.nav));
check('order in the bar: home, explore, plan, together, trips', keys.join(',') === 'home,explore,plan,together,trips', keys.join(','));
check('no Account item in the bar', !labels.some((l) => /account/i.test(l)));
check('the + is in the bar, once', (await page.locator('.bottom-nav .bottom-nav-plus').count()) === 1);
check('the + is labelled "Plan"', /^plan$/i.test((await page.locator('.bottom-nav-plus-label').innerText()).trim()));
check('the + is a link to Plan', /[?&]tab=plan/.test(await page.locator('.bottom-nav-plus').getAttribute('href') || ''));
const disc = await page.locator('.bottom-nav-plus-disc').evaluate((e) => { const r = e.getBoundingClientRect(); const n = e.closest('.bottom-nav').querySelector('.bottom-nav-side').getBoundingClientRect(); return { w: r.width, h: r.height, rise: n.top - r.top }; });
check('the + is a 64 px disc that rises over the bar', Math.round(disc.w) === 64 && Math.round(disc.h) === 64 && disc.rise >= 30 && disc.rise <= 34, JSON.stringify(disc));
// The owner's note 12 on checkpoint F: the bar is flat, no paper stands above
// its straight top edge or round the +.
const flat = await page.evaluate(() => {
  const nav = document.querySelector('.bottom-nav');
  const r = (e) => e.getBoundingClientRect();
  const mid = nav.querySelector('.bottom-nav-mid');
  const side = r(nav.querySelector('.bottom-nav-side'));
  const paper = getComputedStyle(mid, '::before');
  const painted = (e) => { const c = getComputedStyle(e); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.backgroundImage !== 'none'; };
  return {
    shape: nav.querySelectorAll('.bottom-nav-shape, .bottom-nav-mid > svg').length,
    midPaperTop: r(mid).top + parseFloat(paper.top), sideTop: side.top,
    midOwnPaint: painted(mid) || painted(nav) || painted(nav.querySelector('.bottom-nav-plus')),
    navFilter: getComputedStyle(nav).filter,
    discShadow: getComputedStyle(nav.querySelector('.bottom-nav-plus-disc')).boxShadow,
  };
});
check('the bar is flat: the middle\'s paper starts at the sides\' top edge, nothing painted above it',
  flat.shape === 0 && Math.abs(flat.midPaperTop - flat.sideTop) <= 0.5 && !flat.midOwnPaint, JSON.stringify(flat));
check('the + casts its own shadow, the bar\'s shadow does not follow it', flat.discShadow !== 'none' && flat.navFilter === 'none', JSON.stringify(flat));
const slotHeights = await page.locator('.bottom-nav-item').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
check('every place is at least 48 px tall (--tap-main)', slotHeights.every((h) => h >= 48), slotHeights.join(', '));
const slotWidths = await page.locator('.bottom-nav-item').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
check('every place is at least 44 px wide', slotWidths.every((w) => w >= 44), slotWidths.join(', '));
const baseline = await page.evaluate(() => [...document.querySelectorAll('.bottom-nav-label, .bottom-nav-plus-label')].map((e) => Math.round(e.getBoundingClientRect().bottom * 2) / 2));
check('the + word stands on the line of the other words (within 1 px)', Math.max(...baseline) - Math.min(...baseline) <= 1, baseline.join(', '));
check('Explore is the default place', /explore/i.test(await active(page)));
const capsule = await page.evaluate(() => {
  const ind = document.querySelector('.bottom-nav-ind').getBoundingClientRect();
  const item = document.querySelector('.bottom-nav-item.active').getBoundingClientRect();
  return { dx: Math.abs(ind.left - item.left), dy: Math.abs(ind.top - item.top), dw: Math.abs(ind.width - item.width), h: Math.round(ind.height), on: document.querySelector('.bottom-nav-ind').dataset.on };
});
check('the capsule stands behind the place showing, 52 px tall', capsule.on === 'true' && capsule.dx <= 1 && capsule.dy <= 1 && capsule.dw <= 1 && capsule.h === 52, JSON.stringify(capsule));
await page.screenshot({ path: 'shots/bottom-nav-bar.png' });

// 8. Navigation by [data-nav].
await page.locator('.bottom-nav [data-nav="plan"]').click({ timeout: 60000 });
await page.waitForTimeout(2000);
check('the + opens the Plan screen', (await page.locator('.pf, .pfx, #main').filter({ visible: true }).count()) > 0);
check('the address names Plan', /[?&]tab=plan/.test(page.url()), page.url());
check('on Plan the + is marked and no capsule shows',
  (await page.locator('.bottom-nav-plus[aria-current="page"]').count()) === 1
  && (await page.locator('.bottom-nav-ind').getAttribute('data-on')) === 'false');
check('the ripple ran on the press', (await page.locator('.bottom-nav-plus-disc.is-rip').count()) === 1);
await page.screenshot({ path: 'shots/bottom-nav-plan.png' });

await page.locator('.bottom-nav [data-nav="explore"]').click({ timeout: 60000 });
await page.waitForTimeout(1500);
check('Explore opens Places', await page.locator('.explore-tab').isVisible().catch(() => false));

await page.locator('.bottom-nav [data-nav="trips"]').click({ timeout: 60000 });
await page.waitForTimeout(1200);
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
check('the face opens the account page', await page.locator('.ac-panel').isVisible());
check('Account has an address', /[?&]tab=account/.test(page.url()), page.url());
check('on Account the bar marks nothing', (await page.locator('.bottom-nav-item.active').count()) === 0);
check('Account carries "How Viantra works"', /how viantra works/i.test(await page.locator('.ac-panel').innerText().catch(() => '')));
check('Account shows no face of its own', (await page.locator('.page-face:visible').count()) === 0);
await page.screenshot({ path: 'shots/bottom-nav-account.png' });

// Back closes Account (each page is a step in the history).
await page.goBack();
await page.waitForTimeout(800);
check('Back closes Account', !(await page.locator('.ac-panel').isVisible().catch(() => false)));
await page.locator('.page-face .signin-pill:visible').first().click();
// A build without Supabase keys has no accounts: requestAuth then says so in
// a status note instead of opening the dialog. Either proves the pill is wired.
const signIn = await page.locator('.auth-modal[role="dialog"], .confirm-toast[role="status"]').first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
check('the Sign in pill calls requestAuth (the dialog, or the accounts-off note in a build without keys)', signIn);
await page.context().close();

// 2 and 3 and 4. Symmetric, flush, no header, at each width below 1024.
for (const [width, height] of [[360, 780], [390, 844], [820, 1180], [1023, 800]]) {
  page = await open({ width, height });
  const g = await page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav');
    const [l, rt] = [nav.querySelector('.bottom-nav-side.is-l'), nav.querySelector('.bottom-nav-side.is-r')];
    const d = r(nav.querySelector('.bottom-nav-plus-disc'));
    const tb = document.querySelector('.top-bar');
    return {
      nl: l.querySelectorAll('.bottom-nav-item').length, nr: rt.querySelectorAll('.bottom-nav-item').length,
      wl: r(l).width, wr: r(rt).width, centre: d.left + d.width / 2,
      left: r(l).left, right: r(rt).right, bottom: Math.max(r(l).bottom, r(rt).bottom),
      header: [...document.querySelectorAll('.app-header')].filter((e) => r(e).height > 0).length,
      navH: getComputedStyle(nav).getPropertyValue('--bottom-nav-h').trim(),
      scrollX: document.documentElement.scrollWidth - innerWidth, iw: innerWidth, ih: innerHeight,
      bare: tb ? tb.classList.contains('is-bare') : false,
    };
  });
  check(`${width}: two places each side`, g.nl === 2 && g.nr === 2, `${g.nl}/${g.nr}`);
  check(`${width}: the sides are equal within 1 px`, Math.abs(g.wl - g.wr) <= 1, `${g.wl}/${g.wr}`);
  check(`${width}: the + is on the centre line within 1 px`, Math.abs(g.centre - g.iw / 2) <= 1, `${g.centre} vs ${g.iw / 2}`);
  check(`${width}: the bar is flush left, right and bottom`, Math.abs(g.left) <= 0.5 && Math.abs(g.right - g.iw) <= 0.5 && Math.abs(g.bottom - g.ih) <= 0.5, `${g.left}, ${g.right}, ${g.bottom}`);
  check(`${width}: no header, the top bar is bare`, g.header === 0 && g.bare);
  check(`${width}: no horizontal scroll`, g.scrollX <= 0, String(g.scrollX));

  // Plan, with nothing in the bar above it: the top bar is no taller than the top inset.
  await page.locator('.bottom-nav [data-nav="plan"]').click({ timeout: 60000 });
  await page.waitForTimeout(1200);
  const barH = await page.evaluate(() => document.querySelector('.top-bar').getBoundingClientRect().height);
  check(`${width}: on Plan the top bar is only the top inset`, barH <= 1, String(barH));

  // A 34 px home indicator, through the token (a headless browser has no env() inset).
  await page.evaluate(() => { document.documentElement.style.setProperty('--safe-bottom', '34px'); });
  await page.waitForTimeout(200);
  const inset = await page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav');
    const at = document.elementFromPoint(8, innerHeight - 2);
    const probe = document.createElement('div');
    probe.style.height = 'var(--bottom-nav-h)';
    document.body.append(probe);
    const navH = r(probe).height;
    probe.remove();
    return {
      bottom: r(nav.querySelector('.bottom-nav-side')).bottom,
      items: Math.max(...[...nav.querySelectorAll('.bottom-nav-item, .bottom-nav-plus')].map((e) => r(e).bottom)),
      inside: Boolean(at && nav.contains(at)),
      paper: at ? getComputedStyle(at).backgroundColor : '',
      navH, ih: innerHeight,
    };
  });
  check(`${width}, 34 px inset: the paper still reaches the bottom edge`, Math.abs(inset.bottom - inset.ih) <= 0.5 && inset.inside && /255, 255, 255/.test(inset.paper), JSON.stringify(inset));
  // Owner 2026-12-08: the places sit 20 px into the inset (--dock-safe), still 14 px clear of the edge.
  check(`${width}, 34 px inset: every item stays 14 px clear of the edge`, inset.items <= inset.ih - 14 + 0.5, String(inset.items));
  check(`${width}, 34 px inset: --bottom-nav-h is 78 px`, Math.round(inset.navH) === 78, String(inset.navH));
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
const PLACES = { Home: '?tab=home', Explore: '', Plan: '?tab=plan', 'My trips': '?tab=trips', Friends: '?tab=together' };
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
      check(`${width} ${name}: with a 47 px top inset the face starts at or below it`, f.count === 1 && f.top >= 47 - 0.5, JSON.stringify({ top: f.top }));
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
    const places = [...document.querySelectorAll('.bottom-nav-item')].map((e) => ({ t: e.textContent.trim(), l: r(e).left, r: r(e).right }));
    const d = r(document.querySelector('.bottom-nav-plus-disc'));
    const bad = [];
    places.forEach((a, i) => {
      if (a.l < -0.5 || a.r > innerWidth + 0.5) bad.push(`${a.t} leaves the screen`);
      if (i && a.l < places[i - 1].r - 0.5) bad.push(`${places[i - 1].t} overlaps ${a.t}`);
      if (a.l < d.right && a.r > d.left) bad.push(`${a.t} overlaps the +`);
    });
    const clipped = [...document.querySelectorAll('.bottom-nav-label, .bottom-nav-plus-label')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent);
    return { bad, clipped, n: places.length, words: places.map((p) => p.t).join(' | ') };
  });
  check(`360 ${lang}: four words, none clipped`, w.n === 4 && w.clipped.length === 0, w.clipped.join(' | ') || w.words);
  check(`360 ${lang}: no place overlaps a neighbour, the + or the edge`, w.bad.length === 0, w.bad.join('; '));
  await page.context().close();
}

// 7. States. A draft: the + says Continue, carries the dot and says so to a screen reader.
page = await open({ width: 390, height: 844, draft: true });
check('a draft: the + word is "Continue"', /^continue$/i.test((await page.locator('.bottom-nav-plus-label').innerText()).trim()));
check('a draft: the dot is on the disc', (await page.locator('.bottom-nav-plus-disc .bottom-nav-draft').count()) === 1);
check('a draft: the link says a plan is in progress', /in progress/i.test(await page.locator('.bottom-nav-plus').innerText()));
await page.screenshot({ path: 'shots/bottom-nav-draft.png' });
await page.context().close();

// Reduced motion: the capsule does not slide and the ripple does not run.
page = await open({ width: 390, height: 844, reducedMotion: 'reduce' });
await page.locator('.bottom-nav [data-nav="trips"]').click({ timeout: 60000 });
await page.waitForTimeout(600);
const still = await page.evaluate(() => getComputedStyle(document.querySelector('.bottom-nav-ind')).transitionDuration);
check('reduced motion: the capsule has no transition', still.split(',').every((d) => parseFloat(d) <= 0.001), still);
await page.locator('.bottom-nav [data-nav="plan"]').click({ timeout: 60000 });
await page.waitForTimeout(300);
const rip = await page.evaluate(() => { const cs = getComputedStyle(document.querySelector('.bottom-nav-rip')); return `${cs.animationName} ${cs.animationDuration}`; });
check('reduced motion: no ripple animation', /^none /.test(rip) || parseFloat(rip.split(' ')[1]) <= 0.001, rip);
await page.context().close();

// The keyboard: the class hides the bar and gives its room back, at 820 too.
page = await open({ width: 820, height: 1180 });
await page.evaluate(() => document.documentElement.classList.add('kbd-open'));
const kbd = await page.evaluate(() => getComputedStyle(document.querySelector('.bottom-nav')).display);
check('820: kbd-open hides the dock', kbd === 'none', kbd);
await page.context().close();

// Explore's map: the List pill stands clear of the raised + (it touched it, 0 px).
for (const [w, h] of [[390, 844], [820, 1180]]) {
  page = await open({ width: w, height: h, query: '?tab=map&xw=map' });
  const pill = page.locator('.xmap-listpill').first();
  if (await pill.isVisible().catch(() => false)) {
    const gap = await page.evaluate(() => {
      const p = document.querySelector('.xmap-listpill').getBoundingClientRect();
      const d = document.querySelector('.bottom-nav-plus-disc').getBoundingClientRect();
      const side = p.right <= d.left || p.left >= d.right;
      return side ? 99 : Math.round(d.top - p.bottom);
    });
    check(`${w}: the map's List pill is 8 px or more above the +`, gap >= 8, `${gap} px`);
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

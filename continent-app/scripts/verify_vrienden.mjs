/**
 * Vrienden proof (G16, decision 0017). For each ?friendsmock variant, width
 * and language it opens Vrienden straight from the address and checks, in
 * the panel: no page error, no horizontal overflow, no clipped visible text,
 * every target at least 44 px, every photo sharp (the chosen file at least
 * its drawn width times the device pixel ratio, at a 2x screen), every photo
 * on a row of cards at one top and one height, at most one saffron mark, an
 * h1, axe serious and critical 0, layout shift under 0.05, and that nothing
 * animates at the first paint (a deep link shows end states).
 *
 * Version 3 (one timeline) adds, on the home variants: one sticky element at
 * most below 1100 px, the status line exists, no .vr-me-door and no "Vraag
 * om mee te gaan" on the home, every moment's photo at its token height
 * (K1, checkpoint E), the large faces over their photo's foot, and from
 * 1024 px no empty column and no void in the right pane. The example variant opens ?friendsmock=empty, presses "Bekijk een
 * voorbeeld", checks the example bar shows, and that nothing is written to
 * storage and no request but a GET for a file goes out from then on.
 *
 * Needs a build with VITE_E2E_SEAMS=1 served with the data:
 *   node scripts/verify_vrienden.mjs --port 5853 [--widths 360,390] [--variants rich,vote]
 *     [--langs nl,en] [--out <dir>] [--shots]
 * --shots saves <variant>-<lang>-<w>.png at 390 and 1440 (and every failure).
 * Exit code 1 on any failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const PORT = arg('port', '5853');
const WIDTHS = arg('widths', '360,390,820,1180,1440').split(',').map(Number);
const LANGS = arg('langs', 'nl,en,de,fr,es,it').split(',');
const OUT = path.resolve(arg('out', 'verify-vrienden'));
const SHOTS = process.argv.includes('--shots');
const CONC = Number(arg('conc', '3'));
fs.mkdirSync(OUT, { recursive: true });

const VARIANTS = {
  rich: '?tab=together&friendsmock',
  one: '?tab=together&friendsmock=one',
  empty: '?tab=together&friendsmock=empty',
  example: '?tab=together&friendsmock=empty',
  many: '?tab=together&friendsmock=many',
  invite: '?tab=together&friendsmock&tv=invite',
  guest: '?tab=together&friendsmock=guest#friend=sam_m',
  signedout: '?tab=together&friendsmock=guest',
  loading: '?tab=together&friendsmock=loading',
  me: '?tab=together&friendsmock&tv=me&badgemock=some',
  // C6: a friend link lands on Add with the person found (mockFind knows mia_k).
  add: '?tab=together&friendsmock&tv=add#friend=mia_k',
  // C7: a friend's page (friends-friend.png).
  friend: '?tab=together&friendsmock&tv=friend&tg=u-sam',
  // C8: Settle up of a group with no trip (friends-settle-you-owe.png,
  // friends-settle-you-are-owed.png); settled has every payment marked.
  settle: '?tab=together&friendsmock&tv=settle&tg=g-summer',
  owed: '?tab=together&friendsmock=owed&tv=settle&tg=g-summer',
  settled: '?tab=together&friendsmock=settled&tv=settle&tg=g-summer',
  // C9 (friends-circle-1-who.png): Who as the app has it (078 only), and
  // circle080 with migration 080 answering the probe as applied.
  circle: '?tab=together&friendsmock=circle&tv=circle&tg=c-unif',
  circle080: '?tab=together&friendsmock=circle080&tv=circle&tg=c-unif',
  // C9: the invitation (Ana asked you into Familie).
  circleinvite: '?tab=together&friendsmock=circleinvite&tv=circle&tg=c-family',
  vote: '?tab=together&friendsmock=circle&tv=circlevote&tg=c-unif',
  // C11 (friends-circle-3-where-a*.png): a tie (your For on Kotor), nobody
  // voted yet, and Where with 080 applied (nothing of 080 is drawn there).
  votetie: '?tab=together&friendsmock=circle-tie&tv=circlevote&tg=c-unif',
  votenew: '?tab=together&friendsmock=circle-new&tv=circlevote&tg=c-unif',
  vote080: '?tab=together&friendsmock=circle080&tv=circlevote&tg=c-unif',
  // Judge 2: Vote by with 080, set by the owner (vote080), read by a member
  // in Ana's circle (votemember080); and Mia asked and out (circle080out).
  votemember080: '?tab=together&friendsmock=circle080&tv=circlevote&tg=c-family',
  circle080out: '?tab=together&friendsmock=circle080out&tv=circle&tg=c-unif',
  // C11b (friends-circle-3-side-by-side.png): Where with "See them side by
  // side" opened (the run taps it); Kotor has no fare from BRU, so its total
  // is "so far" and the totals are not set against each other.
  sbs: '?tab=together&friendsmock=circle&tv=circlevote&tg=c-unif',
  sbs080: '?tab=together&friendsmock=circle080&tv=circlevote&tg=c-unif',
  dates: '?tab=together&friendsmock=circle&tv=circledates&tg=c-unif',
  flights: '?tab=together&friendsmock=circle&tv=circleflights&tg=c-unif',
  // C12 (friends-circle-4-travel.png) with 080 applied: a way and a town each.
  flights080: '?tab=together&friendsmock=circle080&tv=circleflights&tg=c-unif',
  pick: '?tab=together&friendsmock=circle&tv=circlepick&tg=c-unif',
  // C13 (friends-circle-5-decided.png): the run taps Make the trip; Costs,
  // shared shows only with 080 (decided080), never as a dead button.
  decided: '?tab=together&friendsmock=circle&tv=circlepick&tg=c-unif',
  decided080: '?tab=together&friendsmock=circle080&tv=circlepick&tg=c-unif',
  // Owner's answer 11 (2026-12-04), with 081 applied (circle081): Make the trip, then a
  // reload on Who opens on Decided; and leaving Ana's circle from its "..." with the undo line.
  decided081: '?tab=together&friendsmock=circle081&tv=circlepick&tg=c-unif',
  leave081: '?tab=together&friendsmock=circle081&tv=circle&tg=c-family',
  // Fable judge of Friends: the states a pinned bar covered. figure opens a place's price lines (the run taps
  // the figure); settledel deletes a cost (the dark undo line). 'owed' presses Mark as paid at its end.
  figure: '?tab=together&friendsmock=circle&tv=circlevote&tg=c-unif',
  settledel: '?tab=together&friendsmock&tv=settle&tg=g-summer',
  newcircle: '?tab=together&friendsmock&tv=newcircle',
  // K1 decision 2: a group trip in the route line (Zuid 2027; GR 5 invites you).
  groupwho: '?tab=together&friendsmock&tv=group&tg=g-summer',
  groupinvite: '?tab=together&friendsmock&tv=group&tg=g-autumn',
  groupwhen: '?tab=together&friendsmock&tv=groupwhen&tg=g-summer',
  groupwhere: '?tab=together&friendsmock&tv=groupwhere&tg=g-summer',
  groupdone: '?tab=together&friendsmock&tv=groupdone&tg=g-summer',
};
const PICK = arg('variants', Object.keys(VARIANTS).join(',')).split(',');
const HOME = new Set(['rich', 'one', 'empty', 'example', 'many', 'invite']);
const LOCALE = { nl: 'nl-NL', en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT' };

async function open(browser, v, w, lang) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, deviceScaleFactor: 2, locale: LOCALE[lang] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((lg) => {
    localStorage.setItem('continent.homeSeen.v1', '1');
    localStorage.setItem('continent.lang.v1', lg);
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
      .observe({ type: 'layout-shift', buffered: true });
  }, lang);
  // Dutch never shows an English place name, not even for a moment (judge 3
  // fix 1): the page is read every 100 ms for its first 4 s.
  if (lang === 'nl') {
    await page.addInitScript(() => {
      window.__englishSeen = [];
      const t0 = performance.now();
      const id = setInterval(() => {
        const p = document.querySelector('.tg-panel');
        const m = p && p.innerText.match(/\b(Lisbon|Ghent|Seville|Naples|Florence)\b/);
        if (m) window.__englishSeen.push(`${m[1]} at ${Math.round(performance.now() - t0)} ms`);
        if (performance.now() - t0 > 4000) clearInterval(id);
      }, 100);
    });
  }
  await page.goto(`http://127.0.0.1:${PORT}/${VARIANTS[v]}`, { waitUntil: 'domcontentloaded' });
  await page.locator('.vr-panel, .tg-panel').first().waitFor({ timeout: 25000 });
  // First paint: no figure may be animating now.
  const firstAnims = await page.evaluate(() => {
    const p = document.querySelector('.tg-panel');
    return document.getAnimations().filter((a) => a.effect?.target && p?.contains(a.effect.target) && a.playState === 'running')
      .map((a) => `${a.animationName || a.constructor.name} on ${String(a.effect.target.className).split(' ')[0]}`);
  });
  await page.waitForTimeout(1800);
  if (v === 'sbs' || v === 'sbs080') {
    await page.locator('.fr-sbs-open').click();
    await page.locator('.fr-sbs .tff-cmp-pc').first().waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
  }
  if (v === 'figure') {
    await page.locator('.fr-fig').first().click();
    await page.locator('.fr-dtl').first().waitFor({ timeout: 5000 });
    await page.waitForTimeout(900);
  }
  if (v === 'settledel') {
    await page.locator('.fr-rcp [data-cost]').first().click();
    await page.locator('[data-testid="cst-delete"]').first().click();
    await page.locator('[data-fr="dline"]').first().waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
  }
  if (v === 'decided' || v === 'decided080' || v === 'decided081') {
    await page.locator('.fr-make').click();
    await page.locator('.fr-dec').waitFor({ timeout: 5000 });
    await page.waitForTimeout(900);
  }
  let sent = null;
  if (v === 'example') {
    // From the press on, every storage write and every request but a GET
    // for a file counts as something the example saved or sent.
    sent = [];
    await page.evaluate(() => {
      window.__writes = [];
      for (const st of [localStorage, sessionStorage]) {
        const set = st.setItem.bind(st);
        st.setItem = (k, val) => { window.__writes.push(k); return set(k, val); };
      }
    });
    page.on('request', (r) => {
      const u = r.url();
      if (r.method() !== 'GET' || /supabase|\/functions\/|\/api\//.test(u)) sent.push(`${r.method()} ${u.slice(0, 80)}`);
    });
    await page.locator('.fr-first [data-foot="quiet"]').first().click();
    await page.locator('.mt-exbar').waitFor({ timeout: 5000 });
    await page.waitForTimeout(1500);
    // Judge v3-1 fix 9: the example moves on this page only. Aanvaard ticks,
    // the row leaves and the count drops; Verbergen hides the overlap and
    // Toon dagen brings it back; all with no write and no request (above).
    const count = async () => Number((await page.locator('.fr-count').first().textContent().catch(() => '0')) || 0);
    const c0 = await count();
    // K1 (checkpoint E): the answer is the card's small button; it shows
    // its done word, then the card folds.
    await page.locator('.fr-wait .fr-req-acts .fr-mini').first().click();
    await page.waitForTimeout(1400);
    const c1 = await count();
    if (c1 !== c0 - 1) sent.push(`example Aanvaard: count ${c0} then ${c1}`);
    // K1 (checkpoint E): Hide is in the photo's "..." menu; the friend's
    // trip offers the days back.
    await page.locator('.fr-meet .fr-meet-more').first().click();
    await page.locator('[role="menuitem"]').first().click();
    await page.waitForTimeout(400);
    if (await page.locator('.fr-meet').count()) sent.push('example Hide: the overlap stayed');
    await page.locator('[data-fr="show"]').first().click();
    await page.waitForTimeout(400);
    if (!(await page.locator('.fr-meet').count())) sent.push('example Show the days: the overlap did not come back');
    await page.evaluate(() => { document.scrollingElement.scrollTop = 0; document.querySelector('.tg-panel').scrollTop = 0; });
    await page.waitForTimeout(400);
  }
  return { ctx, page, errors, firstAnims, sent };
}

/* Version 3 rules on the home (see the header). */
async function timelineRules(page, v) {
  return page.evaluate((variant) => {
    const root = document.querySelector('.tg-panel');
    const out = [];
    const wide = window.innerWidth >= 1100;
    // From 768 px the months are a grid with the plate above each card.
    const grid = window.innerWidth >= 768;
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    if (!wide) {
      const sticky = [...root.querySelectorAll('*')].filter((el) => getComputedStyle(el).position === 'sticky' && vis(el));
      if (sticky.length > 1) out.push(`sticky ${sticky.length}: ${sticky.map((el) => String(el.className).split(' ')[0]).join(',')}`);
    }
    // K1 (checkpoint E): the status is the count beside "Waiting for you",
    // or with nothing waiting the one line under the strip.
    if (!root.querySelector('[data-fr="status"][role="status"]')) out.push('no status line');
    if (root.querySelector('.vr-me-door')) out.push('.vr-me-door present');
    if (/Vraag om mee te gaan/.test(root.innerText) || root.querySelector('.vr-go-ask')) out.push('Vraag om mee te gaan on the home');
    // K1 (checkpoint E): every moment's photo at its token height (the days
    // together 290, 250 from 1024 px; a later moment 180, 130 from 1024 px).
    const tok = (n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n));
    const desk = window.innerWidth >= 1024;
    for (const ph of [...root.querySelectorAll('.fr-m-ph')].filter(vis)) {
      const want = ph.closest('.fr-meet') ? tok(desk ? '--fr-meet-photo-h-wide' : '--fr-meet-photo-h') : tok(desk ? '--fr-later-photo-h-wide' : '--fr-later-photo-h');
      const h = ph.getBoundingClientRect().height;
      if (Math.abs(h - want) > 1) out.push(`photo ${Math.round(h)} px high, not ${want}`);
    }
    // The large faces sit over their photo's foot (they took the date plates' place).
    for (const card of root.querySelectorAll('.fr-meet, .fr-later.has-face')) {
      const ph = card.querySelector('.fr-m-ph');
      const duo = card.querySelector('.fr-duo');
      if (!ph || !duo || !vis(duo)) continue;
      const p = ph.getBoundingClientRect();
      const d = duo.getBoundingClientRect();
      if (!(d.top < p.bottom && d.bottom > p.bottom)) out.push(`faces ${Math.round(d.top)} to ${Math.round(d.bottom)} off the photo's foot ${Math.round(p.bottom)}`);
    }
    // Judge v3-1 fix 2: from 1024 px no column of the right pane stands
    // empty, and no void over 200 px between two cards in one column.
    if (desk) {
      const cols = [...root.querySelectorAll('.fr-cols > .fr-col')].filter(vis);
      for (const c of cols) if (!c.querySelector('.fr-mo, .fr-gc')) out.push('an empty column in the right pane');
      for (const c of cols) {
        const items = [...c.querySelectorAll('.fr-mo, .fr-groups-sec')].filter(vis).map((el) => el.getBoundingClientRect()).sort((a, b) => a.top - b.top);
        for (let i = 1; i < items.length; i += 1) if (items[i].top - items[i - 1].bottom > 200) out.push(`void ${Math.round(items[i].top - items[i - 1].bottom)} px in a column`);
      }
      // Judge friends 1, fixes 1 to 3: Groups starts on the first screen
      // beside the days together, the month chips float with no box, and no
      // face in the strip runs past its pane.
      const gs = root.querySelector('.fr-cols.has-now .fr-groups-sec');
      if (gs && vis(gs) && gs.getBoundingClientRect().top > window.innerHeight) out.push(`Groups below the first screen (${Math.round(gs.getBoundingClientRect().top)})`);
      const chips = root.querySelector('.fr-chips');
      if (chips && vis(chips) && getComputedStyle(chips).backgroundColor !== 'rgba(0, 0, 0, 0)') out.push('month chips on a box');
      const strip = root.querySelector('.fr-strip');
      if (strip && vis(strip)) {
        const s = strip.getBoundingClientRect();
        for (const li of strip.querySelectorAll('li')) if (li.getBoundingClientRect().right > s.right + 1) out.push('a face cut at the strip\'s edge');
      }
    }
    // Judge friends 1, fixes 4 and 5: a lone group is not half a row; the
    // ribbon bars carry no outline.
    const lone = root.querySelector('.fr-groups > li:only-child');
    if (lone && vis(lone)) {
      const g = lone.parentElement.getBoundingClientRect();
      const r = lone.getBoundingClientRect();
      if (Math.abs((r.left + r.right) / 2 - (g.left + g.right) / 2) > 2) out.push('a lone group off the row\'s middle');
    }
    for (const bar of root.querySelectorAll('.fr-rib-bar')) if (getComputedStyle(bar).boxShadow !== 'none') { out.push('a ribbon bar with an outline'); break; }
    if (grid) {
      for (const grid of [root.querySelector('.fr-mo-l')]) {
        if (!grid || getComputedStyle(grid).display !== 'grid' || getComputedStyle(grid).gridTemplateColumns.split(' ').length < 2) continue;
        const g = grid.getBoundingClientRect();
        const widths = getComputedStyle(grid).gridTemplateColumns.split(' ').map(parseFloat);
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        const xs = [];
        widths.reduce((x, w) => { xs.push(x + w / 2); return x + w + gap; }, g.left);
        const items = [...grid.querySelectorAll(':scope > .fr-mo')].filter(vis).map((li) => li.getBoundingClientRect());
        const tops = [...new Set(items.map((r) => Math.round(r.top)))].sort((a, b) => a - b);
        const rowTops = tops.filter((t, i) => i === 0 || t - tops[i - 1] > 4);
        // Every row, the last one too (judge v3-2 fix 1): a short last row's
        // cards span the free columns.
        for (const t of rowTops) {
          for (const x of xs) {
            if (!items.some((r) => r.left <= x && r.right >= x && r.top <= t + 5 && r.bottom >= t + 5)) out.push(`hole at row ${Math.round(t - g.top)} column ${xs.indexOf(x) + 1}`);
          }
        }
        for (const x of xs) {
          const col = items.filter((r) => r.left <= x && r.right >= x).sort((a, b) => a.top - b.top);
          for (let i = 1; i < col.length; i += 1) if (col[i].top - col[i - 1].bottom > 200) out.push(`void ${Math.round(col[i].top - col[i - 1].bottom)} px in column ${xs.indexOf(x) + 1}`);
        }
      }
    }
    // Judge v3-2 fix 5: in a grid row the card titles share one top.
    if (grid) {
      const rows = new Map();
      for (const li of root.querySelectorAll('.fr-mo-l > .fr-mo:not(.is-more)')) {
        if (!vis(li)) continue;
        const tt = li.querySelector('.fr-m-tt');
        if (!tt) continue;
        const k = Math.round(li.getBoundingClientRect().top);
        if (!rows.has(k)) rows.set(k, []);
        rows.get(k).push(Math.round(tt.getBoundingClientRect().top));
      }
      // The days together's taller photo is by design: its row is skipped.
      const wideTop = [...root.querySelectorAll('.fr-mo:has(.fr-meet)')].filter(vis).map((li) => Math.round(li.getBoundingClientRect().top));
      for (const [k, tops] of rows) if (!wideTop.includes(k) && Math.max(...tops) - Math.min(...tops) > 1) out.push(`titles in a row at ${tops.join(',')}`);
    }
    // Judge v3-2 fix 3: every waiting card's picture holds a photo or one
    // face, never a bare slab (K1: a face stands in its tinted shape, the
    // picture's --fr-req-blob, and nothing else).
    const blob = getComputedStyle(document.documentElement).getPropertyValue('--fr-req-blob').trim();
    const rgbOf = (hex) => { const n = parseInt(hex.replace('#', ''), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
    for (const ph of root.querySelectorAll('.fr-wait .fr-req-pic')) {
      if (!vis(ph)) continue;
      const faces = [...ph.querySelectorAll('.fr-face')].filter((f) => !f.classList.contains('fr-req-corner')).length;
      if (!ph.querySelector('img') && faces !== 1) out.push(`waiting picture with ${faces} faces and no photo`);
      const bg = getComputedStyle(ph).backgroundColor;
      if (!ph.querySelector('img') && bg !== 'rgba(0, 0, 0, 0)' && bg !== rgbOf(blob)) out.push(`waiting face on a slab (${bg})`);
    }
    // Judge v3-3: a month head never touches the Nu band; where the two share
    // a column it sits at least 16 px below the band's end.
    const nu = root.querySelector('.fr-wait');
    if (nu && vis(nu)) {
      const n = nu.getBoundingClientRect();
      for (const mh of root.querySelectorAll('.fr-main .fr-label-h')) {
        if (!vis(mh)) continue;
        const r = mh.getBoundingClientRect();
        if (r.left < n.right && r.right > n.left && r.top < n.bottom + 16 && r.bottom > n.top - 16) out.push(`month head ${Math.round(r.top - n.bottom)} px from the Nu band`);
      }
    }
    // Judge v3-1 fix 8: the count on the Friends place (the dock's badge
    // below 1024 px, the header's from there) is the status line's count.
    if (variant !== 'example') {
      const door = [...document.querySelectorAll('.bottom-nav-badge, .nav-badge')].find((e) => e.getClientRects().length)?.textContent.trim() || '0';
      const ct = root.querySelector('.fr-count')?.textContent.trim() || '0';
      if (door !== '9+' && door !== ct) out.push(`door count ${door} but status ${ct}`);
    }
    // Judge v3-1 fix 1: with nobody, no face but yours and no next trip; with
    // one friend, only that friend (Sam Martens, SM; one initial on Friends' own faces).
    const allowed = { empty: [], one: ['SM', 'S'] }[variant];
    if (allowed) {
      const faces = [...root.querySelectorAll('.frn-face, .fr-face')].filter((f) => vis(f) && !f.classList.contains('tg-tone-you') && !f.classList.contains('fr-tone-you'))
        .map((f) => f.textContent.trim()).filter((x) => x && !allowed.includes(x));
      if (faces.length) out.push(`faces of people who are not friends: ${[...new Set(faces)].join(',')}`);
      if (variant === 'empty' && root.querySelector('.fr-status-r')) out.push('status names a next trip with no friends');
    }
    return out;
  }, v);
}

const SAFFRON = 'rgb(242, 179, 61)';

async function inspect(page) {
  return page.evaluate((saffron) => {
    const root = document.querySelector('.tg-panel');
    const out = { overflow: 0, clipped: [], small: [], blurry: [], saffron: 0, h1: 0 };
    const d = document.documentElement;
    out.overflow = Math.max(d.scrollWidth - d.clientWidth, root ? root.scrollWidth - root.clientWidth : 0);
    const scope = [root, document.querySelector('.fr-inv')].filter(Boolean);
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const all = scope.flatMap((r) => [r, ...r.querySelectorAll('*')]);
    out.h1 = all.filter((el) => el.tagName === 'H1' && vis(el)).length;
    const scrollers = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX)) return true; } return false; };
    let bestSeen = false;
    for (const el of all) {
      if (!vis(el)) continue;
      const s = getComputedStyle(el);
      // Clipped text: an element that cuts its own text (ellipsis or hidden).
      if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        && (s.overflow === 'hidden' || s.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1
        && !el.closest('.sr-only, .vr-live')) {
        out.clipped.push(`${el.className || el.tagName}: ${el.textContent.trim().slice(0, 30)}`);
      }
      const tag = el.tagName;
      if ((tag === 'BUTTON' || (tag === 'A' && el.hasAttribute('href')) || tag === 'SELECT' || (tag === 'INPUT' && el.type !== 'hidden'))
        && !el.closest('.tg-qr')) {
        const r = el.getBoundingClientRect();
        if ((r.width < 43.5 || r.height < 43.5) && !scrollers(el)) out.small.push(`${tag}.${String(el.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)} ${el.textContent.trim().slice(0, 20)}`);
        else if (r.width < 43.5 || r.height < 43.5) out.small.push(`${tag}.${String(el.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      const isSaffron = [s.borderTopColor, s.backgroundColor, s.color, s.outlineColor].includes(saffron)
        && (s.borderTopWidth !== '0px' || s.backgroundColor === saffron || s.color === saffron);
      if (isSaffron) {
        if (el.classList.contains('vr-best')) { if (!bestSeen) { bestSeen = true; out.saffron += 1; } } else out.saffron += 1;
      }
    }
    return out;
  }, SAFFRON);
}

/* The photo rule (judge 1 fix 5): the file the browser chose is at least
 * the drawn width times the device pixel ratio (the run is at 2x). It was 1.5
 * times; a 2x screen needs every pixel. An <img> with a w-descriptor srcset reports a
 * density-corrected naturalWidth, so the chosen file is loaded again on its
 * own to read its real pixels. */
async function sharpness(page) {
  // Every card photo is lazy: scroll the whole page through first so each one
  // loads, then a card photo that did not load is a failure too (judge v3-1
  // fix 4). The probe reads the real file; an img's naturalWidth is density
  // corrected and only repeats the sizes width.
  await page.evaluate(async () => {
    const scrollers = [document.scrollingElement, ...document.querySelectorAll('.tg-panel, .tg-panel *')]
      .filter((el) => el && el.scrollHeight > el.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowY) || el === document.scrollingElement);
    for (const el of scrollers) {
      for (let y = 0; y <= el.scrollHeight; y += 500) { el.scrollTop = y; await new Promise((r) => setTimeout(r, 60)); }
      el.scrollTop = 0;
    }
  });
  // Photos come from remote hosts: wait for each one (up to 12 s) rather
  // than a fixed pause, so a busy machine does not read as a missing photo.
  await page.waitForFunction(() => [...document.querySelectorAll('.tg-panel .fr-m-ph img')]
    .every((el) => !el.getBoundingClientRect().width || (el.complete && el.naturalWidth)), null, { timeout: 12000 }).catch(() => {});
  return page.evaluate(async () => {
    const root = document.querySelector('.tg-panel');
    const out = [];
    for (const el of root?.querySelectorAll('.fr-m-ph img') || []) {
      if (el.getBoundingClientRect().width > 0 && !(el.complete && el.naturalWidth)) out.push(`not loaded ${(el.currentSrc || el.src).split('/').pop().slice(0, 30)}`);
    }
    const imgs = [...(root?.querySelectorAll('img') || [])].filter((el) => el.complete && el.currentSrc && el.getBoundingClientRect().width > 0);
    await Promise.all(imgs.map((el) => new Promise((done) => {
      const probe = new Image();
      probe.onload = () => {
        const w = el.getBoundingClientRect().width;
        const dpr = window.devicePixelRatio || 1;
        if (probe.naturalWidth < w * dpr - 1) out.push(`${probe.naturalWidth}<${Math.round(w)}x${dpr} ${el.currentSrc.split('/').pop().slice(0, 40)}`);
        done();
      };
      probe.onerror = () => done();
      probe.src = el.currentSrc;
    })));
    return out;
  });
}

/* Photo rows (judge 1 fix 6): in the rail, the friend grid and the kring
 * rail, every photo box on one row of cards has the same top and the same
 * height (1 px or less), whatever the photo inside it is. */
async function photoRows(page) {
  return page.evaluate(() => {
    const out = [];
    // K1: a list of moments set as a grid (the days together are left out).
    const groups = [['.fr-mo-l', '.fr-mo:not(:has(.fr-meet))', '.fr-m-ph']];
    for (const [wrap, card, ph] of groups) {
      for (const w of document.querySelectorAll(`.tg-panel ${wrap}`)) {
        if (getComputedStyle(w).display !== 'grid' || getComputedStyle(w).gridTemplateColumns.split(' ').length < 2) continue;
        const rows = new Map();
        for (const c of w.querySelectorAll(card)) {
          const box = c.querySelector(ph);
          if (!box) continue;
          const cr = c.getBoundingClientRect();
          if (!cr.width) continue;
          const k = Math.round(cr.top / 8);
          const r = box.getBoundingClientRect();
          if (!rows.has(k)) rows.set(k, []);
          // A photo fills its box; a face tile or the ring holds other things.
          // The img, not its picture: the app draws picture as display: contents.
          const pic = box.matches('.vr-ring') ? null : box.querySelector('img, .hero-blank');
          rows.get(k).push({ top: r.top, h: r.height, inner: pic ? pic.getBoundingClientRect().height : r.height });
        }
        for (const row of rows.values()) {
          if (row.length < 2) continue;
          const t0 = row[0].top; const h0 = row[0].h;
          for (const x of row) {
            if (Math.abs(x.top - t0) > 1 || Math.abs(x.h - h0) > 1 || Math.abs(x.inner - x.h) > 1) {
              out.push(`${wrap} top ${Math.round(x.top - t0)} height ${Math.round(x.h - h0)} fill ${Math.round(x.inner - x.h)}`);
            }
          }
        }
      }
    }
    return out;
  });
}

/* K1 (checkpoint E, Friends C5): each state holds what its picture draws. */
async function stateRules(page, v) {
  return page.evaluate((variant) => {
    const out = [];
    const q = (sel) => document.querySelector(sel);
    const n = (sel) => document.querySelectorAll(sel).length;
    // The last open faults, item 6 (friends-fix1-desktop-comp.png): at desktop the
    // faces of the mock (you, three friends, two groups) stand in one row.
    if (variant === 'rich' && innerWidth >= 1280) {
      const tops = new Set([...document.querySelectorAll('.fr-strip li')].filter((e) => e.getClientRects().length > 0).map((e) => Math.round(e.getBoundingClientRect().top)));
      if (tops.size > 1) out.push(`the faces wrap onto ${tops.size} rows`);
    }
    if (variant === 'empty') {
      // The last open faults, item 7 (friends-empty.png): nothing under "See an
      // example" (your own month is on My trips), the people mark filled.
      if ([...document.querySelectorAll('.fr-main, .fr-month, .fr-later-sec')].some((e) => e.getClientRects().length > 0)) out.push('no friends: a month shows under See an example');
      // Friends round 2 (owner 2026-12-10, "the same as Reizen"): the state
      // picture, Invite as the go pill and See an example quiet; "Friends" at
      // the very top with Invite on its row; Invite opens the strip; New is
      // the pinned pill. No example cards on the page itself.
      if (!q('.fr-zero .btn-go') || !q('.fr-zero [data-foot="quiet"]')) out.push('no friends: Invite or See an example missing');
      if (q('.fr-ex')) out.push('no friends: example cards are back on the page');
      // Friends round 3 (K1, comp v6 board A4): Friends and your face with the
      // ring of what friends see on the top row, the Mensen | Groepen tabs under
      // it; New is the first tile of Groepen, no pinned pill.
      if (!q('.fr-head .mte-tp .mte-title') || !q('.fr-head .mte-tp .f3-ring')) out.push('no friends: Friends and your ring not on the top row');
      if (!q('.f3-tabs [role=tab]')) out.push('no friends: no Mensen | Groepen tabs');
      if (q('.f3-home .fr-fab')) out.push('no friends: a pinned New is back (the Groepen tab opens on it)');
      { const t = q('.fr-head .mte-title'); if (t && t.getBoundingClientRect().height > 60) out.push('no friends: the title wraps'); }
    }
    if (variant === 'one' && !q('.fr-quiet .state-screen-line')) out.push('nothing shared: no state line');
    // One way on: New lives on the Groepen tab, not a second pair of rows on the page (audit 2026-12-10, round 3).
    if (variant === 'one' && n('.fr-quiet .btn-go, .fr-quiet a, .fr-quiet button') > 0) out.push('nothing shared: the page repeats New');
    // Round 3: your friends as one block that never scrolls sideways.
    { const ul = q('.fr-strip.f3-grid ul'); if (ul && ul.scrollWidth > ul.clientWidth + 1) out.push('your friends scroll sideways'); }
    if (q('.fr-label .fr-label-n:not(.sr-only)')) out.push('a count after a section label');
    if (variant === 'signedout' || variant === 'guest') {
      if (!q('.vr-out-go.btn-go')) out.push('signed out: no Sign in pill');
      if (!q('.fr-looks .fr-m-img')) out.push('signed out: no photo in What it looks like');
      if (variant === 'guest' && n('.fr-guest-steps li') !== 3) out.push('held link: not three steps');
      if (variant === 'signedout' && q('.fr-guest')) out.push('signed out with no link shows the invitation');
    }
    if (variant === 'loading' && !q('.fr-skel[role="status"] .fr-skel-photo')) out.push('loading: no shapes');
    if (variant === 'invite') {
      if (!q('.fr-inv .fr-inv-qr svg, .fr-inv .fr-inv-qr img, .fr-inv .fr-inv-qr canvas')) out.push('invite: no QR code at once');
      if (!q('.fr-inv .btn-go') || n('.fr-inv .fr-inv-pill') !== 2) out.push('invite: Share my link, Copy link or Find by username missing');
    }
    // C6: Add a friend and You (friends-add-friend.png, friends-you.png).
    if (variant === 'add' || variant === 'me') {
      if (n('.fr-see > li') !== 4) out.push(`${variant}: ${n('.fr-see > li')} parts in what friends see, not 4`);
      if (!q('.fr-back')) out.push(`${variant}: no back disc`);
    }
    if (variant === 'add') {
      if (!q('.fr-field input#tg-handle') || !q('.fr-field .frn-look')) out.push('add: the handle pill or its Find disc missing');
      if (!q('.fr-found .fr-face-xl')) out.push('add: the person found is not shown large');
      if (!q('.fr-add-foot .btn-go')) out.push('add: no Send request pill');
      if (!q('.fr-add-foot .fr-quiet-btn')) out.push('add: no Share my link instead');
      if (!q('.fr-add > .fr-tl')) out.push('add: no Change what friends see');
      if (q('.ui-switch')) out.push('add: a switch on Add (they live on You)');
    }
    if (variant === 'me') {
      const sw = [...document.querySelectorAll('.fr-sws [role="switch"]')];
      if (sw.length !== 4) out.push(`me: ${sw.length} switches, not 4`);
      if (sw.some((b) => b.getBoundingClientRect().height < 44)) out.push('me: a switch row under 44 px');
      if (!q('.fr-sws .fr-door-end')) out.push('me: no My trips door (trip by trip)');
      if (!q('.fr-pay input') || !q('.fr-pay .fr-mini')) out.push('me: pay link field or Save missing');
      if (!q('.fr-door-btn[aria-haspopup="dialog"]')) out.push('me: no Milestones row');
      if (q('.vr-stamps')) out.push('me: the rings stand on the page (they open in a sheet)');
    }
    if (variant === 'settle' || variant === 'owed' || variant === 'settled') {
      // The receipt adds up: Together is the sum of the cost lines, and your
      // part minus what you paid (and paid back, plus got back) is what the
      // payment lines say, signed, in cents.
      const c = (el) => Math.round(Number((el?.textContent || '').replace(/[^0-9,.]/g, '').replace(/[.,](?=\d{3})/g, '').replace(',', '.')) * 100);
      const costs = [...document.querySelectorAll('.fr-rcp .fr-rl.is-cost')];
      if (!costs.length) out.push(variant + ': no cost lines on the receipt');
      const tot = c(q('.fr-rcp .fr-rl.is-tot b'));
      if (tot !== costs.reduce((n, el) => n + c(el.querySelector('b')), 0)) out.push(variant + ': Together is not the sum of the lines');
      // Owner, checkpoint F note 11: the sum stands apart from the list, what you
      // paid and your part side by side, and the result under them is the sum's
      // own answer in cents: paid, minus your part, plus paid back, minus got back.
      const term = (k) => { const el = q(`.fr-rcp [data-testid="fr-calc"] [data-term="${k}"]`); return el ? { cents: Number(el.dataset.cents), shown: c(el.querySelector('b')), box: el.getBoundingClientRect() } : null; };
      const paidT = term('paid');
      const partT = term('part');
      if (!paidT || !partT) out.push(variant + ': no sum block with You paid and Your part');
      else {
        if (paidT.shown !== paidT.cents || partT.shown !== partT.cents) out.push(variant + ': the sum prints other figures than it holds');
        if (Math.abs(paidT.box.top - partT.box.top) > 1 || partT.box.left <= paidT.box.right) out.push(variant + ': You paid and Your part do not stand side by side');
        const ops = [...document.querySelectorAll('.fr-rcp .fr-calc-op')].map((el) => el.textContent.trim()).join('');
        if (!/^−.*=$/.test(ops)) out.push(variant + ': no minus and equals in the sum (' + ops + ')');
        const totEl = q('.fr-rcp .fr-rl.is-tot');
        if (!(totEl && totEl.getBoundingClientRect().bottom <= q('.fr-rcp [data-testid="fr-calc"]').getBoundingClientRect().top + 1)) out.push(variant + ': the sum does not stand under the list');
        const net = paidT.cents - partT.cents + (term('sent')?.cents || 0) - (term('got')?.cents || 0);
        const said = [...document.querySelectorAll('.fr-rcp .fr-rcp-pay .cst-sg')].reduce((n, el) => n + (el.dataset.side === 'minus' ? -1 : 1) * c(el.querySelector('.cst-sg-n')), 0);
        if (variant !== 'settled' && net !== said) out.push(variant + ': the result is not the sum\'s answer (' + net + ' vs ' + said + ')');
        if (variant === 'settled' && net !== 0) out.push('settled: the sum does not come to zero (' + net + ')');
      }
      if (!q('.fr-settle-foot .btn-go')) out.push(variant + ': no Add a cost pill');
      if (!q('.fr-back')) out.push(variant + ': no back disc');
      const big = [...document.querySelectorAll('.fr-rcp .fr-rcp-pay .cst-sg')];
      if (variant === 'settle' && !(big.length === 1 && big[0].dataset.side === 'minus' && /owe/.test(big[0].textContent))) out.push('settle: no red owe line with its word');
      if (variant === 'owed' && !(big.length >= 1 && big.every((el) => el.dataset.side === 'plus') && /get back/.test(big[0].textContent))) out.push('owed: no green get back line with its word');
      if (variant !== 'settled' && !q('.fr-rcp-pay .btn-go')) out.push(variant + ': no Mark as paid under the tear');
      if (variant === 'settle' && !q('a.fr-rcp-link[href]')) out.push('settle: no pay link to the payee');
      if (variant === 'settle' && !q('.fr-coin .fr-face-l')) out.push('settle: no faces with the coin');
      if (variant === 'settled') {
        if (big.length || !q('.fr-rcp .is-square')) out.push('settled: not all settled');
        if (!document.querySelectorAll('.fr-rcp-made [data-settled]').length) out.push('settled: no payments made');
      }
    }
    // C9: every circle step has the frame: back disc, name and people count,
    // "...", and the route line of five with the open step marked.
    if (variant === 'circleinvite') {
      if (!q('.fr-join .btn-go') || !q('.fr-join .fr-quiet-btn')) out.push('circleinvite: no I am in pill or Not for me');
      if (!q('.fr-who-p.is-open')) out.push('circleinvite: your face is not open');
      if (q('.fr-nudge-go')) out.push('circleinvite: a Nudge pill before you are in');
    }
    if (variant === 'newcircle') {
      if (!q('.fr-ng .fr-ng-field input') || !q('.fr-ng .fr-back')) out.push('newcircle: no name pill or back disc');
      if (!n('.fr-ng-list .fr-ng-row.is-pick[aria-pressed]')) out.push('newcircle: no friends to tick');
      if (!q('.fr-ng-add input') || !q('.fr-ng-add .fr-ng-plus')) out.push('newcircle: no field for a name not on Viantra');
      if (!q('.fr-ng .btn-go[type="submit"]')) out.push('newcircle: no Create pill');
    }
    // C11: Where. Every place has the same structure; one loud figure with
    // its meaning at it; For and the cross; at most three facts; the tally in
    // words; the voted line counts the faces; the pill or the status says the state.
    if (['vote', 'votetie', 'votenew', 'vote080'].includes(variant)) {
      const places = [...document.querySelectorAll('.fr-place')];
      if (places.length < 2) out.push(`${variant}: ${places.length} places`);
      for (const a of places) {
        const nm = a.querySelector('.fr-place-t b')?.textContent || '?';
        if (!a.querySelector('.fr-fig b') || !/for you/.test(a.querySelector('.fr-fig span')?.textContent || '')) out.push(`${variant}: ${nm} has no figure with its meaning`);
        if (!a.querySelector('.fr-for[aria-pressed]') || !a.querySelector('.fr-against[aria-pressed]')) out.push(`${variant}: ${nm} has no For and cross`);
        if (a.querySelectorAll('.fr-f3 li').length > 3) out.push(`${variant}: ${nm} has more than three facts`);
        const fig = a.querySelector('.fr-fig b').textContent;
        if (/\d/.test(fig) && !/€/.test(fig)) out.push(`${variant}: ${nm} figure without euro`);
        const fo = a.querySelectorAll('.fr-tly-f .fr-face:not(.is-against)').length;
        if (!new RegExp(`^${fo} for`).test(a.querySelector('.fr-tly b')?.textContent || '')) out.push(`${variant}: ${nm} tally words do not match its faces`);
      }
      const voted = n('.fr-voted-f .fr-face:not(.is-open)');
      if (!new RegExp(`^${voted} of 5 voted`).test(q('.fr-voted b')?.textContent || '')) out.push(`${variant}: the voted line does not count its faces (${voted})`);
      const chips = [...document.querySelectorAll('.fr-place-chip')].map((x) => x.textContent);
      const foot = q('.fr-where-foot')?.textContent || '';
      if (/decides/i.test(document.querySelector('.fr-circle').innerText)) out.push(`${variant}: a tie line is drawn (owner NO)`);
      if (variant === 'vote' || variant === 'vote080') {
        if (chips.join() !== 'Leads') out.push(`${variant}: chips ${chips.join()} not one Leads`);
        if (!q('.fr-where-foot .btn-go') || !/^Choose Split, 3 of 5/.test(foot)) out.push(`${variant}: the owner's pill is "${foot}"`);
      }
      if (variant === 'votetie') {
        if (chips.join() !== 'Tied,Tied') out.push(`votetie: chips ${chips.join()}`);
        if (!/^Choose Split/.test(foot)) out.push(`votetie: the owner's pill is "${foot}" (stays Choose, first in rank)`);
      }
      if (variant === 'votenew') {
        if (chips.length) out.push('votenew: a chip with no vote');
        if (q('.fr-where-foot .btn-go') || !/first vote/.test(foot)) out.push(`votenew: the foot is "${foot}", not the waiting status`);
      }
    }
    // Judge 2 item 6: Vote by only with 080; the owner's opens a date, a member's is read only.
    if (['vote', 'votetie', 'votenew', 'vote080', 'votemember080'].includes(variant)) {
      const vb = q('.fr-voteby');
      const with080 = variant.endsWith('080');
      if (!with080 && vb) out.push(`${variant}: Vote by drawn while 080 is not applied`);
      if (with080 && !/^Vote by\s*20 June/.test(vb?.textContent || '')) out.push(`${variant}: Vote by reads "${vb?.textContent || ''}"`);
      if (variant === 'vote080' && !(vb?.matches('button[aria-haspopup="dialog"]'))) out.push('vote080: the owner cannot set Vote by');
      if (variant === 'votemember080' && vb?.matches('button')) out.push('votemember080: a member can set Vote by');
    }
    // Judge 2 item 8: Mia asked and out wears the cross, is not counted in, and is not nudged.
    if (variant === 'circle080out') {
      const mia = [...document.querySelectorAll('.fr-who-p')].find((p) => /Mia/.test(p.textContent));
      if (!mia || !mia.classList.contains('is-out') || !mia.querySelector('.fr-who-mark.is-out svg')) out.push('circle080out: Mia does not wear out');
      if (mia?.querySelector('.fr-who-tap')) out.push('circle080out: Mia can be nudged');
      if (Number(q('.fr-who-ctr b')?.textContent) !== n('.fr-who-p.is-in')) out.push('circle080out: the count is not the faces that are in');
      if (n('.fr-who-p:not(.is-seat)') !== 6) out.push(`circle080out: ${n('.fr-who-p:not(.is-seat)')} faces, not 6`);
    }
    // C11b: side by side is Compare's sheet: two postcards, the tick on the
    // place that leads, every total in euros or Not yet, a "so far" total
    // never set against another, the votes said, the pill back to the vote.
    if (variant === 'sbs' || variant === 'sbs080') {
      const sh = document.querySelector('.fr-sbs');
      if (!sh) out.push(`${variant}: side by side did not open`);
      else {
        const pcs = [...sh.querySelectorAll('.tff-cmp-pc')];
        if (pcs.length !== 2) out.push(`${variant}: ${pcs.length} postcards, not 2`);
        if (sh.querySelectorAll('.tff-cmp-pc.is-on').length !== 1 || !/Split/.test(sh.querySelector('.tff-cmp-pc.is-on')?.textContent || '')) out.push(`${variant}: the tick is not on Split, the place that leads`);
        const totals = pcs.map((p) => p.querySelector('.tff-cmp-total')?.textContent || '');
        if (totals.some((x) => !/€|Not yet/.test(x))) out.push(`${variant}: a total reads ${totals.join(' / ')}`);
        const soFar = totals.some((x) => /so far|Not yet/.test(x));
        if (soFar && sh.querySelector('[data-say="price"]')) out.push(`${variant}: a so far total is set against a whole one`);
        if (soFar && !/not set side by side/.test(sh.querySelector('.tff-cmp-same')?.textContent || '')) out.push(`${variant}: no line says why the totals are not set side by side`);
        if (!/Split has 3 for\./.test(sh.querySelector('[data-say="votes"]')?.textContent || '')) out.push(`${variant}: the votes are not said`);
        if (!sh.querySelector('.tff-cmp-foot .btn-go') || !/Back to the vote/.test(sh.querySelector('.tff-cmp-foot')?.textContent || '')) out.push(`${variant}: no pill back to the vote`);
        if (/decides/i.test(sh.innerText)) out.push(`${variant}: a tie line is drawn (owner NO)`);
        // Judge 2 fix 4: the sheet is as tall as what it says, the dimmed vote above it.
        const sr = sh.getBoundingClientRect();
        const fr = sh.querySelector('.tff-cmp-foot')?.getBoundingClientRect();
        if (innerWidth <= 768 && sr.top < 40) out.push(`${variant}: the sheet fills the screen (top ${Math.round(sr.top)})`);
        if (fr && sr.bottom - fr.bottom > 64) out.push(`${variant}: ${Math.round(sr.bottom - fr.bottom)} px empty under the pill`);
      }
    }
    // C13: Done, the place large and three figures; the euro figure is euros
    // or Not yet; Make the trip is the owner's pill. Decided: the stamp, the
    // place, at most three next steps, Costs only with 080.
    if (variant === 'pick') {
      if (!q('.fr-done-ph .fr-place-t b')) out.push('pick: no place photo with its name');
      if (n('.fr-sum3 > div') !== 3) out.push(`pick: ${n('.fr-sum3 > div')} figures, not 3`);
      const eurFig = q('.fr-sum3 .is-eur b')?.textContent || '';
      if (!/€|Not yet/.test(eurFig)) out.push(`pick: the cost reads "${eurFig}"`);
      if (!q('.fr-done-foot .fr-make.btn-go')) out.push('pick: no Make the trip pill');
      if (n('.fr-sum3-f .fr-face') !== 4) out.push(`pick: ${n('.fr-sum3-f .fr-face')} faces, not the 4 joined`);
    }
    // Judge 2 fix 3: the place name and figures in the picture's bold sans, not the plate face.
    const face = (sel) => { const e = q(sel); return e ? getComputedStyle(e).fontFamily : ''; };
    if ((variant === 'pick' || variant === 'groupdone') && (face('.fr-sum3 b') !== face('.fr-sub-h') || face('.fr-done-ph .fr-place-t b') !== face('.fr-sub-h'))) out.push(`${variant}: the place or the figures are not in the bold sans`);
    if (variant === 'decided' || variant === 'decided080') {
      if (face('.fr-dec-name') !== face('.fr-sub-h')) out.push(`${variant}: the place name is not in the bold sans`);
      // Judge 2 fix 2: the terracotta fills the top; back and the route line stay, in light marks.
      const dec = q('.fr-dec');
      const head = q('.fr-sub-h');
      if (dec && head && getComputedStyle(head).color !== getComputedStyle(dec).color) out.push(`${variant}: the title is not light on the flood`);
      // The flood above the band is the band's ::before (it takes no taps, so it is measured, not hit-tested).
      const reach = dec ? dec.getBoundingClientRect().top - (parseFloat(getComputedStyle(dec, '::before').height) || 0) : Infinity;
      if (dec && !(reach <= (q('.fr-sub')?.getBoundingClientRect().top ?? 0))) out.push(`${variant}: the terracotta does not reach up under the frame`);
      if (!q('.fr-sub .fr-back') || document.querySelectorAll('.fr-route .fr-route-b').length !== 5) out.push(`${variant}: back or the route line is gone`);
    }
    if (variant === 'decided' || variant === 'decided080') {
      if (!q('.fr-dec .fr-dec-stamp') || !/Split/.test(q('.fr-dec-name')?.textContent || '')) out.push(`${variant}: no Decided with the place`);
      const rows = [...document.querySelectorAll('.fr-nx')].map((x) => x.querySelector('.fr-nx-t b')?.textContent || '');
      if (rows.length > 3) out.push(`${variant}: ${rows.length} next steps`);
      const costs = rows.some((r) => /Costs/.test(r));
      if (variant === 'decided' && costs) out.push('decided: Costs, shared drawn while 080 is not applied');
      if (variant === 'decided080' && !costs) out.push('decided080: no Costs, shared with 080');
      if (!rows.some((r) => /Plan the days/.test(r)) || !rows.some((r) => /Book your own/.test(r))) out.push(`${variant}: next steps are ${rows.join(', ')}`);
      if (q('.fr-make')) out.push(`${variant}: Make the trip still drawn`);
    }
    // C12: Travel. One row a joined person; a fare is euros or "Not yet",
    // never a price by train or car (LATER); 080's way chips only with 080.
    if (variant === 'flights' || variant === 'flights080') {
      const rows = [...document.querySelectorAll('.fr-way-row')];
      if (rows.length !== 4) out.push(`${variant}: ${rows.length} rows, not the 4 joined`);
      if (!q('.fr-fan svg path') || !q('.fr-fan-dst')) out.push(`${variant}: no fan to the place`);
      if (!q('.fr-leave')) out.push(`${variant}: no "You leave from"`);
      if (q('.fr-cal select, .fr-best + label select')) out.push(`${variant}: the airport list is still on When`);
      for (const r of rows) {
        const fare = r.querySelector('.fr-way-fare')?.textContent || '';
        const way = r.querySelector('.fr-way-how b')?.textContent || '';
        if (!/€|Not yet/.test(fare)) out.push(`${variant}: a fare reads "${fare}"`);
        if (/Train|Car/.test(way) && /€/.test(fare)) out.push(`${variant}: a price by ${way}`);
      }
      if (variant === 'flights') {
        if (q('.fr-yourway')) out.push('flights: Your way drawn while 080 is not applied');
        if (rows.some((r) => !/Plane/.test(r.querySelector('.fr-way-how b')?.textContent || ''))) out.push('flights: a way other than plane without 080');
      } else {
        if (n('.fr-way-chip') !== 4) out.push(`flights080: ${n('.fr-way-chip')} way chips`);
        if (!rows.some((r) => /Car/.test(r.innerText) && /Not yet/.test(r.innerText))) out.push('flights080: no car row with Not yet');
        if (!rows.some((r) => /Eindhoven/.test(r.innerText))) out.push('flights080: no start town');
      }
    }
    if (['circle', 'circle080', 'circle080out', 'circleinvite', 'vote', 'votetie', 'votenew', 'vote080', 'dates', 'flights', 'flights080', 'pick', 'decided', 'decided080'].includes(variant)) {
      if (!q('.fr-circle .fr-back') || !q('.fr-circle .fr-sub-l') || !q('.fr-circle .fr-sub .fr-disc[aria-haspopup="menu"]')) out.push(`${variant}: the head (back, people count, "...") is not whole`);
      if (n('.fr-route li') !== 5 || n('.fr-route [aria-current="step"]') !== 1) out.push(`${variant}: not five steps with one open`);
      if (q('.vr-steps3, .vr-kside')) out.push(`${variant}: the old step tiles are still drawn`);
    }
    // K1 decision 2: a group trip walks the same route line in four steps
    // (Who, When, Where, Done), every call kept: the votes, My limit, Add
    // dates, Add a place, Book for n, Plan it and the shared costs.
    if (variant.startsWith('group')) {
      if (!q('.fr-gtrip .fr-back') || !q('.fr-gtrip .fr-sub-l')) out.push(`${variant}: the head (back, people count) is not whole`);
      if (n('.fr-route li') !== 4 || n('.fr-route [aria-current="step"]') !== 1) out.push(`${variant}: not four steps with one open`);
      if (q('.tg-opt, .tg-poll, .tg-fit, .tg-fitbar, .tg-wr')) out.push(`${variant}: the old group page is still drawn`);
      if (variant === 'groupwho') {
        if (n('.fr-who-p:not(.is-seat)') !== 3 || n('.fr-who-p.is-in') !== 3) out.push(`groupwho: ${n('.fr-who-p:not(.is-seat)')} faces, ${n('.fr-who-p.is-in')} in`);
        // 083: the fixtures hold one named seat each, a dashed face on the ring.
        if (n('.fr-who-p.is-seat .fr-seat-face') !== 1) out.push('groupwho: the named seat is not on the ring');
        const facts = [...document.querySelectorAll('.fr-fact b')].map((x) => x.textContent);
        if (facts.length !== 2 || !facts.every((f) => /€|Set|of/.test(f))) out.push(`groupwho: the facts read ${facts.join(', ')}`);
        if (!q('.fr-fact.is-btn[aria-haspopup="dialog"]')) out.push('groupwho: My limit does not open its field');
      }
      if (variant === 'groupinvite' && (!q('.fr-join .btn-go') || !q('.fr-join .fr-quiet-btn'))) out.push('groupinvite: no I am in pill with Not for me');
      if (variant === 'groupwhen') {
        if (n('.fr-gopt[aria-pressed]') !== 3) out.push(`groupwhen: ${n('.fr-gopt[aria-pressed]')} date options, not 3`);
        if (!q('.fr-where-acts .fr-quiet-pill')) out.push('groupwhen: no Add dates');
      }
      if (variant === 'groupwhere') {
        if (n('.fr-place .fr-for[aria-pressed]') !== 3) out.push(`groupwhere: ${n('.fr-place .fr-for')} votes, not 3`);
        if (n('.fr-place .fr-place-img') !== 3) out.push('groupwhere: a place without its photo');
        for (const f of document.querySelectorAll('.fr-place .fr-fig b')) if (!/€|Not yet/.test(f.textContent)) out.push(`groupwhere: a figure reads "${f.textContent}"`);
        if (!q('.fr-where-acts .fr-quiet-pill[aria-haspopup="dialog"]')) out.push('groupwhere: no Add a place');
      }
      if (variant === 'groupdone') {
        if (!q('.fr-done-ph .fr-place-t b') || n('.fr-sum3 > div') !== 3) out.push('groupdone: no place with its three figures');
        if (!q('.fr-gbook.btn-go')) out.push('groupdone: no Book for n pill');
        if (!q('.fr-nx')) out.push('groupdone: no Plan it row');
        if (!/€|Not yet/.test(q('.fr-sum3 .is-eur b')?.textContent || '')) out.push('groupdone: the figure is not euros or Not yet');
      }
    }
    if (variant === 'circle' || variant === 'circle080') {
      const people = n('.fr-who-p:not(.is-seat)');
      const ins = n('.fr-who-p.is-in');
      if (people !== 5) out.push(`${variant}: ${people} faces on the ring, not 5`);
      if (Number(q('.fr-who-ctr b')?.textContent) !== ins) out.push(`${variant}: the count is not the faces that are in (${ins})`);
      if (!q('.fr-nudge-go.btn-go')) out.push(`${variant}: no Nudge pill for the one not in yet`);
      if (/tie|decides/i.test(document.querySelector('.fr-circle').innerText)) out.push(`${variant}: a tie line is drawn (owner NO)`);
      if (variant === 'circle') {
        // Without 080: joined and invited only, nothing of 080 drawn.
        if (q('.fr-facts, .fr-who-mark.is-maybe, .fr-who-mark.is-out, .fr-youin .fr-tl')) out.push('circle: an 080 part is drawn while 080 is not applied');
        if (n('.fr-who-p.is-open') !== 1) out.push('circle: the invited face is not open');
      } else {
        if (n('.fr-facts .fr-fact') !== 2) out.push(`circle080: ${n('.fr-facts .fr-fact')} facts, not Reply by and My limit`);
        if (!q('.fr-who-p.is-maybe .fr-who-mark.is-maybe')) out.push('circle080: no maybe mark');
        if (!q('.fr-youin .fr-tl[aria-haspopup="menu"]')) out.push('circle080: no Change on your answer');
      }
    }
    if (variant === 'friend') {
      if (!q('.fr-fhero .fr-face-xl') || !q('.fr-fhero h1')) out.push('friend: no large face or name');
      if (!q('.fr-invite-go.btn-go')) out.push('friend: no Invite to a trip pill');
      if (!q('.fr-fmap svg path.is-both')) out.push('friend: the map draws no country you both know');
      if (n('.fr-fmap-leg li') !== 3) out.push('friend: the map has not three counts');
      if (!q('.fr-saved-card .fr-on-photo')) out.push('friend: no Plan on a saved place');
      if (!q('.fr-next .fr-askjoin .fr-mini')) out.push('friend: no Ask to join on the next trip');
      if (!q('.fr-sub .fr-disc[aria-haspopup="menu"]')) out.push('friend: no "..." menu');
      if (document.querySelector('.fr-friend h1')?.textContent.trim() === '') out.push('friend: an empty heading');
    }
    return out;
  }, v);
}

async function axe(page, v) {
  // A sheet opens outside the panel: side by side is checked where it is.
  const r = await new AxeBuilder({ page }).include(v === 'sbs' || v === 'sbs080' ? '.fr-sbs' : '.tg-panel')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')
    .map((x) => `${x.id}(${x.nodes.length}): ${x.nodes[0]?.target?.join(' ')}`);
}

// K1 (owner's YES, "Plan opening with the circle's answers"): "Plan the days
// together" opens Plan holding the circle's place, its best window as exact
// dates and the joined head count (the fixture: Split, 12 to 16 May, 4 in).
// Each person's airport is not in the seed, so it is not checked for.
async function planHandOver(page) {
  const out = [];
  await page.locator('.fr-nx').first().click();
  await page.waitForFunction(() => /[?&]tab=plan/.test(location.search), null, { timeout: 8000 }).catch(() => out.push('Plan did not open'));
  await page.waitForTimeout(800);
  const s = await page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('carta.plannerDraft.v1') || '{}').settings || null; } catch { return null; }
  });
  if (!s) return [...out, 'no trip settings stored'];
  if (s.places?.[0]?.id !== 'SPU') out.push(`place ${s.places?.[0]?.id || 'none'}, not SPU`);
  if (s.when?.mode !== 'exact' || !/-05-12$/.test(s.when?.start || '') || !/-05-16$/.test(s.when?.end || '')) out.push(`dates ${JSON.stringify(s.when)}, not 12 to 16 May`);
  if (!(s.answered || []).includes('when')) out.push('the dates are not held as answered');
  if (s.party?.adults !== 4 || s.party?.kids !== 0) out.push(`party ${JSON.stringify(s.party)}, not the 4 joined`);
  // The address's d and r are Explore's own dates, not this trip's: not read here.
  return out;
}

/* Judge 2 fixes 1 and 5: a step's go pill (and Settle up's Add a cost) is
   pinned on the first screen, clear of the dock and its raised +. */
async function footClear(page, v) {
  return page.evaluate((variant) => {
    const out = [];
    const vis = (e) => { const s = getComputedStyle(e); return e.getClientRects().length && s.visibility !== 'hidden' && Number(s.opacity) > 0.05; };
    const hit = (a, b) => a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5 && a.right > b.left + 0.5 && a.left < b.right - 0.5;
    const plus = [...document.querySelectorAll('.bottom-nav-plus-disc, .bottom-nav')].filter(vis);
    const feet = [...document.querySelectorAll('.fr-circle-foot, .fr-settle-foot, .fr-add-foot')].filter((f) => vis(f) && !f.closest('[role="dialog"]'));
    for (const f of feet) {
      const name = `"${f.textContent.trim().slice(0, 24)}"`;
      // Every control of the foot, the quiet link under the pill too.
      const own = [...f.querySelectorAll('button, a[href]')].filter(vis);
      for (const c of own.length ? own : [...f.children].filter(vis)) {
        const b = c.getBoundingClientRect();
        for (const p of plus) {
          const r = p.getBoundingClientRect();
          if (hit(b, r)) out.push(`${name} under the dock (${Math.round(b.bottom)} > ${Math.round(r.top)})`);
        }
      }
      const b = (f.querySelector('.btn-go') || f).getBoundingClientRect();
      if (b.bottom > innerHeight) out.push(`${name} below the first screen`);
    }
    // Fable judge of Friends, fixes 1 to 5 and 11: nothing pinned lies over
    // another control. (a) The dark line never crosses a foot's control or the
    // dock. (b) A control that crosses a pinned control on the first screen
    // is covered there by the foot's shelf (edge to edge, on the ground), so
    // it is never seen through or beside the pill, and (c) brought into view
    // it stops clear of the pill. (d) The screen's own main things are whole
    // above the pill on the first screen: the best days row, an opened price,
    // the receipt's own pill.
    const pinned = feet.filter((f) => /sticky|fixed/.test(getComputedStyle(f).position))
      .flatMap((f) => [...f.querySelectorAll('button, a[href]')].filter(vis).map((el) => ({ el, bar: f })));
    const word = (e) => (e.textContent.trim() || e.getAttribute('aria-label') || String(e.className)).slice(0, 24);
    for (const line of [...document.querySelectorAll('[data-fr="dline"]')].filter(vis)) {
      const b = line.getBoundingClientRect();
      for (const p of plus) if (hit(b, p.getBoundingClientRect())) out.push('the dark line on the dock');
      for (const { el } of pinned) if (hit(b, el.getBoundingClientRect())) out.push(`the dark line over "${word(el)}"`);
    }
    const root = document.querySelector('.tg-panel');
    const others = [...(root?.querySelectorAll('button, a[href], input, select, [role="switch"], .fr-dtl') || [])].filter(vis);
    const seen = new Set();
    // Where the app left the page (an opened price and a paid tick scroll themselves clear).
    const scroller = [...document.querySelectorAll('.vr-panel, .tg-panel')].find((e) => e.scrollHeight > e.clientHeight + 1) || document.scrollingElement;
    const rest = scroller.scrollTop;
    for (const { el, bar } of pinned) {
      const b = el.getBoundingClientRect();
      const shelf = bar.getBoundingClientRect();
      const ground = getComputedStyle(bar).backgroundImage !== 'none' || !/rgba\(.*, 0\)|transparent/.test(getComputedStyle(bar).backgroundColor);
      for (const o of others) {
        if (o === el || bar.contains(o) || o.contains(bar) || o.closest('[role="dialog"]')) continue;
        const r = o.getBoundingClientRect();
        if (!hit(b, r)) continue;
        const key = `${word(el)}|${word(o)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const where = `(${Math.round(b.top)} to ${Math.round(b.bottom)}, ${Math.round(r.top)} to ${Math.round(r.bottom)})`;
        if (!ground || shelf.left > r.left + 0.5 || shelf.right < r.right - 0.5) { out.push(`"${word(el)}" lies over "${word(o)}" with no shelf ${where}`); continue; }
        o.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        const b2 = el.getBoundingClientRect();
        const r2 = o.getBoundingClientRect();
        if (hit(b2, r2)) out.push(`"${word(o)}" cannot be scrolled clear of "${word(el)}" (${Math.round(r2.top)} to ${Math.round(r2.bottom)}, pill ${Math.round(b2.top)})`);
        scroller.scrollTop = rest;
      }
      for (const m of document.querySelectorAll('.tg-panel .fr-win, .tg-panel .fr-dtl, .tg-panel .fr-rcp .btn-go')) {
        if (!vis(m) || bar.contains(m)) continue;
        const r = m.getBoundingClientRect();
        if (r.bottom > b.top && r.top < b.bottom) out.push(`"${word(m)}" not whole above "${word(el)}" (${Math.round(r.bottom)} > ${Math.round(b.top)})`);
        // The last open faults, item 1: whole above the pill is not enough. The
        // shelf's fade starts higher, and a pill half in it reads as covered
        // ("Mark as paid" under "Add a cost" on a long receipt passed the rule above).
        else if (m.matches('.btn-go') && r.bottom > shelf.top + 0.5 && r.top < shelf.bottom) out.push(`"${word(m)}" under the shelf of "${word(el)}" (${Math.round(r.bottom)} > ${Math.round(shelf.top)})`);
      }
    }
    if (['settle', 'owed', 'vote', 'vote080', 'votetie'].includes(variant) && !document.querySelector('.fr-circle-foot .btn-go, .fr-settle-foot .btn-go')) out.push(`${variant}: no pinned pill`);
    return out;
  }, v);
}

async function runOne(browser, v, w, lang) {
  const { ctx, page, errors, firstAnims, sent } = await open(browser, v, w, lang);
  const fails = [];
  try {
    if (HOME.has(v)) {
      const tl = await timelineRules(page, v);
      if (tl.length) fails.push(`timeline: ${tl.slice(0, 3).join(' | ')}`);
    }
    if (sent) {
      const writes = await page.evaluate(() => window.__writes || []);
      if (writes.length) fails.push(`example wrote storage: ${writes.slice(0, 3).join(', ')}`);
      if (sent.length) fails.push(`example sent: ${sent.slice(0, 2).join(' | ')}`);
    }
    const r = await inspect(page);
    // The QR's drawing loads its own chunk: give it the time a person would.
    if (v === 'invite') await page.locator('.fr-inv .tg-qr svg').first().waitFor({ timeout: 5000 }).catch(() => {});
    const st = await stateRules(page, v);
    if (st.length) fails.push(`state: ${st.join(' | ')}`);
    const ft = await footClear(page, v);
    if (ft.length) fails.push(`pinned pill: ${ft.join(' | ')}`);
    if (errors.length) fails.push(`page error: ${errors[0]}`);
    if (r.overflow > 1) fails.push(`overflow ${r.overflow}px`);
    if (r.clipped.length) fails.push(`clipped: ${r.clipped.slice(0, 3).join(' | ')}`);
    if (r.small.length) fails.push(`small targets: ${r.small.slice(0, 4).join(' | ')}`);
    if (r.saffron > 1) fails.push(`saffron marks ${r.saffron}`);
    if (!r.h1) fails.push('no h1');
    if (firstAnims.length) fails.push(`animations at first paint: ${firstAnims.slice(0, 3).join(', ')}`);
    if (lang === 'nl') {
      await page.waitForFunction(() => performance.now() > 4100, null, { timeout: 15000 }).catch(() => {});
      const seen = await page.evaluate(() => window.__englishSeen || []);
      if (seen.length) fails.push(`English place name in nl: ${seen[0]}`);
    }
    const rowsBad = await photoRows(page);
    if (rowsBad.length) fails.push(`photo rows: ${rowsBad.slice(0, 3).join(' | ')}`);
    const blurry = await sharpness(page);
    if (blurry.length) fails.push(`blurry: ${blurry.slice(0, 2).join(' | ')}`);
    const cls = await page.evaluate(() => window.__cls);
    if (cls > 0.05) fails.push(`CLS ${cls.toFixed(3)}`);
    if (lang === 'nl' || w === 390) {
      const a = await axe(page, v);
      if (a.length) fails.push(`axe: ${a.join(' | ')}`);
    }
    if (fails.length || (SHOTS && (w === 390 || w === 1440))) {
      await page.screenshot({ path: path.join(OUT, `${v}-${lang}-${w}.png`), fullPage: true });
    }
    if (v === 'decided081') {
      // A reload keeps Decided with its next steps, not step 5 again (round 3:
      // a kring opens on its page, so the reload is on Klaar itself).
      await page.reload({ waitUntil: 'domcontentloaded' });
      const dec = await page.locator('.fr-dec').waitFor({ timeout: 8000 }).then(() => true, () => false);
      const steps = await page.locator('.fr-nxs .fr-nx').count();
      const make = await page.locator('.fr-make').count();
      if (!dec || steps < 2 || make) fails.push(`after a reload: Decided ${dec}, ${steps} next steps, Make the trip ${make}`);
      // The owner's menu has Open trip and no Leave (no handing over exists).
      await page.locator('.fr-disc[aria-haspopup="menu"]').first().click();
      await page.waitForTimeout(500);
      const rows = await page.locator('.mte-menu .mte-mrow').count();
      const danger = await page.locator('.mte-menu .mte-mrow.is-danger').count();
      if (rows < 2 || danger) fails.push(`owner menu: ${rows} rows, ${danger} Leave`);
      await page.keyboard.press('Escape');
    }
    if (v === 'owed') {
      // Mark as paid: the receipt grows a line and the tick stays whole above the pinned pill.
      await page.locator('.fr-rcp .btn-go').first().click();
      await page.waitForTimeout(1800);
      const paid = await footClear(page, v);
      if (paid.length) fails.push(`after Mark as paid: ${paid.join(' | ')}`);
      if (!(await page.locator('.fr-rcp .btn-go.is-done').count())) fails.push('Mark as paid did not end as done');
    }
    if (v === 'leave081') {
      // A member leaves from the circle's menu: the undo line; Undo keeps the circle.
      await page.locator('.fr-disc[aria-haspopup="menu"]').first().click();
      await page.waitForTimeout(500);
      const leaveRow = page.locator('.mte-menu .mte-mrow.is-danger');
      if ((await leaveRow.count()) !== 1) fails.push(`member menu: ${await leaveRow.count()} Leave rows`);
      else {
        await leaveRow.click();
        const line = await page.locator('[data-fr="dline"]').first().innerText({ timeout: 3000 }).catch(() => '');
        if (lang === 'en' && !/^You left /.test(line.trim())) fails.push(`leave line: "${line}"`);
        const undo = page.locator('[data-fr="dline"] button').first();
        if (!(await undo.count())) fails.push('leave line has no Undo');
        else {
          await undo.click();
          await page.waitForTimeout(800);
          if (!/tg=c-family/.test(page.url()) || !(await page.locator('.fr-circle').count())) fails.push('Undo did not keep the circle');
        }
      }
    }
    if (v === 'decided' || v === 'decided080') {
      const got = await planHandOver(page);
      if (got.length) fails.push(`plan hand-over: ${got.join(' | ')}`);
    }
  } finally {
    await ctx.close();
  }
  return { v, w, lang, fails };
}

const browser = await chromium.launch();
const jobs = [];
for (const v of PICK) for (const lang of LANGS) for (const w of WIDTHS) jobs.push([v, w, lang]);
const results = [];
let next = 0;
await Promise.all(Array.from({ length: CONC }, async () => {
  while (next < jobs.length) {
    const [v, w, lang] = jobs[next++];
    try { results.push(await runOne(browser, v, w, lang)); } catch (e) { results.push({ v, w, lang, fails: [`run: ${e.message.split('\n')[0]}`] }); }
  }
}));
await browser.close();
const bad = results.filter((r) => r.fails.length);
for (const r of bad) console.log(`FAIL ${r.v} ${r.lang} ${r.w}: ${r.fails.join('; ')}`);
console.log(`${results.length - bad.length} of ${results.length} cells pass, ${bad.length} fail`);
fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(results, null, 1));
process.exit(bad.length ? 1 : 0);

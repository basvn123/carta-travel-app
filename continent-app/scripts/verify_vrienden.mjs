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
 * Version 4 (K1, Friends round 4, comps v7 to v9): a group's page (circlehub)
 * and its plan as five step pages replace round 3's route line. Variants open
 * the hub (hub, hubfamily, hubnew, hubvoted), each step (who, when, where,
 * trip, done and their states), the Klaar gate, Decided, Leave, the group
 * style page (groupstyle, styleowner) and Groepen with a group that has no
 * photo (groupsnew). Round 4 rules hold the owner's notes: below 1024 px the
 * group's photo touches the top edge, a group without a photo wears its
 * clay cover (hub, Wie, Groepen; note 86 (14)), the faces on Wanneer's best window
 * overlap a few px at most and never cover an initial, a locked Klaar opens
 * the sheet naming who still votes, and the group style card prints the same
 * day figure as Waar's leading place (Plan's card is not reachable in the
 * mock; tests/groupTripStyle.test.mjs holds that one). Checks that read
 * English words run in en only.
 *
 * Needs a build with VITE_E2E_SEAMS=1 served with the data (the build first,
 * then a full continent-app/public; a worktree's checkout lacks boot.json,
 * dest/, poi/ and stays/, so serve the main checkout's public):
 *   node scripts/serve_static.mjs <build> <public> 5853
 *   node scripts/verify_vrienden.mjs --port 5853 [--widths 360,390] [--variants rich,where]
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
  // Round 4 (comp v7): a group's page. Unif has Split leading (its photo),
  // Familie is Ana's with Lisbon leading, hubnew's Unif has no place (its
  // clay cover), hubvoted has every vote in (the board says Make the trip).
  hub: '?tab=together&friendsmock&tv=circlehub&tg=c-unif',
  hubfamily: '?tab=together&friendsmock&tv=circlehub&tg=c-family',
  hubnew: '?tab=together&friendsmock=hubnew&tv=circlehub&tg=c-unif',
  hubvoted: '?tab=together&friendsmock=hubvoted&tv=circlehub&tg=c-unif',
  // Groepen with Zeilweek, a group with no photo (the run taps the tab).
  groupsnew: '?tab=together&friendsmock=hubnew',
  // Wie: circle is the state before 080 (joined and invited only), who has
  // 080 and 086 as live, whoout has Mia asked and out, whoinvite is Ana's
  // invitation into Familie, whonew is hubnew's Unif without a place.
  circle: '?tab=together&friendsmock=circle&tv=circle&tg=c-unif',
  who: '?tab=together&friendsmock&tv=circle&tg=c-unif',
  whoout: '?tab=together&friendsmock=circle080out&tv=circle&tg=c-unif',
  whoinvite: '?tab=together&friendsmock=circleinvite&tv=circle&tg=c-family',
  whonew: '?tab=together&friendsmock=hubnew&tv=circle&tg=c-unif',
  // Wanneer: one range each (Unif) and several (Familie, mama has none).
  when: '?tab=together&friendsmock&tv=circledates&tg=c-unif',
  whenfamily: '?tab=together&friendsmock&tv=circledates&tg=c-family',
  // Waar: the deck and the clock (owner), nobody voted, a tie, the clock in
  // its last hours, voting closed, a member's view, and before 080.
  where: '?tab=together&friendsmock&tv=circlevote&tg=c-unif',
  wherenew: '?tab=together&friendsmock=circle-new&tv=circlevote&tg=c-unif',
  wheretie: '?tab=together&friendsmock=circle-tie&tv=circlevote&tg=c-unif',
  wheresoon: '?tab=together&friendsmock=circle-soon&tv=circlevote&tg=c-unif',
  whereclosed: '?tab=together&friendsmock=circle-closed&tv=circlevote&tg=c-unif',
  wheremember: '?tab=together&friendsmock&tv=circlevote&tg=c-family',
  where080: '?tab=together&friendsmock=circle&tv=circlevote&tg=c-unif',
  // The run opens the leading place in the Stand (its price lines) and the
  // side by side sheet (Kotor has no fare from BRU, so its total is "so far").
  figure: '?tab=together&friendsmock&tv=circlevote&tg=c-unif',
  sbs: '?tab=together&friendsmock&tv=circlevote&tg=c-unif',
  // Reis: the group's trip as Reizen draws one.
  trip: '?tab=together&friendsmock&tv=circleflights&tg=c-unif',
  tripfamily: '?tab=together&friendsmock&tv=circleflights&tg=c-family',
  // Klaar: locked while votes are missing; the run taps the pill and the
  // sheet names who still votes (you in Unif; you, Sam and Ana in Familie).
  done: '?tab=together&friendsmock&tv=circlepick&tg=c-unif',
  donemember: '?tab=together&friendsmock&tv=circlepick&tg=c-family',
  // C13: every vote in, the run taps Make the trip; Decided and Plan's hand-over.
  decided: '?tab=together&friendsmock=hubvoted&tv=circlepick&tg=c-unif',
  // Owner's answer 11 with 081: the owner closes voting from the sheet, makes
  // the trip, and a reload keeps Decided; Leave is Wie's last line, with undo.
  decided081: '?tab=together&friendsmock=circle081&tv=circlepick&tg=c-unif',
  leave081: '?tab=together&friendsmock=circle081&tv=circle&tg=c-family',
  // Lane G: the group's style page from Reis's style row; Ana chose Familie's
  // style (you read it and can agree), and Unif has none yet (you own it).
  groupstyle: '?tab=together&friendsmock=groupstyle&tv=circleflights&tg=c-family',
  styleowner: '?tab=together&friendsmock=groupstyle&tv=circleflights&tg=c-unif',
  // Fable judge of Friends: settledel deletes a cost (the dark undo line).
  // 'owed' presses Mark as paid at its end.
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
const HUBS = new Set(['hub', 'hubfamily', 'hubnew', 'hubvoted']);
// A step page: the round 4 head (back, title over the group's name, notes).
const STEPS = new Set(['circle', 'who', 'whoout', 'whoinvite', 'whonew', 'when', 'whenfamily', 'where', 'wherenew', 'wheretie',
  'wheresoon', 'whereclosed', 'wheremember', 'where080', 'figure', 'sbs', 'trip', 'tripfamily', 'done', 'donemember', 'decided',
  'decided081', 'leave081', 'groupstyle', 'styleowner']);
// The sheet or page a variant opens over the panel: the generic checks read
// it with the panel, and axe reads it alone (aria-modal hides the rest).
const SHEET = { figure: '.f5t-place', sbs: '.fr-sbs', done: '.f4s-missing', donemember: '.f4s-missing', groupstyle: '.f4g-page', styleowner: '.f4g-page' };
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
  // Place names outside English come from a gazetteer shard (PlaceName.jsx);
  // a name still being looked up is a lone no-break space. Under a parallel
  // run the shard can take seconds, so the checks wait for the names.
  const named = await page.waitForFunction(() => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) if (t.data === ' ' && t.parentElement?.closest('.tg-panel')) return false;
    return true;
  }, null, { timeout: 15000, polling: 200 }).then(() => true, () => false);
  if (!named) errors.push('place names still pending after 15 s');
  if (v === 'sbs') {
    // Waar's second pill under the Stand opens the two leading places side by side.
    await page.locator('.f5t-sbs-go').click();
    await page.locator('.fr-sbs .tff-cmp-pc').first().waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
  }
  if (v === 'figure') {
    // Round 5 (comp v13 F): the leading place opens full screen.
    await page.locator('.f5t-rank.is-first .f5t-rank-row').click();
    await page.locator('.f5t-place .f5t-tiles').waitFor({ timeout: 5000 });
    await page.waitForTimeout(900);
  }
  if (v === 'settledel') {
    await page.locator('.fr-rcp [data-cost]').first().click();
    await page.locator('[data-testid="cst-delete"]').first().click();
    await page.locator('[data-fr="dline"]').first().waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
  }
  if (v === 'groupsnew') {
    await page.locator('.f3-tabs [role="tab"]').nth(1).click();
    await page.locator('.f3-tile').first().waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
  }
  if (v === 'done' || v === 'donemember') {
    // Klaar is locked (votes are missing): the owner's pill and a member's
    // "who still votes" both open the sheet that names them.
    await page.locator(v === 'done' ? '.f4s-foot .fr-make' : '.f4s-foot .f4s-soft').click();
    await page.locator('.f4s-missing .f4s-owe').waitFor({ timeout: 5000 });
    await page.waitForTimeout(700);
  }
  if (v === 'decided081') {
    // The owner closes voting from the sheet; Klaar opens and the trip is made.
    await page.locator('.f4s-foot .fr-make').click();
    await page.locator('.f4s-missing .f4s-owe-acts .f4s-soft-pill').click();
    await page.locator('.f4s-missing').waitFor({ state: 'detached', timeout: 5000 });
    await page.locator('.f4s-foot .fr-make:not(.is-locked)').waitFor({ timeout: 5000 });
  }
  if (v === 'decided' || v === 'decided081') {
    await page.locator('.f4s-foot .fr-make').click();
    // Round 5 (comp v13 H): Besloten, its photo to the top, back and four tiles.
    await page.locator('.f5-dec').waitFor({ timeout: 5000 });
    await page.waitForTimeout(900);
  }
  if (v === 'groupstyle' || v === 'styleowner') {
    await page.locator('.f4s-style').click();
    await page.locator('.f4g-page .f4g-title').waitFor({ timeout: 8000 });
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
    // Round 4: with friends and nothing of theirs, Hun reizen's drawn empty
    // state is the status (it replaced the "Nothing shared yet" line).
    if (!root.querySelector('[data-fr="status"][role="status"], .f4-their-none[role="status"]')) out.push('no status line');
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

async function inspect(page, sheet) {
  return page.evaluate(([saffron, sheetSel]) => {
    const root = document.querySelector('.tg-panel');
    const out = { overflow: 0, clipped: [], small: [], blurry: [], saffron: 0, h1: 0 };
    const d = document.documentElement;
    const sh = sheetSel ? document.querySelector(sheetSel) : null;
    out.overflow = Math.max(d.scrollWidth - d.clientWidth, root ? root.scrollWidth - root.clientWidth : 0, sh ? sh.scrollWidth - sh.clientWidth : 0);
    const scope = [root, document.querySelector('.fr-inv'), sh].filter(Boolean);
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
        && !el.closest('.sr-only, .vr-live') && !/rect\(0px/.test(s.clip) && el.clientWidth > 1) {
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
  }, [SAFFRON, sheet || null]);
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
async function stateRules(page, v, lang) {
  return page.evaluate(([variant, en, step]) => {
    const out = [];
    const q = (sel) => document.querySelector(sel);
    const n = (sel) => document.querySelectorAll(sel).length;
    // The last open faults, item 6 (friends-fix1-desktop-comp.png): at desktop the
    // faces of the mock (you, three friends, two groups) stand in one row.
    if (variant === 'rich' && innerWidth >= 1280) {
      // Round 3 made the block a grid that wraps on purpose (never sideways), so a
      // second row is a fault only when every face would fit on one (round 5's
      // mock has one friend more: Mira, who shares nothing).
      const lis = [...document.querySelectorAll('.fr-strip li')].filter((e) => e.getClientRects().length > 0);
      const tops = new Set(lis.map((e) => Math.round(e.getBoundingClientRect().top)));
      const box = document.querySelector('.fr-strip ul')?.getBoundingClientRect().width || 0;
      const fits = lis.length * 76 + (lis.length - 1) * 8 <= box;
      if (tops.size > 1 && fits) out.push(`the faces wrap onto ${tops.size} rows`);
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
    // Round 4 (owner notes 62 a, 63 e; V8Mensen): friends and nothing of
    // theirs is the drawn suitcases, one line and See an example, not a
    // second New (New lives on the Groepen tab).
    if (variant === 'one') {
      if (!q('.f4-their-none .f4-their-art') || !q('.f4-their-none .f4-their-line')) out.push('nothing shared: no drawn empty state with its line');
      if (n('.f4-their-none button, .f4-their-none a') !== 1) out.push(`nothing shared: ${n('.f4-their-none button, .f4-their-none a')} buttons, not See an example`);
      if (q('.fr-quiet')) out.push('nothing shared: round 3\'s state picture is back');
    }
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
      // The words are English: in another language only the sides are read.
      if (variant === 'settle' && !(big.length === 1 && big[0].dataset.side === 'minus' && (!en || /owe/.test(big[0].textContent)))) out.push('settle: no red owe line with its word');
      if (variant === 'owed' && !(big.length >= 1 && big.every((el) => el.dataset.side === 'plus') && (!en || /get back/.test(big[0].textContent)))) out.push('owed: no green get back line with its word');
      if (variant !== 'settled' && !q('.fr-rcp-pay .btn-go')) out.push(variant + ': no Mark as paid under the tear');
      if (variant === 'settle' && !q('a.fr-rcp-link[href]')) out.push('settle: no pay link to the payee');
      if (variant === 'settle' && !q('.fr-coin .fr-face-l')) out.push('settle: no faces with the coin');
      if (variant === 'settled') {
        if (big.length || !q('.fr-rcp .is-square')) out.push('settled: not all settled');
        if (!document.querySelectorAll('.fr-rcp-made [data-settled]').length) out.push('settled: no payments made');
      }
    }
    if (variant === 'newcircle') {
      if (!q('.fr-ng .fr-ng-field input') || !q('.fr-ng .fr-back')) out.push('newcircle: no name pill or back disc');
      if (!n('.fr-ng-list .fr-ng-row.is-pick[aria-pressed]')) out.push('newcircle: no friends to tick');
      if (!q('.fr-ng-add input') || !q('.fr-ng-add .fr-ng-plus')) out.push('newcircle: no field for a name not on Viantra');
      if (!q('.fr-ng .btn-go[type="submit"]')) out.push('newcircle: no Create pill');
    }
    // Round 4 (comp v7): every step is a page with one head: back, the step's
    // name over the group's name, and the notes disc. The route line is gone.
    if (step) {
      if (!q('.f4s-head .f4s-back') || !q('.f4s-head h1.f4s-h') || !q('.f4s-head .f4s-sub')) out.push(`${variant}: the step's head (back, title, group) is not whole`);
      // Round 5 (note 67 h, i): a member's head carries the chat disc, never the notes disc.
      if (q('.f4s-head .f4s-notes')) out.push(`${variant}: the notes disc is still in the head`);
      if (variant !== 'whoinvite' && q('.f4s-head') && !q('.f4s-head .f5t-chat')) out.push(`${variant}: no chat disc in the head`);
      if (q('.fr-route, .vr-steps3, .vr-kside, .fr-circle .fr-sub')) out.push(`${variant}: round 3's route line or frame is still drawn`);
    }
    // Wie: the faces on the group's paper horizon, each with its word; your
    // answer in three parts and My limit only with 080.
    if (['circle', 'who', 'whoout', 'whonew'].includes(variant)) {
      // Round 5 (comp v13 C): the faces on one soft panel, "Vraag vrienden mee" under it.
      if (!q('.f5t-who .f5t-faces')) out.push(`${variant}: Wie's faces are not on their panel`);
      if (!q('.f5t-wide[aria-haspopup="dialog"]')) out.push(`${variant}: no Ask friends along`);
      const faces = n('.f5t-faces .f5t-face:not(.is-seat)');
      const want = { circle: 5, who: 5, whoout: 6, whonew: 2 }[variant];
      if (faces !== want) out.push(`${variant}: ${faces} faces, not ${want}`);
      // 083: Unif holds one named seat, a dashed face on the band.
      if (variant !== 'whonew' && n('.f5t-face.is-seat') !== 1) out.push(`${variant}: the named seat is not on the panel`);
      if (variant === 'circle') {
        if (q('.f4s-switch, .f5t-row')) out.push('circle: an 080 part is drawn while 080 is not applied');
        if (!q('.f4s-youin')) out.push('circle: no "you are in" line');
        if (n('.f5t-face.is-open') !== 1) out.push('circle: the invited face is not open');
      } else {
        if (n('.f4s-switch [role="radio"]') !== 3 || n('.f4s-switch [aria-checked="true"]') !== 1) out.push(`${variant}: your answer is not three parts with one on`);
        if (!q('.f5t-row[aria-haspopup="dialog"]')) out.push(`${variant}: My limit does not open its sheet`);
      }
      if (variant === 'whoout') {
        const mia = [...document.querySelectorAll('.f5t-face')].find((li) => /Mia/.test(li.textContent));
        if (!mia || !mia.classList.contains('is-out')) out.push('whoout: Mia does not wear out');
        if (mia?.querySelector('.f5t-face-tap')) out.push('whoout: Mia can be nudged');
      }
    }
    if (variant === 'whoinvite') {
      if (!q('.f4s-invite.is-step > .fv-clay') || !q('.f4s-invite-face')) out.push('whoinvite: Ana\'s face is not on the clay cover');
      if (!q('.f4s-invite-acts .btn-go') || n('.f4s-invite-q .f4s-soft-pill') !== 2) out.push('whoinvite: no I am in with Maybe and Not for me');
      if (q('.f4s-switch, .f5t-who')) out.push('whoinvite: the members\' page shows before you are in');
    }
    // Wanneer: your ranges as ribbons, the best window as two calendar leaves
    // with the faces of who can, and the lanes.
    if (variant === 'when' || variant === 'whenfamily') {
      // Round 5 (comp v13 D): your ranges as calendar leaves, Data toevoegen,
      // the best window's bar and the month as a heat grid, Monday first.
      if (!q('.f5t-add[aria-haspopup="dialog"]')) out.push(`${variant}: no Add dates`);
      const rib = n('.f5t-ranges .f5t-range');
      const wantRib = variant === 'whenfamily' ? 2 : 1;
      if (rib !== wantRib) out.push(`${variant}: ${rib} of your date ranges, not ${wantRib}`);
      for (const r of document.querySelectorAll('.f5t-range')) if (r.querySelectorAll('.f4s-dt').length !== 2) out.push(`${variant}: a range is not two calendar leaves`);
      if (!q('.f5t-best .f5t-best-d')) out.push(`${variant}: no best window bar`);
      if (n('.f5t-cal .f5t-cal-wd') !== 7) out.push(`${variant}: the month has no weekday header`);
      const days = [...document.querySelectorAll('.f5t-cal .f5t-cal-d')];
      if (days.length < 28) out.push(`${variant}: ${days.length} days in the month`);
      // The 1st stands in its weekday's column (Monday first).
      const cal = q('.f5t-cal');
      const kids = cal ? [...cal.children] : [];
      const first = kids.indexOf(days[0]) - 7;
      const ymTxt = variant === 'whenfamily' ? '2027-07-01' : '2027-05-01';
      const want = (new Date(`${ymTxt}T12:00:00Z`).getUTCDay() + 6) % 7;
      if (first !== want) out.push(`${variant}: the 1st sits in column ${first}, not ${want}`);
      if (!n('.f5t-cal-d.is-best.is-a') || !n('.f5t-cal-d.is-best.is-b')) out.push(`${variant}: the best window has no two ends`);
      if (!q('.f5t-legend .f5t-legend-i')) out.push(`${variant}: no legend`);
    }
    // Waar: the clock (086), the swipe card while you can vote, the Stand
    // with every place and its marks, Propose, and the owner's Choose.
    if (variant.startsWith('where') || variant === 'figure' || variant === 'sbs') {
      const ranks = n('.f5t-stand .f5t-rank');
      const wantRanks = variant === 'wheremember' ? 3 : 4;
      if (ranks !== wantRanks || n('.f5t-rank.is-first') !== 1) out.push(`${variant}: ${ranks} places in the Stand, not ${wantRanks}`);
      const deck = q('.f4s-deck');
      if (variant === 'whereclosed') {
        if (deck || !q('.f5t-done[role="status"]')) out.push('whereclosed: a vote card while voting is closed');
        if (!q('.f5t-clock.is-closed')) out.push('whereclosed: the clock does not read closed');
      } else if (!deck || n('.f4s-deck .f4s-twin') !== 2) out.push(`${variant}: no card with its heart and cross`);
      if (variant === 'where080') {
        if (q('.f5t-clock')) out.push('where080: a clock or Vote by drawn while 080 is not applied');
      } else if (!q('.f5t-clock-row .f5t-clock')) out.push(`${variant}: no vote clock`);
      // Round 5 (note 67 k): the clock is the first thing under the head, not in the middle.
      const clk = q('.f5t-clock-row');
      if (clk && clk.previousElementSibling && !clk.previousElementSibling.matches('.f4s-head')) out.push(`${variant}: the clock bar is not at the top`);
      if (variant === 'where' && !q('.f5t-clock-row button.f5t-clock[aria-haspopup="dialog"]')) out.push('where: the owner\'s clock does not open the deadline');
      if (variant === 'wheremember' && q('.f5t-clock-row button')) out.push('wheremember: a member can set the deadline');
      if (variant === 'wheresoon' && !q('.f5t-clock.is-near')) out.push('wheresoon: the clock is not near with 5 hours left');
      const marks = (rank) => rank?.querySelectorAll('.f5t-rank-faces .fr-face').length || 0;
      if (variant === 'wherenew') {
        if (n('.f5t-rank-faces') || n('.f5t-rank-chip')) out.push('wherenew: a mark or a chip with no vote');
        if (q('.f4s-to-done')) out.push('wherenew: Choose with no vote');
      } else if (['where', 'wheresoon', 'whereclosed', 'figure', 'sbs'].includes(variant)) {
        if (marks(q('.f5t-rank.is-first')) !== 3 || !/Split/.test(q('.f5t-rank.is-first')?.textContent || '')) out.push(`${variant}: Split does not lead with 3 hearts`);
        if (!q('.f4s-to-done')) out.push(`${variant}: no Choose for the owner`);
      }
      if (variant === 'wheretie' && n('.f5t-rank-chip') !== 2) out.push(`wheretie: ${n('.f5t-rank-chip')} chips, not two tied`);
      if (variant === 'wheremember' && q('.f4s-to-done')) out.push('wheremember: a member can Choose');
      if (variant !== 'figure' && !q('.f5t-propose-go[aria-haspopup="dialog"]')) out.push(`${variant}: no Propose`);
    }
    if (variant === 'figure') {
      // Round 5 (comp v13 F): the place full screen, two tiles and a total of the real lines.
      const pl = q('.f5t-place');
      if (!pl || pl.querySelectorAll('.f5t-tile').length !== 2 || !pl.querySelector('.f5t-total')) out.push('figure: the leading place opens no tiles with their total');
      for (const b of pl?.querySelectorAll('.f5t-tile b, .f5t-total b') || []) if (/\d/.test(b.textContent) && !/€/.test(b.textContent)) out.push(`figure: a price reads "${b.textContent}"`);
      const num = (el) => Number(String(el?.textContent || '').replace(/[^0-9]/g, '')) || 0;
      const tiles = [...(pl?.querySelectorAll('.f5t-tile b') || [])].filter((b) => /€/.test(b.textContent)).map(num);
      const total = num(pl?.querySelector('.f5t-total b'));
      if (tiles.length && tiles.reduce((a, b) => a + b, 0) !== total) out.push(`figure: the tiles ${tiles.join(' + ')} do not add up to ${total}`);
      if (!pl?.querySelector('.f4s-twin.is-for[aria-pressed]') || !pl?.querySelector('.f4s-twin.is-against[aria-pressed]')) out.push('figure: no heart and cross to change your mark');
      if (!pl?.querySelector('.f5t-glass[aria-haspopup="menu"]')) out.push('figure: Remove is not reachable from the menu');
      if (!pl?.querySelector('.f5t-hero') || Math.round(pl.querySelector('.f5t-hero').getBoundingClientRect().top) !== 0) out.push('figure: the photo does not touch the top edge');
    }
    // C11b: side by side is Compare's sheet: two postcards, the tick on the
    // place that leads, a "so far" total never set against another.
    if (variant === 'sbs') {
      const sh = q('.fr-sbs');
      if (!sh) out.push('sbs: side by side did not open');
      else {
        const pcs = [...sh.querySelectorAll('.tff-cmp-pc')];
        if (pcs.length !== 2) out.push(`sbs: ${pcs.length} postcards, not 2`);
        if (sh.querySelectorAll('.tff-cmp-pc.is-on').length !== 1 || !/Split/.test(sh.querySelector('.tff-cmp-pc.is-on')?.textContent || '')) out.push('sbs: the tick is not on Split, the place that leads');
        const totals = pcs.map((p) => p.querySelector('.tff-cmp-total')?.textContent || '');
        if (totals.some((x) => /\d/.test(x) && !/€/.test(x))) out.push(`sbs: a total reads ${totals.join(' / ')}`);
        if (!sh.querySelector('.fr-sbs-back')) out.push('sbs: no pill back to the vote');
        if (en) {
          if (totals.some((x) => !/€|Not yet/.test(x))) out.push(`sbs: a total reads ${totals.join(' / ')}`);
          const soFar = totals.some((x) => /so far|Not yet/.test(x));
          if (soFar && sh.querySelector('[data-say="price"]')) out.push('sbs: a so far total is set against a whole one');
          if (/decides/i.test(sh.innerText)) out.push('sbs: a tie line is drawn (owner NO)');
        }
        const sr = sh.getBoundingClientRect();
        const fr = sh.querySelector('.tff-cmp-foot')?.getBoundingClientRect();
        if (innerWidth <= 768 && sr.top < 40) out.push(`sbs: the sheet fills the screen (top ${Math.round(sr.top)})`);
        if (fr && sr.bottom - fr.bottom > 64) out.push(`sbs: ${Math.round(sr.bottom - fr.bottom)} px empty under the pill`);
      }
    }
    // Reis: the trip as Reizen draws it: the tickets out and back, the days,
    // the stay and the group's style (086) in one card, and Jullie vluchten;
    // no total block (owner note 86 (11): "removed entirely").
    if (variant === 'trip' || variant === 'tripfamily' || variant === 'groupstyle' || variant === 'styleowner') {
      if (n('.fv-tk') !== 2) out.push(`${variant}: ${n('.fv-tk')} tickets, not out and back`);
      // The trip page's ticket: a time only when it is known, one pill each, nothing of one part over another.
      if (/--:--/.test(q('.fv-legs')?.textContent || '')) out.push(`${variant}: a ticket shows an empty time`);
      for (const tk of document.querySelectorAll('.fv-tk')) {
        const parts = [...tk.querySelectorAll('.fv-tk-end, .fv-tk-mid small, .fv-tk-go, .fv-tk-fare')].map((el) => { const g = document.createRange(); g.selectNodeContents(el); return el.matches('.fv-tk-mid small') ? g.getBoundingClientRect() : el.getBoundingClientRect(); });
        if (parts.some((a, i) => parts.some((b, k) => k > i && a.right > b.left + 0.5 && a.left < b.right - 0.5 && a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5))) out.push(`${variant}: two parts of a ticket overlap`);
      }
      if (!q('.fv-addstop')) out.push(`${variant}: no Add a stop`);
      if (!n('.f4s-days .f4s-day')) out.push(`${variant}: no days`);
      const land = q('.fv-facts .fv-fact-fig')?.textContent || '';
      if (!land || (/\d/.test(land) && !/€/.test(land))) out.push(`${variant}: the stay reads "${land}"`);
      if (q('.f4s-sum, .f4s-total')) out.push(`${variant}: the total block is back`);
      if (!q('.fv-wide[aria-haspopup="dialog"]')) out.push(`${variant}: no way to everyone's flights`);
      if (!q('button.f4s-style, .f4s-style[role="button"], .f4s-style')) out.push(`${variant}: no group style row`);
    }
    // Klaar while votes are missing: the stamp wears its lock, the status
    // says how many still vote, and the tap opened the sheet naming them.
    if (variant === 'done' || variant === 'donemember') {
      if (!q('.f4s-stamp.is-locked') || !q('.f4s-done-wait[role="status"]')) out.push(`${variant}: Klaar is not locked while votes are missing`);
      if (n('.f4s-done-facts > div') !== 3) out.push(`${variant}: ${n('.f4s-done-facts > div')} facts, not 3`);
      const eurFig = q('.f4s-done-facts > div:last-child b')?.textContent || '';
      if (/\d/.test(eurFig) && !/€/.test(eurFig)) out.push(`${variant}: the cost reads "${eurFig}"`);
      if (variant === 'done' && !q('.f4s-foot .fr-make.is-locked[aria-haspopup="dialog"]')) out.push('done: the owner\'s Make the trip does not wear its lock');
      if (variant === 'donemember' && q('.fr-make')) out.push('donemember: a member can make the trip');
      const owe = n('.f4s-missing .f4s-owe li');
      const wantOwe = variant === 'done' ? 1 : 3;
      if (owe !== wantOwe) out.push(`${variant}: the sheet names ${owe}, not the ${wantOwe} who still vote`);
      const closeBtn = q('.f4s-missing .f4s-owe-acts .f4s-soft-pill');
      if (variant === 'done' && !closeBtn) out.push('done: the owner cannot close voting');
      if (variant === 'donemember' && closeBtn) out.push('donemember: a member can close voting');
    }
    // C13 Decided: the stamp, the place, at most four next steps (Open trip
    // only for a stored trip), Costs, shared with 080 (live in the mock).
    if (variant === 'decided' || variant === 'decided081') {
      // Round 5 (comp v13 H): Besloten is the photo with the stamp and a way back, then sand tiles without sublines.
      if (!q('.f5-dec .f5-stamp') || !/Split/.test(q('.f5-dec-name')?.textContent || '')) out.push(`${variant}: no Besloten with the place`);
      if (!q('.f5-dec-bar .f4-disc')) out.push(`${variant}: Besloten has no way back`);
      const rows = [...document.querySelectorAll('.f5-dec-tiles .f5-dt')].map((x) => x.querySelector('b')?.textContent || '');
      if (rows.length < 3 || rows.length > 4) out.push(`${variant}: ${rows.length} tiles`);
      if (document.querySelector('.f5-dt small, .f5-dt .fr-nx-t small')) out.push(`${variant}: a tile carries a subline`);
      if (en && (!rows.some((r) => /Plan the days/.test(r)) || !rows.some((r) => /Book your flight/.test(r)) || !rows.some((r) => /Costs/.test(r)))) out.push(`${variant}: tiles are ${rows.join(', ')}`);
      if (innerWidth < 1024) { const top = q('.f5-dec-hero')?.getBoundingClientRect().top; if (top == null || Math.abs(top) > 0.5) out.push(`${variant}: Besloten's photo starts ${Math.round(top)} px below the top`); }
      if (q('.fr-make')) out.push(`${variant}: Make the trip still drawn`);
    }
    // Lane G: the group's style page, a full page over the app.
    if (variant === 'groupstyle' || variant === 'styleowner') {
      const pg = q('.f4g-page[role="dialog"][aria-modal="true"]');
      if (!pg || !pg.querySelector('h1.f4g-title')) out.push(`${variant}: the group style page did not open`);
      if (n('.f4g-band .f4g-face') !== 4) out.push(`${variant}: ${n('.f4g-band .f4g-face')} faces on the band, not the 4 joined`);
      if (variant === 'groupstyle') {
        const fig = q('.f4g-now .f4g-card .stp-card-val')?.textContent || '';
        if (!/€\s*\d|\d\s*€/.test(fig)) out.push(`groupstyle: the group's style prints "${fig}"`);
        if (n('.f4g-oks-faces .fr-face') !== 2) out.push(`groupstyle: ${n('.f4g-oks-faces .fr-face')} agreed, not Ana and Sam`);
        if (!q('.f4g-foot .btn')) out.push('groupstyle: no Agree for you');
        if (q('.f4g-minis, .f4g-new')) out.push('groupstyle: a member can pick the group\'s style');
      } else {
        if (q('.f4g-now')) out.push('styleowner: a style shows before one was chosen');
        if (!q('.f4g-foot button[disabled]')) out.push('styleowner: Save for the group is not waiting for a pick');
      }
    }
    // K1 decision 2: a group trip walks the same route line in four steps
    // (Who, When, Where, Done), every call kept: the votes, My limit, Add
    // dates, Add a place, Book for n, Plan it and the shared costs.
    if (['groupwho', 'groupinvite', 'groupwhen', 'groupwhere', 'groupdone'].includes(variant)) {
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
        for (const f of document.querySelectorAll('.fr-place .fr-fig b')) if (en ? !/€|Not yet/.test(f.textContent) : /\d/.test(f.textContent) && !/€/.test(f.textContent)) out.push(`groupwhere: a figure reads "${f.textContent}"`);
        if (!q('.fr-where-acts .fr-quiet-pill[aria-haspopup="dialog"]')) out.push('groupwhere: no Add a place');
      }
      if (variant === 'groupdone') {
        if (!q('.fr-done-ph .fr-place-t b') || n('.fr-sum3 > div') !== 3) out.push('groupdone: no place with its three figures');
        if (!q('.fr-gbook.btn-go')) out.push('groupdone: no Book for n pill');
        if (!q('.fr-nx')) out.push('groupdone: no Plan it row');
        { const f = q('.fr-sum3 .is-eur b')?.textContent || ''; if (!f || (en ? !/€|Not yet/.test(f) : /\d/.test(f) && !/€/.test(f))) out.push('groupdone: the figure is not euros or Not yet'); }
      }
    }
    if (variant === 'friend') {
      if (!q('.fr-fhero .fr-face-xl') || !q('.fr-fhero h1')) out.push('friend: no large face or name');
      // K1 round 5, lane P (comp v13 A): the invite moved into "...", Ask to join into her trips sheet.
      if (!q('.fp-since')) out.push('friend: no "Friends since"');
      if (!q('.fr-fmap svg path.is-both')) out.push('friend: the map draws no country you both know');
      if (n('.fr-fmap-leg li') !== 3) out.push('friend: the map has not three counts');
      if (!q('button.fp-tile')) out.push('friend: a saved place does not plan');
      if (!q('.fp-shared .fp-go')) out.push('friend: no Plan a day together on the trip together');
      if (n('.fp-go') !== 1) out.push('friend: Plan a day together is not on the one trip together');
      if (!q('button.fp-stack[aria-haspopup="dialog"]')) out.push('friend: her trips are not one card');
      if (!q('.fr-sub .fr-disc[aria-haspopup="menu"]')) out.push('friend: no "..." menu');
      if (document.querySelector('.fr-friend h1')?.textContent.trim() === '') out.push('friend: an empty heading');
    }
    return out;
  }, [v, lang === 'en', STEPS.has(v)]);
}

/* Round 4 (comp v7, owner note 62): a group's page. Below 1024 px the photo
 * runs to the very top edge with nothing painted above it; a group without a
 * photo wears its clay cover; Kosten with its add row. All-tabs polish (note
 * 86 (12), comp 07 and 08): the plan is one board, the step that is on as a
 * card with one button and the other four as rows, the bar lights as many
 * parts as steps are done, and the strip under the clock is never brown and
 * goes with the photo. Groepen: a group with no photo wears a clay cover. */
async function hubRules(page, v) {
  return page.evaluate(async (variant) => {
    const out = [];
    const q = (sel) => document.querySelector(sel);
    const n = (sel) => document.querySelectorAll(sel).length;
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const hit = (a, b) => a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5 && a.right > b.left + 0.5 && a.left < b.right - 0.5;
    if (variant === 'groupsnew') {
      const tiles = [...document.querySelectorAll('.tg-panel .f3-tile')].filter(vis);
      const bare = tiles.filter((t) => !t.classList.contains('has-photo'));
      if (!bare.length) out.push('groupsnew: no group without a photo to check');
      for (const t of bare) if (!t.querySelector('.fv-clay img') || !t.classList.contains('has-clay')) out.push(`groupsnew: "${t.textContent.trim().slice(0, 20)}" has no photo and no clay cover`);
      const wide = q('.fv-new')?.getBoundingClientRect();
      const list = q('.f3-tiles')?.getBoundingClientRect();
      if (!wide || Math.abs(wide.width - list.width) > 1) out.push('groupsnew: Nieuwe groep does not run the full width');
      for (const t of tiles) {
        const f = t.querySelector('.f3-tile-faces')?.getBoundingClientRect();
        const leaf = t.querySelector('.f3-leaf')?.getBoundingClientRect();
        if (f && leaf && hit(f, leaf)) out.push(`groupsnew: the faces meet the date on "${t.textContent.trim().slice(0, 20)}"`);
      }
      return out;
    }
    const hub = q('.tg-panel .f4-hub');
    const hero = q('.f4-hub .f3-hub-hero');
    if (!hub || !hero) return [`${variant}: no group page`];
    const r = hero.getBoundingClientRect();
    const pic = hero.querySelector('.f3-hub-img');
    const paper = variant === 'hubnew';
    if (paper) {
      if (!hub.classList.contains('is-clay') || !hero.querySelector('.fv-clay img')) out.push('hubnew: a group without a photo does not wear its clay cover');
    } else if (hub.classList.contains('is-clay') || !hero.querySelector('img')) out.push(`${variant}: the group's photo is missing`);
    if (!pic) out.push(`${variant}: nothing fills the photo box`);
    else {
      const p = pic.getBoundingClientRect();
      if (Math.abs(p.top - r.top) > 0.5 || p.height < r.height - 1) out.push(`${variant}: the picture does not fill its box (${Math.round(p.top - r.top)}, ${Math.round(p.height)} of ${Math.round(r.height)})`);
    }
    if (innerWidth < 1024) {
      // Owner note 62 c: the photo touches the top edge, no gap above it.
      if (Math.abs(r.top) > 0.5) out.push(`${variant}: the photo starts ${Math.round(r.top)} px below the top edge`);
      if (r.left > 0.5 || r.right < innerWidth - 0.5) out.push(`${variant}: the photo is not edge to edge (${Math.round(r.left)} to ${Math.round(r.right)})`);
      // Nothing painted over its top (a bar with a ground would read as a gap).
      for (const el of document.elementsFromPoint(innerWidth / 2, 1)) {
        if (el === hero || hero.contains(el)) break;
        const s = getComputedStyle(el);
        if (!/rgba\(.*, 0\)|transparent/.test(s.backgroundColor) || s.backgroundImage !== 'none') { out.push(`${variant}: "${String(el.className).split(' ')[0] || el.tagName}" paints over the photo's top`); break; }
      }
    }
    // One card and four rows, together the five steps, the rows in their order.
    const ORDER = ['circle', 'circledates', 'circlevote', 'circleflights', 'circlepick'];
    const card = q('.fv-board .fv-now');
    const rows = [...document.querySelectorAll('.fv-board .fv-row')];
    const views = rows.map((t) => t.dataset.view);
    if (!card || views.join(',') !== ORDER.filter((v2) => v2 !== card.dataset.view).join(',')) out.push(`${variant}: the board is ${card?.dataset.view} over ${views.join(',')}`);
    // One count: the lit parts are the steps that are done.
    const lit = n('.fv-segs i.is-on');
    const done = n('.fv-board [data-state="done"]');
    if (n('.fv-segs i') !== 5 || lit !== done) out.push(`${variant}: the bar lights ${lit}, ${done} steps are done`);
    if (n('.fv-board .fv-tick') !== rows.filter((x) => x.dataset.state === 'done').length) out.push(`${variant}: the ticks do not match the done steps`);
    if (!q('.f5-costs') || !q('.f5-costs button')) out.push(`${variant}: no Kosten with its add row`);
    // Round 5 (owner note 67 c): nothing on the group's page scrolls sideways,
    // the page itself nor any row in it (the round 4 tile row did, on an iPhone).
    const d = document.documentElement;
    if (d.scrollWidth > d.clientWidth + 1) out.push(`${variant}: the page is ${d.scrollWidth - d.clientWidth} px wider than the screen`);
    for (const el of hub.querySelectorAll('*')) {
      const st = getComputedStyle(el);
      if (/(auto|scroll)/.test(st.overflowX) && el.scrollWidth > el.clientWidth + 1 && vis(el)) { out.push(`${variant}: "${String(el.className).split(' ')[0] || el.tagName}" scrolls sideways (${el.scrollWidth} in ${el.clientWidth})`); break; }
      const r2 = el.getBoundingClientRect();
      if (vis(el) && (r2.right > innerWidth + 1 || r2.left < -1) && !el.closest('.sr-only, .f3-hub-hero, .f4-back-w')) { out.push(`${variant}: "${String(el.className).split(' ')[0] || el.tagName}" reaches past the screen (${Math.round(r2.left)} to ${Math.round(r2.right)})`); break; }
    }
    // Every step's words stand clear of its chip, tick and picture.
    for (const row of [card, ...rows].filter(Boolean)) {
      const chip = row.querySelector('.fv-chip, .fv-tick');
      for (const tx of row.querySelectorAll('.fv-now-x > *, .fv-row-tx')) {
        if (chip && hit(chip.getBoundingClientRect(), tx.getBoundingClientRect())) out.push(`${variant}: a chip lies over "${row.dataset.view}"'s words`);
      }
    }
    if (n('.fv-board [data-state="mine"]') < 1 && variant !== 'hubvoted') out.push(`${variant}: no step waits on you`);
    if (innerWidth < 1024) {
      // The strip under the clock: light enough for the dark clock, and the sand once the photo is gone.
      const strip = () => document.querySelector('meta[name="theme-color"][data-app]')?.content || '';
      const light = (hex) => { const m = /^#(..)(..)(..)$/.exec(hex); return m ? (0.2126 * parseInt(m[1], 16) + 0.7152 * parseInt(m[2], 16) + 0.0722 * parseInt(m[3], 16)) : -1; };
      if (light(strip()) < 120) out.push(`${variant}: the strip is dark (${strip()})`);
      const box = hub.closest('.vr-panel');
      const was = box.scrollTop;
      box.scrollTop = 420;
      await new Promise((ok) => { setTimeout(ok, 250); });
      const sand = getComputedStyle(document.documentElement).getPropertyValue('--plan-sand').trim();
      if (box.scrollTop > 300 && strip() !== sand) out.push(`${variant}: the strip keeps ${strip()} after the photo is gone`);
      box.scrollTop = was;
      await new Promise((ok) => { setTimeout(ok, 250); });
    }
    return out;
  }, v);
}

async function axe(page, v) {
  // A sheet or page opens outside the panel (aria-modal): it is checked where it is.
  const r = await new AxeBuilder({ page }).include(SHEET[v] || '.tg-panel')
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
  await page.locator('.f5-dt.is-plan').first().click();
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
    if (['settle', 'owed'].includes(variant) && !document.querySelector('.fr-settle-foot .btn-go')) out.push(`${variant}: no pinned pill`);
    // Round 4: Klaar's Make the trip is the step's foot (locked, it is not a go pill).
    if (variant === 'done' && !document.querySelector('.fr-circle-foot .fr-make')) out.push('done: no Make the trip in the foot');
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
    const r = await inspect(page, SHEET[v]);
    // The QR's drawing loads its own chunk: give it the time a person would.
    if (v === 'invite') await page.locator('.fr-inv .tg-qr svg').first().waitFor({ timeout: 5000 }).catch(() => {});
    const st = await stateRules(page, v, lang);
    if (st.length) fails.push(`state: ${st.join(' | ')}`);
    if (HUBS.has(v) || v === 'groupsnew') {
      const hb = await hubRules(page, v);
      if (hb.length) fails.push(`group page: ${hb.join(' | ')}`);
    }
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
      // A reload keeps Decided with its next steps, not Klaar again.
      await page.reload({ waitUntil: 'domcontentloaded' });
      const dec = await page.locator('.f5-dec').waitFor({ timeout: 8000 }).then(() => true, () => false);
      const steps = await page.locator('.f5-dec-tiles .f5-dt').count();
      const make = await page.locator('.fr-make').count();
      if (!dec || steps < 2 || make) fails.push(`after a reload: Decided ${dec}, ${steps} next steps, Make the trip ${make}`);
      // The owner's menu on the group's page has no Leave (no handing over exists).
      // Owner note 67 m: Besloten has a way back, to the group's page.
      await page.locator('.f5-dec-bar .f4-disc').first().click();
      await page.locator('.f4-hub .f4-disc[aria-haspopup="menu"]').click();
      await page.waitForTimeout(500);
      const rows = await page.locator('.mte-menu .mte-mrow').count();
      const danger = await page.locator('.mte-menu .mte-mrow.is-danger').count();
      if (rows < 1 || danger) fails.push(`owner menu: ${rows} rows, ${danger} Leave`);
      await page.keyboard.press('Escape');
    }
    if (v === 'groupstyle') {
      // Lane G: one figure for the group's style. The style card's day is
      // the day Waar prints for the leading place (the same pricer, headcount
      // and window); Plan's card is held by tests/groupTripStyle.test.mjs,
      // as the mock cannot make Ana's trip.
      const card = await page.locator('.f4g-now .stp-card-val').first().textContent().catch(() => '');
      await page.goto(`http://127.0.0.1:${PORT}/${VARIANTS.wheremember.replace('friendsmock&', 'friendsmock=groupstyle&')}`, { waitUntil: 'domcontentloaded' });
      // Round 5 (comp v13 F): the leading place opens full screen; its stay
      // tile prints the day figure under the nights.
      await page.locator('.f5t-rank.is-first .f5t-rank-row').click({ timeout: 25000 });
      await page.locator('.f5t-place .f5t-tiles').waitFor({ timeout: 8000 });
      const facts = await page.locator('.f5t-place .f5t-tile small.num').allTextContents().catch(() => []);
      const digits = (s) => String(s || '').replace(/\D/g, '');
      const day = facts.find((x) => /€/.test(x));
      if (!day || !digits(card) || digits(day) !== digits(card)) fails.push(`group style figure: the card prints "${card}", Waar "${day || 'none'}"`);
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
      // Round 4: a member leaves from Wie's last line: the undo line; Undo keeps the circle.
      const leave = page.locator('.f4s-leave .f4s-quiet');
      if ((await leave.count()) !== 1) fails.push(`Wie: ${await leave.count()} Leave lines`);
      else {
        await leave.click();
        const line = await page.locator('[data-fr="dline"]').first().innerText({ timeout: 3000 }).catch(() => '');
        if (lang === 'en' && !/^You left /.test(line.trim())) fails.push(`leave line: "${line}"`);
        const undo = page.locator('[data-fr="dline"] button').first();
        if (!(await undo.count())) fails.push('leave line has no Undo');
        else {
          await undo.click();
          await page.waitForTimeout(800);
          if (!/tg=c-family/.test(page.url()) || !(await page.locator('.f4s-who').count())) fails.push('Undo did not keep the circle');
        }
      }
    }
    if (v === 'decided') {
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

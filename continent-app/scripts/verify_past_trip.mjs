// Headless check of "Add a past trip" in the Saved-trips panel: a trip that
// already happened is typed in and must come back as an ordinary record card,
// with the map, the ledger and the flags it would have had if Viantra had
// planned it.
//   1. Guest device: the record is empty, the form fills in, the saved trip
//      appears as a visited card with its dates, and the ledger counts it.
//   2. The card survives a reload (it lives on the device, not in state).
//   3. Mobile width: the form fits, no sideways scroll.
// K1 (owner 2026-12-09): the form is a sheet in three steps (places, dates,
// the trip card) and six optional detail tiles, each its own screen.
// Run from inside continent-app/:  node scripts/verify_past_trip.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

// CARTA_PORT points the check at a server already running (T390: the design
// waves run one Vite per worktree); without it the old fixed port stands.
const PORT = Number(process.env.CARTA_PORT) || 4191;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = 'scripts/shots';
mkdirSync(SHOTS, { recursive: true });

const isUp = async () => {
  try { return (await fetch(BASE)).ok; } catch { return false; }
};
let srv = null;
const waitForServer = async () => {
  if (await isUp()) return;
  srv = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
    shell: true, stdio: 'ignore',
  });
  for (let i = 0; i < 60; i += 1) {
    if (await isUp()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('vite preview never came up');
};

// One past trip on Your Europe (K1 checkpoint E): a photo in its year's row.
const TRIP = '.mt-pyear .mte-pc';

const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };
const ok = (msg) => console.log('  ok:', msg);

const enterApp = async (page) => {
  try {
    await page.getByRole('button', { name: 'Continue without an account' }).click({ timeout: 12000 });
  } catch { /* auth not configured in this build */ }
  for (const label of ['Explore the map', 'Open the app', 'Got it']) {
    try { await page.getByRole('button', { name: label }).first().click({ timeout: 3000 }); } catch { /* not shown */ }
  }
  await page.waitForTimeout(600);
};

const openSaved = async (page) => {
  const btn = page.locator('.header-nav-item, .bottom-nav-item')
    .filter({ hasText: /^(Saved trips|My trips)$/ }).locator('visible=true').first();
  await btn.waitFor({ timeout: 25000 });
  await btn.click();
  await page.locator('.saved-trips-panel').waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
};

const openVisited = async (page) => {
  await page.locator('.mytrips [role="tab"]:visible').nth(2).click();
  await page.waitForTimeout(400);
};

// Walk the calendar back to a month in the past and click a day in it.
const pickPastDate = async (page, which, monthsBack, day) => {
  const cell = page.locator('.ptr-range .ptr-range-c').nth(which);
  await cell.locator('.date-field-trigger').click();
  const cal = page.locator('.cal').last();
  await cal.waitFor({ timeout: 5000 });
  for (let i = 0; i < monthsBack; i += 1) {
    await cal.getByRole('button', { name: 'Previous month' }).click();
    await page.waitForTimeout(80);
  }
  // Not `.outside`: the six-week grid pads with the neighbouring months' days,
  // so a plain "3" can belong to the month before the one on show.
  await cal.locator('.cal-day:not(.outside)').filter({ hasText: new RegExp(`^${day}$`) })
    .first().click();
  await page.waitForTimeout(250);
};

const run = async () => {
  await waitForServer();
  const browser = await chromium.launch();

  // ── 1. Guest device: log a past trip and read it back ──
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => fail(`page error: ${e.message}`));
  await page.addInitScript(() => localStorage.setItem('continent.homeSeen.v1', '1'));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await enterApp(page);
  await openSaved(page);
  await openVisited(page);

  // One way in at a time (T390, brief V3-6): while the record is empty the
  // heading's button waits and the empty state's invitation is the entry.
  const addBtn = page.locator('button:visible')
    .filter({ hasText: /past trip/i }).first();
  if (!await addBtn.count()) fail('no "Add a past trip" button on the Visited tab');
  await addBtn.click();
  const form = page.locator('.fsheet.ptr-sheet .ptr');
  await form.waitFor({ timeout: 5000 });
  ok('the sheet opens from the record');
  const foot = form.locator('.ptr-foot button');
  const step = () => form.getAttribute('data-step');
  if (!await foot.isDisabled()) fail('Next is open before a place is chosen');

  // Step 1: two cities, typed and picked out of the catalogue.
  const search = form.locator('.pasttrip-search input');
  // Owner 2026-12-09: a place is found by its name in any language.
  for (const [typed, want] of [['Gent', /^Ghent/], ['Gand', /^Ghent/], ['Keulen', /^Cologne|^Köln/], ['Lissabon', /^Lisbon/], ['Ghent', /^Ghent/]]) {
    await search.fill(typed);
    await page.waitForTimeout(400);
    const first = (await form.locator('.pasttrip-result-city').first().innerText().catch(() => '')).trim();
    if (!want.test(first)) fail(`"${typed}" leads with "${first}", not ${want}`);
  }
  ok('other languages\' names find the place (Gent, Gand, Keulen, Lissabon)');
  for (const city of ['Salzburg', 'Munich']) {
    await search.fill(city);
    await page.waitForTimeout(300);
    const hit = form.locator('.pasttrip-result').filter({ hasText: city }).first();
    if (!await hit.count()) { fail(`no catalogue match for ${city}`); continue; }
    await hit.click();
    await page.waitForTimeout(150);
  }
  const stops = await form.locator('.ptr-stop-t b').allInnerTexts();
  if (stops.length !== 2) fail(`expected 2 places, got ${stops.length}: ${stops.join(', ')}`);
  else ok(`places picked: ${stops.join(', ')}`);
  // Anywhere off the catalogue is offered, without calling the geocoder here.
  await search.fill('Lokeren');
  await page.waitForTimeout(300);
  if (!await form.locator('.pasttrip-ghost').filter({ hasText: 'Lokeren' }).count()) {
    fail('no way to add a place the catalogue does not hold');
  } else ok('a place off the catalogue can be looked up');
  await search.fill('');
  await foot.click();
  await page.waitForTimeout(300);
  if (await step() !== 'dates') fail(`Next did not lead to the dates (step ${await step()})`);

  // Step 2: a window that ended before today, last month the 3rd to the 7th.
  await pickPastDate(page, 0, 1, 3);
  await pickPastDate(page, 1, 1, 7);
  const note = await form.locator('.ptr-nights').innerText().catch(() => '');
  if (!/night/i.test(note)) fail(`no nights read-out after picking dates (saw "${note}")`);
  else ok(`dates read back as "${note.replace(/\s+/g, ' ')}"`);
  // Nights: move one off the first city, the trip's own length must not change.
  const vals = form.locator('.ptr-split .pasttrip-stepper-val');
  const nightsBefore = await vals.allInnerTexts();
  await form.locator('.ptr-split-r').first().locator('.pasttrip-stepper button').first().click();
  const nightsAfter = await vals.allInnerTexts();
  const sum = (l) => l.reduce((n, v) => n + Number(v), 0);
  if (sum(nightsBefore) !== sum(nightsAfter) || nightsBefore[0] === nightsAfter[0]) {
    fail(`nights stepper did not move a night between cities: ${nightsBefore} -> ${nightsAfter}`);
  } else ok(`nights per city: ${nightsAfter.join(' + ')}`);
  await foot.click();
  await page.waitForTimeout(300);
  if (await step() !== 'trip') fail(`Next did not lead to the trip card (step ${await step()})`);

  // Step 3: the trip card, saveable as it is; the six details are tiles.
  const tiles = form.locator('.ptr-tile');
  if (await tiles.count() !== 6) fail(`expected 6 detail tiles, got ${await tiles.count()}`);
  else ok('the trip card offers six optional details');
  if (await foot.isDisabled()) fail('save stays disabled with places and past dates filled in');
  const openTile = async (title) => {
    await tiles.filter({ hasText: title }).first().click();
    await page.waitForTimeout(200);
  };
  const doneTile = async () => { await foot.click(); await page.waitForTimeout(200); };

  await openTile('Travel party');
  await form.locator('.ptr-split-r').first().locator('.pasttrip-stepper button').last().click();
  await form.locator('.pasttrip-ghost').filter({ hasText: /Add/ }).first().click();
  await form.locator('.pasttrip-listrow .pasttrip-input').last().fill('Anna');
  await doneTile();

  await openTile('Getting around');
  await form.locator('.pasttrip-mode').first().click(); // by air to the first city
  await doneTile();

  await openTile('Stays');
  await form.locator('.pasttrip-stay .pasttrip-input').first().fill('Hotel Elefant');
  await form.locator('.pasttrip-select').first().selectOption('hotel');
  await doneTile();

  await openTile('Costs');
  const amounts = form.locator('.ptr-amt');
  await amounts.nth(0).fill('180');
  await amounts.nth(1).fill('320');
  await amounts.nth(2).fill('140');
  const total = await form.locator('.ptr-tot b').first().innerText();
  if (!/640/.test(total)) fail(`spend total should be 640, read "${total}"`);
  else ok(`spend totals to ${total}`);
  await doneTile();

  await openTile('Impression');
  await form.locator('.pasttrip-rate').nth(7).click(); // 8/10
  await form.locator('.pasttrip-textarea').fill('Rain every afternoon, and the best schnitzel of my life.');
  const hlRow = form.locator('.pasttrip-listrow').last();
  await hlRow.locator('input').fill('The fortress at dusk');
  await hlRow.locator('button').click();
  if (await form.locator('input[value="The fortress at dusk"]').count() !== 1) {
    fail('the highlight did not land in the list');
  } else ok('highlights, rating and story taken');
  await doneTile();

  await openTile('Photos');
  await form.locator('.pasttrip-file').setInputFiles('scripts/fixtures/past_trip_photo.png');
  await page.waitForTimeout(400);
  if (await form.locator('.pasttrip-photo img').count() !== 1) fail('the photo did not attach');
  else {
    const src = await form.locator('.pasttrip-photo img').first().getAttribute('src');
    if (!/^data:image\/jpeg/.test(src || '')) fail('the photo was not downscaled to a jpeg data url');
    else ok('a photo attaches, downscaled, and becomes the cover');
  }
  await doneTile();

  const done = await form.locator('.ptr-tile.is-done').count();
  if (done !== 6) fail(`${done} of 6 tiles read as filled after filling all six`);
  else ok('every tile reads as filled');
  await page.screenshot({ path: `${SHOTS}/past_trip_form.png`, fullPage: false });
  await foot.click();
  await page.waitForTimeout(900);

  if (await page.locator('.fsheet.ptr-sheet').count()) fail('the sheet stayed open after saving');
  // K1 (reel tabs v2, checkpoint E, commit 10): a past trip is a photo in its
  // year's row on Your Europe (`.mt-pyear .mt-sliv-s`); the open one carries
  // its name and, under it, its nights, its month and the grade in words.
  const cards = page.locator(TRIP);
  if (await cards.count() !== 1) fail(`expected 1 visited card, got ${await cards.count()}`);
  else {
    const text = await cards.first().innerText();
    // The photo carries the trip's name: an unnamed trip is named after its
    // countries (pastTrip.defaultPastLabel); its cities are in its memory (below).
    if (!/Austria & Germany/.test(text)) fail(`saved card does not carry the trip's name: ${text}`);
    // The card says when: its nights and its month, under the name.
    // Round 5: the nights in the photo's pill, the month under the name.
    const meta = [await cards.first().locator('.mte-pc-figs').innerText().catch(() => ''), await cards.first().locator('.mte-lc-sub').innerText().catch(() => '')].join(' ');
    const month = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 3)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
    if (!/\d+ nights?/.test(meta) || !meta.includes(month)) fail(`saved card carries no dates: "${meta}" (want nights and ${month})`);
    else ok(`card reads: ${text.replace(/\n/g, ' | ')}`);
  }
  // The cover is the traveller's own photo, downscaled to a jpeg.
  const cardPhoto = await page.locator(`${TRIP} .mte-lc-ph img`).first().getAttribute('src').catch(() => '');
  if (!/data:image\/jpeg/.test(cardPhoto || '')) fail('the card did not take your own photo as its cover');
  else ok('the card wears your photograph');

  // The ledger is the counter's figure and the countries on the map (the flag
  // strip went with G12): Austria and Germany are on it after the trip.
  const stage = page.locator('[data-mte="europe-stage"]');
  if (!await stage.count()) fail('no record map after logging a trip');
  else ok('record map is there');
  // Owner 2026-12-22 (note 86): below 1024 px the stage is the passport's cover, which opens the
  // countries as stamps; from 1024 px the counter stands above the map.
  const cover = stage.locator('[data-mte="europe-open"]');
  let been = [];
  let figure = 0;
  if (await cover.count()) {
    figure = Number(await cover.locator('.rz-pass-top b').textContent());
    await cover.click();
    await page.waitForTimeout(900);
    const stamps = await page.locator('.fsheet.mte-countries .mte-pp-st.is-trip .mte-pp-nm').allInnerTexts();
    been = ['Austria', 'Germany'].filter((c) => stamps.includes(c));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  } else {
    been = await page.evaluate(() => ['AT', 'DE'].filter((cc) => document.querySelector(`[data-mte="europe-stage"] path.mt-eumap-land.is-been[data-cc="${cc}"]`)));
    figure = Number(await stage.locator('.mte-cnt-big b').textContent().catch(() => '0'));
  }
  if (been.length !== 2 || figure < 2) fail(`ledger did not count the trip: ${been.join(', ')} on the record, figure ${figure}`);

  else ok(`ledger counts the logged trip: ${been.join(', ')}, ${figure} countries`);

  // ── The card carries what was entered, and opens the trip back up ──
  // The grade reads on the photo in words; the spend is in the memory's receipt.
  // Round 8: the grade is the ring beside the figure, named for a screen reader.
  const footerText = await page.locator(`${TRIP} [data-mte="grade"], ${TRIP} [data-mte="give-grade"]`).first().getAttribute('aria-label').catch(() => '');
  if (!/8/.test(footerText || '')) {
    fail(`card does not summarise the memory: "${footerText}"`);
  } else ok(`card summary reads: ${footerText.replace(/\n/g, ' ')}`);
  // Owner 2026-12-09: a tap opens the trip in the sheet it was added in, on
  // its trip card; nothing opens under the card and Plan again is gone.
  await page.locator(`${TRIP} .mte-lc-name button`).first().click();
  const editForm = page.locator('.fsheet.ptr-sheet .ptr');
  await editForm.waitFor({ timeout: 5000 });
  if (await page.locator('.mt-pgrid-open .memo, .atlas-prow-open').count()) fail('a section still opens under the card');
  const sheetText = await editForm.innerText();
  for (const [what, re] of [
    ['the spend', /640/],
    ['who came', /Anna/],
    ['where you slept', /Hotel Elefant/],
  ]) {
    if (!re.test(sheetText)) fail(`the trip card is missing ${what}`);
  }
  ok('the tap opens the trip card with what was entered');
  await page.screenshot({ path: `${SHOTS}/past_trip_memory.png` });

  // ── Editing it keeps the same trip: it opens on the trip card ──
  if (await editForm.getAttribute('data-step') !== 'trip') fail('edit did not open on the trip card');
  if (await editForm.locator('.ptr-tile.is-done').count() !== 6) fail('edit did not prefill the details');
  await editForm.locator('.ptr-pen').click();
  await editForm.locator('.ptr-card-name').fill('Alpine summer');
  await editForm.locator('.ptr-card-name').press('Enter');
  await editForm.locator('.ptr-foot button').click();
  await page.waitForTimeout(800);
  if (await page.locator(TRIP).count() !== 1) {
    fail('editing a logged trip made a second one');
  } else {
    const renamed = await page.locator(TRIP).first().innerText();
    if (!/Alpine summer/.test(renamed)) fail(`the rename did not stick: ${renamed}`);
    else ok('editing rewrites the same trip');
  }
  await page.screenshot({ path: `${SHOTS}/past_trip_record.png`, fullPage: true });

  // ── 2. It survives a reload ──
  await page.reload({ waitUntil: 'domcontentloaded' });
  await enterApp(page);
  await openSaved(page);
  await openVisited(page);
  if (await page.locator(TRIP).count() !== 1) {
    fail('the logged trip did not survive a reload');
  } else ok('the logged trip survives a reload');
  await ctx.close();

  // ── 3. Phone width ──
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-GB' });
  const mpage = await mctx.newPage();
  mpage.on('pageerror', (e) => fail(`page error (mobile): ${e.message}`));
  await mpage.addInitScript(() => localStorage.setItem('continent.homeSeen.v1', '1'));
  await mpage.goto(BASE, { waitUntil: 'domcontentloaded' });
  await enterApp(mpage);
  await openSaved(mpage);
  await openVisited(mpage);
  // An empty record's one entry is the empty state's invitation (T390).
  await mpage.locator('button:visible').filter({ hasText: /past trip/i }).first().click();
  await mpage.locator('.fsheet.ptr-sheet .ptr').waitFor({ timeout: 5000 });
  await mpage.waitForTimeout(300);
  const overflow = await mpage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 1) fail(`sideways scroll of ${overflow}px with the form open`);
  else ok('no sideways scroll on a phone');
  await mpage.screenshot({ path: `${SHOTS}/past_trip_form_mobile.png`, fullPage: false });
  await mctx.close();

  // ── 4. The account shape, through the ?savedmock seam: a logged trip is a
  //      trip plan there, and must render as one more record card. ──
  const actx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' });
  const apage = await actx.newPage();
  apage.on('pageerror', (e) => fail(`page error (mock): ${e.message}`));
  await apage.goto(`${BASE}/?savedmock`, { waitUntil: 'domcontentloaded' });
  await enterApp(apage);
  await openSaved(apage);
  await openVisited(apage);
  const before = await apage.locator(TRIP).count();
  await apage.locator('button:visible').filter({ hasText: /past trip/i }).first().click();
  const mform = apage.locator('.fsheet.ptr-sheet .ptr');
  await mform.waitFor({ timeout: 5000 });
  await mform.locator('.pasttrip-search input').fill('Porto');
  await apage.waitForTimeout(300);
  await mform.locator('.pasttrip-result').filter({ hasText: 'Porto' }).first().click();
  await mform.locator('.ptr-foot button').click();
  await pickPastDate(apage, 0, 2, 4);
  await pickPastDate(apage, 1, 2, 9);
  await mform.locator('.ptr-foot button').click();
  await apage.waitForTimeout(300);
  await mform.locator('.ptr-foot button').click();
  await apage.waitForTimeout(700);
  const after = await apage.locator(TRIP).count();
  if (after !== before + 1) fail(`mock account path: ${before} cards became ${after}`);
  else {
    // The record is sorted by end date, so the logged trip sits wherever its
    // dates put it, not necessarily on top. A thin sliver shows its photo
    // only; its name is its accessible name.
    const named = await apage.evaluate((sel) => [...document.querySelectorAll(sel)]
      .map((e) => `${e.innerText} ${e.getAttribute('aria-label') || ''}`.replace(/\s+/g, ' ').trim())
      .find((s) => /Portugal/.test(s)) || '', TRIP);
    if (!named) fail('logged account trip is not named after its country');
    else ok(`account-shaped card reads: ${named}`);
  }
  await apage.screenshot({ path: `${SHOTS}/past_trip_account.png`, fullPage: true });
  await actx.close();

  await browser.close();
  if (srv) srv.kill();
  console.log(process.exitCode ? 'verify_past_trip: FAILED' : 'verify_past_trip: PASS');
};

run().catch((e) => { console.error(e); process.exit(1); });

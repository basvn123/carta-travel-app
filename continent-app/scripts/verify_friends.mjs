// Headless check of Friends, the page as it is now (K1: a place in the dock
// and the header, `?tab=together`), driven through the `?friendsmock` seam
// (src/together/friendsMock.js): no session, no network, nothing reaches a
// database. Needs a build with VITE_E2E_SEAMS=1 served with the data:
//
//   CARTA_PORT=5941 node scripts/verify_friends.mjs      (from continent-app/)
//
// The promises, kept from the account-panel version (phase 4 of
// docs/SHARING_FRIENDS_BUILD.md), each on today's page:
//   1. A guest is shown a way in, never anybody's data; a destination page
//      carries no friends line for a guest.
//   2. Your own handle is on the Add screen, copies with one tap, and sharing
//      hands over a LINK (#friend=<handle>), not a string to retype.
//   3. An unknown handle is refused without naming anybody; the field
//      normalises what is typed; somebody you already have a link with
//      cannot be asked twice.
//   4. A found handle can be asked, and is then waiting, never a friend.
//   5. An incoming request shows the person by name and accepts: the card
//      leaves, the count drops by one, the person is a friend.
//   6. A friend's page offers no edit and no Remove on their trip (Remove
//      the friend lives in "More"); their next trip offers Ask to join.
//   7. Privacy rule 2: no account id behind a name.
//   7c. A friend's page draws the countries as a map and the record counts
//      side by side, without a ranking.
//   9. No presence, no current location, no invented score.
//  10. One accent: every filled action on the home answers something that
//      waits on you; Invite is never filled while something waits.
//  11. The empty page hands over an action (Invite) that opens.
//  12. Co-planning: an invitation to help plan is answerable here, and says
//      what joining does NOT share.
//   8. Phone and desktop: the Friends place opens the page, it names itself,
//      no sideways scroll, and My trips replaces it.
//  T466. A destination page names a friend with a trip there, with a face,
//      and opens that trip in place.
// Not reachable through this seam: the rows written to the database (an ask
// inserted as pending, an accept patched to accepted) and the share panel's
// co-planner picker on My trips (a signed-in My trips). Shots go to
// SHOTS_DIR when it is set.
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = Number(process.env.CARTA_PORT) || 4195;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let failures = 0;
const fail = (msg) => { console.error('FAIL:', msg); failures += 1; process.exitCode = 1; };
const ok = (msg) => console.log('  ok:', msg);
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `friends-${name}.png`) }); };

const browser = await chromium.launch();

async function open(query, { width = 1360, height = 950 } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height }, locale: 'en-GB',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  await ctx.addInitScript(() => {
    localStorage.setItem('continent.homeSeen.v1', '1');
    localStorage.setItem('continent.lang.v1', 'en');
    localStorage.setItem('carta.welcomeSeen', '1');
    localStorage.setItem('carta.mapGuideDone', '1');
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => fail(`page error on ${query}: ${e.message.split('\n')[0]}`));
  await page.goto(`${BASE}/${query}`, { waitUntil: 'domcontentloaded' });
  return { ctx, page };
}
const panelText = (p) => p.locator('.tg-panel').innerText();

try {
  /* ---- 1. A guest ---- */
  {
    const { ctx, page } = await open('?tab=together&friendsmock=guest#friend=sam_m', { width: 390, height: 844 });
    await page.locator('.vr-out-go').waitFor({ timeout: 25000 });
    const text = await panelText(page);
    if (/Sam Martens|Ana Rocha|Jo Peeters/.test(text)) fail('a guest is shown a friend by name');
    else ok('a guest is shown a way in and nobody\'s data');
    if (!/@sam_m/.test(text)) fail('a held friend link is not named to a guest');
    else ok('a held friend link stays named until sign in');
    await shot(page, 'guest');
    await page.goto(`${BASE}/?o=CRL#dest=LIS`);
    await page.locator('.destp').first().waitFor({ timeout: 60000 });
    await page.waitForTimeout(1500);
    if (await page.locator('.tg-here').count()) fail('a guest sees a friends line on a destination page');
    else ok('a guest sees no friends line on a destination page');
    await ctx.close();
  }

  /* ---- 2, 3, 4. The Add screen ---- */
  {
    const { ctx, page } = await open('?tab=together&friendsmock&tv=add');
    await page.locator('.frn-look').waitFor({ timeout: 25000 });
    // K1 (checkpoint E): your link moved behind "Share my link instead",
    // which opens the Invite sheet (copy, share, the QR; plan P41).
    await page.locator('.tg-panel button', { hasText: /^Share my link instead$/ }).first().click();
    await page.locator('.fr-inv').first().waitFor({ timeout: 5000 }).catch(() => {});
    await page.locator('.fr-inv-pill', { hasText: /^Copy link$/ }).first().click();
    await page.waitForTimeout(400);
    let clip = await page.evaluate(() => navigator.clipboard.readText());
    if (!/#friend=bas_v$/.test(clip)) fail(`Copy link put "${clip}" on the clipboard`);
    else ok('Copy link (from Share my link instead) hands over a link that opens your handle');
    // Headless Chromium has no navigator.share: the clipboard fallback runs.
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await page.locator('.fr-inv button', { hasText: /^Share my link$/ }).first().click();
    await page.waitForTimeout(400);
    clip = await page.evaluate(() => navigator.clipboard.readText());
    if (!/#friend=bas_v/.test(clip)) fail(`Share handed over "${clip}", not an invite link`);
    else ok('Share hands over an invite link, not a string to retype');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    if (await page.locator('.fr-inv').count()) fail('Escape did not close the Invite sheet on Add');
    else ok('Escape closes the Invite sheet on Add');

    const field = page.locator('.tg-panel input').first();
    const find = page.locator('.frn-look');
    await field.fill('nobody_here');
    await find.click();
    await page.waitForTimeout(700);
    let after = await panelText(page);
    if (!/no account/i.test(after)) fail(`an unknown handle reads: "${after.slice(0, 160).replace(/\n/g, ' | ')}"`);
    else if (/Mia|Kova/.test(after)) fail('refusing an unknown handle names somebody else');
    else ok('an unknown handle is refused plainly, naming nobody');

    await field.fill('MIA_K!!');
    if (await field.inputValue() !== 'mia_k') fail(`the field did not normalise: ${await field.inputValue()}`);
    else ok('the field normalises what is typed');
    await find.click();
    await page.locator('.tg-panel', { hasText: 'Mia Kovač' }).waitFor({ timeout: 8000 }).catch(() => {});
    after = await panelText(page);
    if (!/Mia Kovač/.test(after)) fail('a known handle is not found by name');
    else ok('a known handle is found, by name');
    const send = page.locator('.tg-panel button', { hasText: /send request/i }).first();
    if (!(await send.count())) fail('no Send request for a found handle');
    else {
      await send.click();
      await page.waitForTimeout(800);
      after = await panelText(page);
      if (!/sent|asked|waiting/i.test(after)) fail(`after Send request the screen reads: "${after.slice(0, 200).replace(/\n/g, ' | ')}"`);
      else ok('asking leaves the person waiting');
      // Back to the home in the same page: the seam keeps its state in memory.
      await page.locator('.fr-back').first().click();
      await page.locator('.fr-count').first().waitFor({ timeout: 25000 }).catch(() => fail('back from Add did not reach the home'));
      await page.waitForTimeout(600);
      // K1 (checkpoint E): the strip shows people at every width (the roster
      // went): the asked person stands there dashed with "Asked", never as a friend.
      const asked = await page.locator('.fr-sface.is-pending').filter({ hasText: 'Mia' }).allInnerTexts();
      const asFriend = await page.locator('.fr-sface.is-friend').filter({ hasText: 'Mia' }).count();
      if (!asked.some((x) => /Asked/.test(x)) || asFriend) fail(`the asked person is not shown as waiting: ${JSON.stringify(asked)}, as a friend ${asFriend}`);
      else ok('the asked person is shown as waiting (Asked), not as a friend');
    }

    // Back to Add in the same page (the seam keeps its state in memory).
    await page.locator('.fr-sface.is-me').first().click().catch(() => {});
    await page.goto(`${BASE}/?tab=together&friendsmock&tv=add`);
    await page.locator('.frn-look').waitFor({ timeout: 25000 }).catch(() => fail('Add did not open a second time'));
    await page.locator('.tg-panel input').first().fill('sam_m');
    await page.locator('.frn-look').click();
    await page.waitForTimeout(700);
    after = await panelText(page);
    if (!/already/i.test(after)) fail(`asking an existing friend reads: "${after.slice(0, 200).replace(/\n/g, ' | ')}"`);
    else ok('somebody you already have a link with cannot be asked twice');
    await shot(page, 'add');
    await ctx.close();
  }

  /* ---- 5, 9, 10, 12. The home ---- */
  {
    const { ctx, page } = await open('?tab=together&friendsmock');
    await page.locator('.fr-count').first().waitFor({ timeout: 25000 });
    await page.waitForTimeout(800);
    const home = await panelText(page);
    for (const [what, re] of [
      ['a presence state', /\bonline\b|last seen/i],
      ['a current location', /currently in|current location/i],
      ['an invented score', /profile score|global rank|% match/i],
    ]) {
      if (re.test(home)) fail(`the Friends page shows ${what}`);
    }
    ok('no presence, no current location, no invented score');

    // The answers are the cards' small buttons (K1, checkpoint E).
    // The days together's own pill, "Plan a day together", is the picture's
    // one go pill (friends-home.png) and is not an answer.
    const filled = await page.locator('.tg-panel .btn-primary:visible:not(.fr-meet-acts .btn-go), .tg-panel .fr-mini:not(.fr-mini-q):not(.fr-mini-ok):visible').allInnerTexts();
    const stray = filled.map((x) => x.trim()).filter((x) => !/^(Accept|Join|Vote|Settle up)$/.test(x));
    if (!filled.length) fail('nothing waits on the rich home, so the accent rule is not tested');
    else if (stray.length) fail(`a filled control that answers nothing waiting: ${JSON.stringify(stray)}`);
    else ok(`the accent is only on answers to what waits (${filled.length})`);
    const invite = page.locator('.tg-panel button', { hasText: /^Invite( a friend)?$/ }).first();
    if (await invite.count() && /btn-primary/.test(await invite.getAttribute('class'))) fail('Invite is filled while something waits');
    else ok('inviting stays quiet while something waits');

    // 12. The co-plan invitation, answerable here. The home shows two waiting
    // rows (friends-home.png); the rest open with "All n".
    const allN = page.locator('.tg-panel .fr-wait .fr-all').first();
    if (await allN.count() && (await allN.getAttribute('aria-expanded')) !== 'true') { await allN.click(); await page.waitForTimeout(400); }
    const co = page.locator('.tg-panel .fr-req').filter({ hasText: /invites you to/ }).first();
    if (!(await co.count())) fail('no co-plan invitation on the rich home');
    else {
      const coText = await co.innerText();
      if (!/Jo/.test(coText) || !(await co.locator('button', { hasText: /^Join$/ }).count())) fail(`the co-plan invitation is not answerable: "${coText.replace(/\n/g, ' | ')}"`);
      else ok('an invitation to co-plan names who asked and has Join');
      // What joining leaves with its owner is one tap away, in the row's "..." sheet.
      await co.locator('.fr-req-more').click();
      const sheetText = await page.locator('.mte-menu-sheet').first().innerText({ timeout: 4000 }).catch(() => '');
      if (!/does not share/i.test(sheetText)) fail('the co-plan invitation does not say what joining leaves with its owner');
      else ok('and it states what joining does NOT share');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }

    // 5. Accepting Léa.
    const count = async () => Number((await page.locator('.fr-count').first().textContent().catch(() => '0')) || 0);
    const c0 = await count();
    const card = page.locator('.tg-panel .fr-req').filter({ hasText: 'Léa Dubois wants to be friends' }).first();
    if (!(await card.count())) fail('the incoming request does not name the person');
    else {
      ok('an incoming request names the person');
      await card.locator('button', { hasText: /^Accept$/ }).click();
      // The card stays until the answer is in and says so on the button.
      await page.waitForTimeout(250);
      const said = await card.locator('.fr-mini.fr-mini-ok').innerText().catch(() => '');
      if (!/Friends/.test(said)) fail(`Accept did not show its done word on the button ("${said}")`);
      else ok('Accept shows a tick and "Friends" on the button before the card leaves');
      await page.waitForTimeout(1400);
      const c1 = await count();
      if (await page.locator('.tg-panel .fr-req').filter({ hasText: 'Léa Dubois wants to be friends' }).count()) fail('the accepted request stayed on the page');
      else if (c1 !== c0 - 1) fail(`accepting moved the count from ${c0} to ${c1}`);
      else ok(`accepting takes the card away and the count from ${c0} to ${c1}`);
      const friends = await page.locator('.fr-sface.is-friend').allInnerTexts();
      if (!friends.some((f) => /Léa|Dubois/.test(f))) fail('the accepted person is not among the friends');
      else ok('and the person is a friend now');
    }
    await shot(page, 'home');
    await ctx.close();
  }

  /* ---- 6, 7, 7c. A friend ---- */
  {
    const { ctx, page } = await open('?tab=together&friendsmock&tv=friend&tg=u-sam');
    await page.locator('.tg-panel h1, .tg-panel h2').first().waitFor({ timeout: 25000 });
    await page.waitForTimeout(800);
    const text = await panelText(page);
    if (!/Sam Martens/.test(text)) fail('a friend\'s page does not name the friend');
    else ok('a friend\'s page names the friend');
    const edits = await page.locator('.tg-panel button:visible').allInnerTexts();
    const bad = edits.filter((x) => /^(Edit|Remove|Delete)\b/i.test(x.trim()));
    if (bad.length) fail(`a friend's page offers ${JSON.stringify(bad)} on the page itself`);
    else ok('no edit and no Remove on a friend\'s trip');
    if (!(await page.locator('.tg-panel button', { hasText: /^Ask to join$/ }).count())) fail('the friend\'s next trip offers no Ask to join');
    else ok('their next trip offers Ask to join');
    const html = await page.locator('.tg-panel').innerHTML();
    if (/userId|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/.test(html)) fail('a friend\'s page carries an account id');
    else ok('names travel, account ids do not');
    if (!/Both\s*\d+/.test(text) || !/You\s*\d+/.test(text) || !/Sam\s*\d+/.test(text)) fail('the record is not counted side by side');
    else if (/rank|winner|beats/i.test(text)) fail('the record reads as a ranking');
    else ok('the record counts side by side, without a ranking');
    // The countries you both know as a picture (K1 C7: the Europe plate, `.fr-fmap`).
    await page.locator('.tg-panel .fr-fmap svg[role="img"]').first().waitFor({ timeout: 8000 }).catch(() => {});
    const map = await page.evaluate(() => {
      const el = document.querySelector('.tg-panel .fr-fmap svg[role="img"]');
      return el ? Math.round(el.getBoundingClientRect().height) : 0;
    });
    if (map < 80) fail(`a friend's countries draw no map (${map} px)`);
    else ok(`a friend's countries draw as a map, ${map} px tall`);
    // Remove the friend lives in More.
    await page.locator('.tg-panel button[aria-label="More"]').first().click().catch(() => {});
    await page.waitForTimeout(500);
    const more = await page.locator('body').innerText();
    if (!/Remove/i.test(more) || !/Block/i.test(more)) fail('More holds no Remove and Block');
    else ok('More holds Remove and Block');
    // K1 C7: Block asks first; Keep closes and nothing is sent.
    await page.locator('[role="menuitem"]', { hasText: /^Block / }).first().click().catch(() => {});
    await page.waitForTimeout(500);
    const ask = await page.locator('.fr-confirm').innerText().catch(() => '');
    if (!/Block Sam\?/.test(ask) || !/Keep Sam/.test(ask)) fail(`Block does not ask first: "${ask.slice(0, 120)}"`);
    else ok('Block asks first, with Keep Sam as the way out');
    await page.locator('.fr-confirm button', { hasText: /^Keep Sam$/ }).first().click().catch(() => {});
    await page.waitForTimeout(400);
    // Remove is the dark line with Undo; Undo keeps the friend.
    await page.locator('.tg-panel button[aria-label="More"]').first().click().catch(() => {});
    await page.waitForTimeout(400);
    await page.locator('[role="menuitem"]', { hasText: /^Remove$/ }).first().click().catch(() => {});
    await page.waitForTimeout(500);
    const undo = page.locator('[data-fr="dline"] button', { hasText: /^Undo$/ }).first();
    if (!(await undo.count())) fail('Remove shows no dark line with Undo');
    else {
      await undo.click();
      await page.waitForTimeout(7000);
      const still = await panelText(page);
      if (!/Sam Martens/.test(still)) fail('Undo after Remove did not keep the friend');
      else ok('Remove shows the dark line; Undo keeps the friend (nothing sent)');
    }
    await shot(page, 'friend');
    await ctx.close();
  }

  /* ---- 11. The empty page ---- */
  {
    const { ctx, page } = await open('?tab=together&friendsmock=empty');
    // K1 (Friends C5, friends-empty.png): the state screen's go pill "Invite a friend".
    const go = page.locator('.tg-panel .fr-first .btn-primary', { hasText: /^Invite a friend$/ }).first();
    await go.waitFor({ timeout: 25000 }).catch(() => {});
    if (!(await go.count())) fail('the empty page explains and offers nothing to press');
    else {
      ok('the empty page hands over an action: Invite');
      await go.click();
      await page.waitForTimeout(800);
      const opened = await page.locator('[role="dialog"]:visible, .frn-look:visible').count();
      if (!opened) fail('Invite on the empty page opens nothing');
      else ok('and Invite opens');
    }
    await shot(page, 'empty');
    await ctx.close();
  }

  /* ---- 8. The Friends place, phone and desktop ---- */
  for (const [width, height] of [[390, 844], [1360, 950]]) {
    const { ctx, page } = await open('?friendsmock&o=CRL', { width, height });
    const place = page.locator('[data-nav="together"]:visible').first();
    await place.waitFor({ timeout: 60000 });
    await place.click();
    await page.locator('.tg-panel h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    const h1 = await page.locator('.tg-panel h1').first().innerText().catch(() => '');
    if (!/Friends/i.test(h1)) fail(`${width}: the Friends place does not open a page named Friends ("${h1}")`);
    else ok(`${width}: the Friends place opens the page, and it names itself`);
    await page.waitForTimeout(600);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) fail(`${width}: the page scrolls sideways by ${overflow}px`);
    else ok(`${width}: no sideways scroll`);
    await shot(page, `place-${width}`);
    await page.locator('[data-nav="trips"]:visible').first().click({ timeout: 15000 });
    await page.locator('.saved-trips-panel').waitFor({ timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(500);
    if (!(await page.locator('.saved-trips-panel').count())) fail(`${width}: My trips did not open from its place`);
    else if (await page.locator('.tg-panel:visible').count()) fail(`${width}: Friends stayed open under My trips`);
    else ok(`${width}: My trips replaces Friends`);
    await ctx.close();
  }

  /* ---- T466. Friends on a destination page ---- */
  {
    const { ctx, page } = await open('?friendsmock&o=CRL#dest=LIS');
    await page.locator('.destp').first().waitFor({ timeout: 60000 });
    const here = page.locator('.tg-here').first();
    await here.waitFor({ timeout: 20000 }).catch(() => {});
    if (!(await here.count())) fail('Lisbon\'s page does not name the friends with a trip there');
    else {
      const hereText = await here.innerText();
      if (!/Sam|Ana|Jo/.test(hereText)) fail(`the friends line names nobody: "${hereText}"`);
      else ok(`a destination page names a friend with a trip there: "${hereText.split('\n').slice(0, 2).join(' | ')}"`);
      if (!(await here.locator('.tg-face-link').count())) fail('the friends line has no face');
      else ok('with a face');
      const trip = here.locator('.tg-here-trip').first();
      if (await trip.count()) {
        await trip.click();
        await page.waitForTimeout(1500);
        if ((await trip.getAttribute('aria-expanded')) !== 'true') fail('the friend trip does not open on the destination page');
        else ok('and the trip opens in place');
        // 7c. A friend's trip as a map: the seam does not answer
        // getFriendTrip (auth/FriendTripPanel reads the database), so the
        // opened trip says it could not be read. Said, not passed.
        if (await here.locator('.ftrip-map').count()) {
          const box = await here.locator('.ftrip-map').first().boundingBox().catch(() => null);
          if (!box || box.height < 80) fail(`the opened friend trip's map collapsed: ${JSON.stringify(box)}`);
          else ok(`the opened friend trip draws a map, ${Math.round(box.height)} px tall`);
        } else console.log('  not proven here: the opened friend trip\'s map (the seam has no friend trip to read)');
        const leaked = await here.evaluate((el) => /userId|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/.test(el.innerHTML));
        if (leaked) fail('the friends line carries an account id');
        else ok('the friends line carries no account id');
      }
      await here.scrollIntoViewIfNeeded().catch(() => {});
      await shot(page, 'destination');
    }
    await ctx.close();
  }
} catch (e) {
  fail(`run: ${e.message.split('\n')[0]}`);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');

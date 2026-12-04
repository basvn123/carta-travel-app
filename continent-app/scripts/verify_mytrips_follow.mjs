/**
 * K1 commit 7 (mytrips-saved, -swiped; the sheet as the owner's time graph,
 * 2026-12-03), run by verify_mytrips.mjs with the `lots` variant, whose
 * followed prices have one, two, three and four uneven points:
 * - the cards snap and the dots follow; a card's rings are its stored
 *   points, no more; one point shows no line and no change;
 * - the sheet's graph has a dot per stored point at its real date (the gaps
 *   between dots keep the gaps between dates), a line only with two or more,
 *   the change as the headline (none with one point), "since" a date with one;
 *   a tap on a dot shows its date and price in the chip; the unit follows the
 *   kind (a bed is "a night");
 * - signed out (the mocks are) the mail switch opens sign in and stays off;
 * - Stop following removes the card and says so on the dark line with Undo
 *   (owner's answer 9, 2026-12-04); Undo gives the card back with all its
 *   points; a second Stop is written to the store only when the line ends.
 *
 *   followChecks(browser, w, { open, showTab, AxeBuilder }) -> { w, fails }
 */
const P = '.saved-trips-panel';

async function openSheet(page, i) {
  const card = page.locator(`${P} [data-mte="follow"]`).nth(i);
  await card.evaluate((el) => el.parentElement.scrollTo({ left: el.offsetLeft - el.parentElement.offsetLeft, behavior: 'instant' }));
  await page.waitForTimeout(500);
  await card.click();
  const sheet = page.locator('[data-mte="follow-sheet"]');
  await sheet.waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  return sheet;
}

const closeSheet = async (page) => { await page.keyboard.press('Escape'); await page.waitForTimeout(500); };

export async function followChecks(browser, w, { open, showTab, AxeBuilder }) {
  const fails = [];
  const bad = (m) => fails.push(m);
  let { ctx, page } = await open(browser, 'lots', w);
  try {
    await showTab(page, 1);
    await page.waitForTimeout(1500);
    const cards = await page.locator(`${P} [data-mte="follow"]`).evaluateAll((els) => els.map((e) => ({
      pts: Number(e.dataset.pts), rings: e.querySelectorAll('.mte-fline-p').length, line: !!e.querySelector('.mte-fline'),
      arrow: !!e.querySelector('.mte-fcard-big svg'), text: e.innerText.replace(/\s+/g, ' '),
    })));
    if (cards.length !== 4) bad(`${cards.length} followed cards`);
    for (const c of cards) {
      if (c.pts > 1 && c.rings !== c.pts) bad(`rings ${c.rings} for ${c.pts} points: ${c.text}`);
      if (c.pts === 1 && (c.line || c.arrow || c.rings)) bad(`one point draws a line or a change: ${c.text}`);
      if (!/€/.test(c.text)) bad(`no euro on ${c.text}`);
      if (/A bed in/.test(c.text) && !/a night/.test(c.text)) bad(`a bed without "a night": ${c.text}`);
    }
    for (const n of [1, 2, 4]) if (!cards.some((c) => c.pts === n)) bad(`no ${n}-point price in the mock`);
    // The picture leads with a price that moved and has a line (judge mytrips 2): one-point cards last.
    const firstOne = cards.findIndex((c) => c.pts < 2);
    if (firstOne >= 0 && cards.slice(firstOne).some((c) => c.pts >= 2)) bad(`a one-point card before a line: ${cards.map((c) => c.pts).join(',')}`);
    if (cards.some((c) => c.arrow) && !(cards[0]?.line && cards[0]?.arrow)) bad(`the first card has no line and change: ${cards[0]?.text}`);
    // One swipe: a card snaps to where the first stood and the second dot is on.
    const car = page.locator(`${P} [data-mte="fcar"]`);
    const left0 = await car.evaluate((el) => el.firstElementChild.getBoundingClientRect().left);
    await car.evaluate((el) => { el.scrollLeft = el.firstElementChild.getBoundingClientRect().width * 0.7; });
    await page.waitForTimeout(1000);
    const snap = await car.evaluate((el) => ({
      lefts: [...el.children].map((c) => c.getBoundingClientRect().left),
      on: [...el.parentElement.querySelectorAll('.mte-fdots i')].findIndex((i) => i.classList.contains('is-on')),
    }));
    if (snap.on !== 1) bad(`dots: dot ${snap.on} is on after one swipe`);
    if (Math.abs(snap.lefts[1] - left0) > 2) bad(`the second card did not snap (${Math.round(snap.lefts[1])} vs ${Math.round(left0)})`);
    await car.evaluate((el) => { el.scrollLeft = 0; });
    await page.waitForTimeout(600);
    // Each sheet: one, two and four points.
    for (const n of [1, 2, 4]) {
      const at = cards.findIndex((c) => c.pts === n);
      if (at < 0) continue;
      const sheet = await openSheet(page, at);
      const s = await sheet.evaluate((el) => {
        const g = el.querySelector('[data-mte="graph"]');
        const dots = [...el.querySelectorAll('.mte-graph .mte-fline-p')].map((c) => ({ x: Number(c.getAttribute('cx')), at: Number(c.dataset.at), eur: Number(c.dataset.eur) }));
        return {
          pts: Number(el.dataset.pts), dots, line: !!el.querySelector('.mte-graph .mte-fline-l'), change: el.querySelector('[data-mte="change"]')?.innerText || '',
          head: el.querySelector('.mte-fhead')?.innerText || '', xs: [...el.querySelectorAll('.mte-graph-x')].map((x) => x.textContent),
          h: g ? g.getBoundingClientRect().height : 0, gw: g ? g.getBoundingClientRect().width : 0, sw: el.getBoundingClientRect().width,
        };
      });
      if (s.dots.length !== s.pts) bad(`${n} points: ${s.dots.length} dots`);
      if (s.h < 160 || s.h > 230) bad(`${n} points: graph ${Math.round(s.h)} px high`);
      if (s.gw < s.sw * 0.8) bad(`${n} points: graph ${Math.round(s.gw)} of ${Math.round(s.sw)} px wide`);
      if (!s.xs.some((x) => /Today/.test(x))) bad(`${n} points: no "Today" on the time axis`);
      if (n === 1) {
        if (s.line || s.change) bad('one point draws a line or a change');
        if (!s.xs.some((x) => /^since /.test(x))) bad(`one point: no "since" date (${JSON.stringify(s.xs)})`);
      } else {
        if (!s.line) bad(`${n} points: no line`);
        if (!/€|Steady/.test(s.change)) bad(`${n} points: no change headline ("${s.head}")`);
        // Real dates: the gaps between dots keep the gaps between days.
        const d = s.dots;
        for (let i = 2; i < d.length; i++) {
          const want = (d[i].at - d[i - 1].at) / (d[1].at - d[0].at);
          const got = (d[i].x - d[i - 1].x) / (d[1].x - d[0].x);
          if (Math.abs(got - want) > 0.03 * Math.max(1, want)) bad(`${n} points: gap ${i} is ${got.toFixed(2)}, the dates say ${want.toFixed(2)}`);
        }
        if (d.some((p, i) => i && p.x <= d[i - 1].x)) bad(`${n} points: dots not in date order`);
      }
      if (n === 4) {
        if (!/a night/.test(s.head)) bad(`a bed's sheet without "a night" ("${s.head}")`);
        // A tap on the first dot shows its date and price.
        const g = sheet.locator('[data-mte="graph"]');
        const box = await g.boundingBox();
        await page.mouse.click(box.x + s.dots[0].x, box.y + 100);
        await page.waitForTimeout(300);
        const chip = await sheet.locator('[data-mte="graph-chip"]').innerText().catch(() => '');
        if (!chip.includes(`€${s.dots[0].eur}`)) bad(`the tap chip says "${chip}", not €${s.dots[0].eur}`);
        const ax = await new AxeBuilder({ page }).include('.fsheet.mte-follow-sheet').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        const serious = ax.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id);
        if (serious.length) bad(`axe on the sheet: ${serious.join(', ')}`);
        // Signed out: the switch opens sign in (App's requestAuth: the modal, or the "auth off" note on a build without auth) and stays off.
        await sheet.locator('[role="switch"]').click();
        await page.waitForTimeout(1200);
        const auth = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"], .fsheet, .confirm-toast')]
          .some((el) => el.getBoundingClientRect().height > 0 && !el.querySelector('[data-mte="follow-sheet"]')
            && (el.classList.contains('confirm-toast') || /sign in|log in|e-mail|email/i.test(el.innerText))));
        if (!auth) bad('signed out, the switch does not open sign in');
        const sw = await page.locator('[data-mte="follow-sheet"] [role="switch"]').getAttribute('aria-checked', { timeout: 500 }).catch(() => 'gone');
        if (sw === 'true') bad('signed out, the switch turned on');
      }
      if (await page.locator('[data-mte="follow-sheet"]').count()) await closeSheet(page);
    }
    await ctx.close();
    // Fresh: Stop following on the first card.
    ({ ctx, page } = await open(browser, 'lots', w));
    await showTab(page, 1);
    await page.waitForTimeout(1500);
    const pts0 = await page.locator(`${P} [data-mte="follow"]`).evaluateAll((cs) => cs.map((c) => c.getAttribute('data-pts')));
    const stored = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('carta.watch.v1') || '{}').items || {}).length);
    const n0 = await stored();
    await openSheet(page, 0);
    await page.locator('[data-mte="follow-sheet"] .mte-follow-stop').click();
    await page.waitForTimeout(800);
    const after = await page.locator(`${P} [data-mte="follow"]`).count();
    if (after !== cards.length - 1) bad(`Stop following left ${after} cards`);
    const line = await page.locator('.bottom-slot .dark-line').first().innerText({ timeout: 2000 }).catch(() => '');
    if (!/Stopped following/.test(line)) bad(`no dark line after Stop ("${line}")`);
    // Owner's answer 9: Undo, and the store is untouched while the line shows.
    const undoBtn = page.locator('.bottom-slot .dark-line .dark-line-undo');
    if (!(await undoBtn.count())) bad('Stop following offers no Undo');
    else {
      if ((await stored()) !== n0) bad(`the store changed before the line ended (${n0} to ${await stored()})`);
      await undoBtn.click();
      await page.waitForTimeout(800);
      const back = await page.locator(`${P} [data-mte="follow"]`).evaluateAll((cs) => cs.map((c) => c.getAttribute('data-pts')));
      if (back.length !== cards.length || JSON.stringify(back) !== JSON.stringify(pts0)) bad(`Undo gave back ${back.length} cards, points ${JSON.stringify(back)} (was ${JSON.stringify(pts0)})`);
      // Stop again and let the line end: now the store is written.
      await openSheet(page, 0);
      await page.locator('[data-mte="follow-sheet"] .mte-follow-stop').click();
      await page.waitForTimeout(7000);
      if ((await stored()) !== n0 - 1) bad(`after the line ended the store holds ${await stored()} (was ${n0})`);
      if ((await page.locator(`${P} [data-mte="follow"]`).count()) !== cards.length - 1) bad('the card came back after the line ended');
    }
  } catch (e) {
    bad(e.message.split('\n')[0]);
  } finally {
    await ctx.close().catch(() => {});
  }
  return { w: `${w} follow`, fails };
}

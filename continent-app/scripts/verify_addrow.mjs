/**
 * The add row, on the real phone path (K1 trip overview, phase 3; comp v2
 * section 5, direction A). Opens My trips with ?savedmock=spend (a live trip
 * with a crew) and walks, with a stubbed SpeechRecognition and a receipt file:
 *
 *   row          Add a cost on one line, the mic and camera round, no words,
 *                each with its label, on the card and on Kosten
 *   hold         press and hold the mic: speech starts inside the pointerdown,
 *                the hold pill and wave show, interim words and chips float up
 *   understood   let go: the final words, the amount, Wijzig and Bewaar;
 *                Bewaar lands on Kosten in Reizen, the new line on top, lit,
 *                with the "bewaard" notice
 *   tap          a quick tap says "hold to talk"
 *   cancel       slide left and let go: nothing is kept, nothing is said
 *   no-speech    "Niets gehoord", the mic pulses once
 *   not-allowed  the blocked-mic notice, at once while still held
 *   unsupported  no Web Speech: no mic on the card or on Kosten
 *   kosten       hold to talk on Kosten saves in place
 *   scan         the camera asks for a photo inside the tap; the receipt is
 *                read (needs a build and --ocr) and the sheet shows its total,
 *                then Bewaar lands on Kosten with the new line; without the
 *                model the sheet says to type it
 *
 *   node scripts/verify_addrow.mjs --port 5194 [--widths 390] [--lang nl-NL]
 *     [--ocr <dir with eng.traineddata.gz>] [--out <dir>]
 * Exit code 1 on any failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const PORT = arg('port', '5194');
const WIDTHS = arg('widths', '390').split(',').map(Number);
const LANG = arg('lang', 'nl-NL');
const OCR = arg('ocr', '');
const OUT = path.resolve(arg('out', 'verify-addrow'));
fs.mkdirSync(OUT, { recursive: true });
const URL_ = `http://127.0.0.1:${PORT}/?tab=trips&savedmock=spend`;
const RECEIPT = path.resolve('scripts/fixtures/receipt-sample.png');

// A recogniser the test steers with window.__speech = { words, err }: interim
// words while held, the final words on stop(), or the error it is told.
const STUB = `(() => {
  const plan = () => window.__speech || { words: 'twaalf euro lunch', err: null };
  class StubRec {
    start() {
      window.__startedIn = window.event ? window.event.type : '';
      window.__starts = (window.__starts || 0) + 1;
      const p = plan();
      this.ended = false;
      if (p.err === 'not-allowed') { setTimeout(() => this.fail('not-allowed'), 20); return; }
      setTimeout(() => this.onsoundstart && this.onsoundstart(), 30);
      const words = p.words ? p.words.split(' ') : [];
      let i = 0;
      const tick = () => {
        if (this.ended || i >= words.length) return;
        i += 1;
        this.onresult && this.onresult({ results: [Object.assign([{ transcript: words.slice(0, i).join(' ') }], { isFinal: false })] });
        setTimeout(tick, 60);
      };
      setTimeout(tick, 60);
    }
    fail(code) { if (this.ended) return; this.onerror && this.onerror({ error: code }); this.end(); }
    end() { if (this.ended) return; this.ended = true; this.onend && this.onend(); }
    stop() {
      if (this.ended) return;
      const p = plan();
      if (p.err) { this.fail(p.err); return; }
      if (p.words) this.onresult && this.onresult({ results: [Object.assign([{ transcript: p.words }], { isFinal: true })] });
      setTimeout(() => this.end(), 30);
    }
    abort() { window.__aborts = (window.__aborts || 0) + 1; this.fail('aborted'); }
  }
  if (window.__noSpeech) { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; }
  else { window.SpeechRecognition = StubRec; window.webkitSpeechRecognition = StubRec; }
})();`;

const rows = [];
const ok = (w, state, fail) => rows.push({ w, state, ok: !fail.length, fail });

async function open(browser, w, { noSpeech = false, reducedMotion = 'no-preference' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: LANG, hasTouch: w < 700, reducedMotion });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((no) => {
    localStorage.setItem('continent.homeSeen.v1', '1');
    localStorage.setItem('carta.savedTripsTab', 'trips');
    localStorage.setItem('carta.spend.speechNotice.v1', 'true');
    // The savedmock seam wipes a device whose variant mark differs: marked, the notice key stays.
    localStorage.setItem('carta.savedmock.variant', 'spend');
    if (no) window.__noSpeech = true;
  }, noSpeech);
  await page.addInitScript(STUB);
  await ctx.route('https://data.carta-europetravel.com/ocr/**', (route) => {
    const f = OCR ? path.join(OCR, path.basename(new URL(route.request().url()).pathname)) : '';
    return f && fs.existsSync(f)
      ? route.fulfill({ body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' } })
      : route.fulfill({ status: 404, body: 'not found', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(URL_, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-mte="costbar"] .qa-add').waitFor({ timeout: 30000 });
  await page.waitForTimeout(1200);
  // The row in view where it stands on the card (not pinned).
  await page.locator('.mte-costbar-slot').evaluate((e) => e.scrollIntoView({ block: 'end' }));
  await page.waitForTimeout(400);
  return { ctx, page, errors };
}

const ROW = (scope) => `${scope} .qa`;
/** One line, round discs, no words, labels, inside the viewport. */
const rowFacts = (page, scope) => page.locator(ROW(scope)).first().evaluate((q) => {
  const out = [];
  const add = q.querySelector('.qa-add');
  const lab = add?.querySelector('.btn-label');
  if (!add || !lab) return ['no Add a cost'];
  const lh = parseFloat(getComputedStyle(lab).lineHeight) || 20;
  if (lab.getBoundingClientRect().height > lh * 1.5) out.push('Add a cost wraps');
  if (lab.scrollWidth > lab.clientWidth + 1 || add.scrollWidth > add.clientWidth + 1) out.push('Add a cost is cut');
  const icon = add.querySelector('.btn-icon');
  if (!icon || icon.getBoundingClientRect().left > lab.getBoundingClientRect().left) out.push('the plus is not before the label');
  for (const d of q.querySelectorAll('.qa-disc')) {
    const r = d.getBoundingClientRect();
    if (Math.abs(r.width - r.height) > 1 || parseFloat(getComputedStyle(d).borderTopLeftRadius) < r.width / 2 - 1) out.push(`${d.dataset.cost} is not round`);
    if (r.width < 44) out.push(`${d.dataset.cost} under 44 px`);
    if (d.textContent.trim()) out.push(`${d.dataset.cost} carries words`);
    if (!d.getAttribute('aria-label')) out.push(`${d.dataset.cost} has no label`);
  }
  const r = q.getBoundingClientRect();
  if (r.right > innerWidth + 0.5 || r.left < -0.5) out.push('the row leaves the screen');
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) out.push('the page scrolls sideways');
  return out;
});
const micCentre = async (page, scope) => {
  const b = await page.locator(`${scope} [data-cost="mic"]`).first().boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function holdMic(page, scope, ms, { slide = 0 } = {}) {
  const c = await micCentre(page, scope);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  if (slide) { await page.mouse.move(c.x - slide, c.y, { steps: 6 }); await page.waitForTimeout(120); }
  return c;
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name) });
const toKosten = async (page) => { await page.locator('[data-testid="cst"]').waitFor({ timeout: 60000 }); await page.waitForTimeout(900); };
const landed = (page) => page.evaluate(() => ({
  layer: document.documentElement.classList.contains('is-trip-layer'),
  // The list is grouped by day since phase 5a: the newest cost is the first row of the first day.
  fresh: document.querySelector('.cst-dayg .cst-line')?.classList.contains('is-fresh') || false,
  first: document.querySelector('.cst-dayg .cst-line')?.textContent || '',
  toast: document.querySelector('.cst-toast')?.textContent || '',
}));

async function runWidth(browser, w) {
  const S = '[data-mte="costbar"]';
  let { ctx, page, errors } = await open(browser, w);
  ok(w, 'row-card', await rowFacts(page, S));
  await shot(page, `build-addrow-card-${w}.png`);

  // Hold: interim words and chips, started inside the pointerdown.
  await page.evaluate(() => { window.__speech = { words: 'twaalf euro lunch', err: null }; });
  await holdMic(page, S, 700);
  const held = await page.evaluate(() => ({
    hold: !!document.querySelector('[data-mte="costbar"] .qa-hold'),
    loud: !!document.querySelector('[data-mte="costbar"] .qa-wave.is-loud'),
    said: document.querySelector('[data-mte="costbar"] [data-qa="heard"] .qa-said')?.textContent || '',
    chips: [...document.querySelectorAll('[data-mte="costbar"] [data-qa="heard"] .qa-chip')].map((c) => c.textContent),
    startedIn: window.__startedIn, starts: window.__starts || 0,
    disc: (() => { const d = document.querySelector('[data-mte="costbar"] .qa-holdmic')?.getBoundingClientRect(); return d ? Math.abs(d.width - d.height) < 1 : false; })(),
  }));
  ok(w, 'hold', [
    ...(held.startedIn === 'pointerdown' ? [] : [`speech started in "${held.startedIn}", not pointerdown`]),
    ...(held.hold ? [] : ['no hold pill']),
    ...(held.loud ? [] : ['the wave did not grow on sound']),
    ...(held.disc ? [] : ['the held mic is not round']),
    ...(/twaalf euro/.test(held.said) ? [] : [`interim words: "${held.said}"`]),
    ...(held.chips.some((c) => /12/.test(c)) ? [] : [`no amount chip: ${held.chips}`]),
  ]);
  await shot(page, `build-voice-hold-${w}.png`);
  await page.mouse.up();
  await page.waitForTimeout(500);
  const got = await page.evaluate(() => {
    const b = document.querySelector('[data-mte="costbar"] [data-qa="understood"]');
    return { amt: b?.querySelector('.qa-amt')?.textContent || '', what: b?.querySelector('.qa-what')?.textContent || '', acts: [...(b?.querySelectorAll('.qa-acts button') || [])].map((x) => x.textContent) };
  });
  ok(w, 'understood', [
    ...(/12[,.]00/.test(got.amt) ? [] : [`amount "${got.amt}"`]),
    ...(got.acts.length === 2 ? [] : [`actions ${got.acts}`]),
  ]);
  await shot(page, `build-voice-understood-${w}.png`);
  await page.locator(`${S} [data-qa="understood"] .qa-go`).click();
  await toKosten(page);
  const l1 = await landed(page);
  ok(w, 'understood-saved-on-kosten', [
    ...(l1.layer ? [] : ['not in the Reizen layer']),
    ...(l1.fresh ? [] : ['the new line is not lit on top']),
    ...(/12[,.]00/.test(l1.first) ? [] : [`first line "${l1.first}"`]),
    ...(/12[,.]00/.test(l1.toast) ? [] : [`notice "${l1.toast}"`]),
  ]);

  // Kosten: the same row, pinned; hold to talk saves in place.
  const K = '[data-testid="cst-pin"]';
  ok(w, 'row-kosten', await rowFacts(page, K));
  await page.waitForTimeout(4200);
  await shot(page, `build-addrow-kosten-${w}.png`);
  await page.evaluate(() => { window.__speech = { words: 'acht euro taxi', err: null }; });
  await holdMic(page, K, 600);
  await page.mouse.up();
  await page.waitForTimeout(500);
  await page.locator(`${K} [data-qa="understood"] .qa-go`).click();
  await page.waitForTimeout(600);
  const l2 = await landed(page);
  ok(w, 'kosten-hold-saves', /8[,.]00/.test(l2.first) && l2.fresh ? [] : [`first line "${l2.first}", lit ${l2.fresh}`]);
  await ctx.close();

  // Quick tap, slide to cancel, nothing heard, blocked: on the card.
  ({ ctx, page, errors } = await open(browser, w));
  await page.locator(`${S} [data-cost="mic"]`).click();
  await page.waitForTimeout(300);
  const tap = await page.locator(`${S} .qa-note`).getAttribute('data-note').catch(() => '');
  ok(w, 'tap-hint', tap === 'hint' ? [] : [`quick tap shows "${tap}"`]);
  await page.mouse.click(5, 5);
  await page.waitForTimeout(300);

  const aborts0 = await page.evaluate(() => window.__aborts || 0);
  await holdMic(page, S, 500, { slide: 120 });
  const armed = await page.locator(`${S} .qa.is-cancel`).count();
  await page.mouse.up();
  await page.waitForTimeout(500);
  const after = await page.evaluate((a0) => ({
    aborted: (window.__aborts || 0) > a0,
    floats: document.querySelectorAll('[data-mte="costbar"] .qa-float > *').length,
  }), aborts0);
  ok(w, 'slide-cancel', [
    ...(armed ? [] : ['sliding left did not arm the cancel']),
    ...(after.aborted ? [] : ['the recogniser was not stopped']),
    ...(after.floats ? ['something floats after a cancel'] : []),
  ]);

  await page.evaluate(() => { window.__speech = { words: '', err: 'no-speech' }; });
  await holdMic(page, S, 600);
  await page.mouse.up();
  await page.waitForTimeout(400);
  const none = await page.evaluate(() => ({
    note: document.querySelector('[data-mte="costbar"] .qa-note')?.dataset.note || '',
    text: document.querySelector('[data-mte="costbar"] .qa-note')?.textContent || '',
    pulse: !!document.querySelector('[data-mte="costbar"] .qa-ring'),
  }));
  ok(w, 'no-speech', [
    ...(none.note === 'nothing' ? [] : [`note "${none.note}"`]),
    ...(none.pulse ? [] : ['the mic did not pulse']),
  ]);
  await shot(page, `build-voice-nothing-${w}.png`);
  await page.mouse.click(5, 5);
  await page.waitForTimeout(300);

  await page.evaluate(() => { window.__speech = { words: '', err: 'not-allowed' }; });
  await holdMic(page, S, 300);
  const blockedHeld = await page.locator(`${S} .qa-note[data-note="blocked"]`).count();
  await page.mouse.up();
  await page.waitForTimeout(300);
  const blocked = await page.locator(`${S} .qa-note[data-note="blocked"]`).textContent().catch(() => '');
  ok(w, 'not-allowed', blockedHeld && /microfo/i.test(blocked) ? [] : [`blocked notice "${blocked}" (while held: ${blockedHeld})`]);
  ok(w, 'page-errors', errors);
  await ctx.close();

  // No Web Speech: no mic anywhere.
  ({ ctx, page, errors } = await open(browser, w, { noSpeech: true }));
  const micCard = await page.locator(`${S} [data-cost="mic"]`).count();
  await page.locator('[data-testid="mt-costs-door"]').click();
  await toKosten(page);
  const micK = await page.locator(`${K} [data-cost="mic"]`).count();
  ok(w, 'unsupported', micCard || micK ? [`mic shown (card ${micCard}, Kosten ${micK})`] : []);
  await ctx.close();

  // Scan: the camera asks for a photo inside the tap, then the confirm sheet.
  ({ ctx, page, errors } = await open(browser, w));
  const chooser = page.waitForEvent('filechooser', { timeout: 5000 });
  await page.locator(`${S} [data-cost="scan"]`).click();
  const fc = await chooser.catch(() => null);
  if (!fc) ok(w, 'scan', ['the camera asks for no photo']);
  else {
    const capture = await fc.element().getAttribute('capture');
    await fc.setFiles(RECEIPT);
    const done = await page.waitForFunction(() => {
      const s = document.querySelector('.sp-sheet[data-kind="qa-scan"] .qa-scan');
      return s && s.dataset.state !== 'reading' ? s.dataset.state : false;
    }, null, { timeout: 120000 }).then((h) => h.jsonValue()).catch(() => 'stuck');
    await page.waitForTimeout(500);
    await shot(page, `build-scan-${w}.png`);
    if (OCR) {
      const amt = await page.locator('.qa-chip[data-chip="amt"]').textContent().catch(() => '');
      const save = await page.locator('[data-qa="scan-save"]').textContent().catch(() => '');
      ok(w, 'scan', [
        ...(capture === 'environment' ? [] : [`capture "${capture}"`]),
        ...(done === 'done' ? [] : [`read ended "${done}"`]),
        ...(/9[,.]60/.test(amt) ? [] : [`total chip "${amt}"`]),
        ...(/9[,.]60/.test(save) ? [] : [`save "${save}"`]),
      ]);
      if (done === 'done') {
        await page.locator('[data-qa="scan-save"]').click();
        await toKosten(page);
        const l3 = await landed(page);
        ok(w, 'scan-saved-on-kosten', l3.fresh && /9[,.]60/.test(l3.first) && l3.layer ? [] : [`first line "${l3.first}", lit ${l3.fresh}, layer ${l3.layer}`]);
      }
    } else {
      // No model served (production today): an honest failure with Again and Type it.
      const acts = await page.locator('.sp-sheet[data-kind="qa-scan"] .qa-acts button').count();
      ok(w, 'scan-no-model', capture === 'environment' && done === 'failed' && acts === 2 ? [] : [`capture ${capture}, state ${done}, ${acts} actions`]);
    }
  }
  ok(w, 'scan-page-errors', errors);
  await ctx.close();

  // Reduced motion: the wave and the pulse stand still.
  ({ ctx, page } = await open(browser, w, { reducedMotion: 'reduce' }));
  await page.evaluate(() => { window.__speech = { words: 'twaalf euro lunch', err: null }; });
  await holdMic(page, S, 400);
  const anim = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.target?.closest?.('.qa')).map((a) => a.effect.target.className));
  await page.mouse.up();
  ok(w, 'reduced-motion', anim.map((c) => `animation on ${c}`));
  await ctx.close();
}

const browser = await chromium.launch();
for (const w of WIDTHS) await runWidth(browser, w);
await browser.close();
const bad = rows.filter((r) => !r.ok);
for (const r of rows) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${String(r.w).padStart(4)} ${r.state}${r.ok ? '' : `: ${r.fail.join('; ')}`}`);
fs.writeFileSync(path.join(OUT, 'verify-addrow.json'), JSON.stringify(rows, null, 2));
console.log(`\n${rows.length} cells, ${bad.length} fail`);
process.exit(bad.length ? 1 : 0);

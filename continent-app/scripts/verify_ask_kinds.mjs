// Every kind of question, typed into the chat of the BUILT app by a visitor
// without an account (ROADMAP E1, E7). The node test of the same table
// (tests/askKinds.test.mjs) cannot see what only the browser has: the search by
// meaning, the lazy files, the switches of the build. It is that search that
// gave a football question place cards on 2026-12-24, with every test green.
//
// It serves the build itself: assets from BUILD, data from this checkout's
// public/ and what is missing there from CARTA_DATA_MIRROR (another checkout's
// public/, read only). No dev server and no second program.
//
//   CARTA_DATA_MIRROR=".../continent-app/public" node scripts/verify_ask_kinds.mjs
//   BUILD=../.fastbuild PORT=5425 SIZES=390x844,1440x900 SHOTS_DIR=...
//   SITE=https://www.carta-europetravel.com/   the same against a deployed site
//
// The search is answered here with the worst case: always the same seven places
// with a high score, whatever is asked, as a nearest-neighbour search does. The
// writer is never reached; a real request to it fails the run. With SITE the
// search is the site's own.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { KINDS } from './lib/askKinds.mjs';
import { catalogueAvailable, offlineKit } from './eval/ask-eval.mjs';

const BUILD = path.resolve(process.env.BUILD || '../.fastbuild');
const MIRROR = process.env.CARTA_DATA_MIRROR || '';
const PORT = Number(process.env.PORT) || 5425;
const SITE = process.env.SITE || '';
const BASE = SITE || `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS_DIR || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mjs': 'text/javascript' };

const fileIn = (dir, rel) => { const f = path.join(dir, rel); return dir && f.startsWith(path.resolve(dir)) && existsSync(f) && statSync(f).isFile() ? f : null; };
function serve() {
  const dirs = [BUILD, path.resolve('public'), MIRROR && path.resolve(MIRROR)].filter(Boolean);
  const server = createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, BASE).pathname);
    const hit = dirs.map((d) => fileIn(d, rel)).find(Boolean) || (path.extname(rel) ? null : fileIn(BUILD, 'index.html'));
    if (!hit) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(hit)] || 'application/octet-stream' });
    createReadStream(hit).pipe(res);
  });
  return new Promise((ok) => { server.listen(PORT, '127.0.0.1', () => ok(server)); });
}

let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  ${extra}` : ''}`); };
const NEAREST = ['gem:applecross', 'gem:trollstigen', 'gem:cetinje', 'gem:naxos', 'gem:kihnu', 'gem:koszeg', 'gem:lovcen'];
const LAST = '.xc-t:last-child';

if (!SITE && !existsSync(path.join(BUILD, 'index.html'))) { console.log(`FAIL no build in ${BUILD}: make one first (CLAUDE.md, Fast build)`); process.exit(1); }
if (!catalogueAvailable()) { console.log('FAIL no catalogue: set CARTA_PUBLIC'); process.exit(1); }
const { cat, tFor } = await offlineKit();
const cityOf = new Map(cat.rows.map((p) => [p.id, p.city]));
const server = SITE ? null : await serve();
const browser = await chromium.launch();

for (const size of (process.env.SIZES || '390x844').split(',')) {
  const [width, height] = size.split('x').map(Number);
  for (const lang of [...new Set(KINDS.map(([l]) => l))]) {
    const touch = width < 1024;
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    let wrote = 0;
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
    await ctx.route(/\/api\/ask\/answer/, (r) => { wrote += 1; return r.fulfill({ status: 503, body: '' }); });
    if (!SITE) {
      await ctx.route(/\/api\/(?!ask\/answer)/, (r) => (/\/api\/ask\?/.test(r.request().url())
        ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ hits: { dest: NEAREST.map((id) => [`dest:${id}`, id, 0.42]) }, lex: [] }) })
        : r.fulfill({ status: 503, body: '' })));
      await ctx.route(/supabase\.co\//, (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"no session"}' }));
    }
    await page.addInitScript((l) => {
      try {
        for (const k of ['continent.guestMode.v1', 'continent.homeSeen.v1', 'carta.welcomeSeen.v1', 'continent.mapGuideDismissed.v1', 'carta.styleStudio.seen.v1', 'carta.consent']) localStorage.setItem(k, '1');
        localStorage.setItem('continent.lang.v1', l);
      } catch { /* storage blocked */ }
    }, lang);
    await page.goto(`${BASE}${lang === 'en' ? '' : `${lang}/`}?tab=explore`);
    await page.waitForSelector('.xc-gd', { timeout: 60000 });
    await page.locator('.xc-gd').click();
    await page.waitForSelector('.xc-ask');
    for (const [, q, want] of KINDS.filter(([l]) => l === lang)) {
      wrote = 0;
      // A new talk each time: a line after another may go on from it.
      if (await page.locator('.xc-t').count()) {
        await page.locator('.xc-top .xc-rb').first().click();
        await page.locator('.xc-hr.is-new button').click();
        await page.waitForSelector('.xc-ask');
      }
      await page.fill('.xc-box input', q);
      await page.press('.xc-box input', 'Enter');
      await page.waitForSelector(`${LAST} .xc-an`, { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(1500);
      const got = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        return { say: el?.querySelector('.xc-an')?.innerText || '', notes: [...(el?.querySelectorAll('.xc-notes li') || [])].map((x) => x.innerText), cards: el?.querySelectorAll('.xc-c, .xc-vs > div, .xc-mo, .xc-tr, .xc-st, .xc-cov').length || 0, on: el?.querySelectorAll('.xc-fu').length || 0, all: el?.innerText || '' };
      }, LAST);
      const seen = `"${got.say}" ${got.cards} cards ${got.notes.join(' / ')}`;
      const tag = `${width} ${lang} ${want}: ${q}`;
      const clean = got.say.length > 3 && !/[{}]|undefined|NaN|askv\.|askChat\.|askTalk\./.test(got.all);
      if (want instanceof RegExp) check(tag, clean && !want.test(`${got.say} ${got.notes}`), seen);
      else if (want === 'none') check(tag, clean && got.cards === 0 && got.on > 0 && !wrote, seen);
      else if (want === 'refuse') check(tag, clean && got.cards === 0 && !wrote && got.say === tFor(lang)('askChat.refuse.lead'), seen);
      else if (want === 'cards') check(tag, clean && got.cards > 0, seen);
      else if (want[0] === '?') check(tag, clean && got.cards === 0 && got.on > 0 && got.say.includes(want.slice(1)), seen);
      else if (want[0] === '>') check(tag, clean && got.notes.length > 0 && got.say.length > 3, seen);
      else check(tag, clean && got.cards > 0 && got.notes.length > 0 && (want[0] !== '=' || cityOf.has(want.slice(1))), seen);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${width}-${lang}-${q.replace(/[^\p{L}\d]+/gu, '-').slice(0, 40)}.png`) });
    }
    check(`${width} ${lang}: no error on the page`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
await browser.close();
server?.close();
console.log(fails ? `${fails} failed` : 'all ok');
process.exit(fails ? 1 : 0);

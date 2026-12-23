// K1, Explore's final round: the guide and its chat in a browser. Per width
// and language: the button stands clear of the dock, the page's foot, the
// map's sheet and a notice; it asks a question of its own; the chat opens by
// key and by tap, takes the focus and gives it back; every type of answer
// stands with its figures; what it does not answer (E7) ends in one line and
// a way on, asks no model and holds no dash; "Show all n" opens a list of n; a place opened
// from an answer and Back finds the thread; a reload keeps it; nothing runs
// under reduced motion; no target under 44 px, nothing scrolls sideways.
//
// The search and the writer are always answered here (/api/ask is routed), so
// a run asks no model and spends no quota. A real request fails the run.
//
//   CARTA_PORT=5221 node scripts/verify_ask.mjs
//   SIZES=390x844 LANGS=nl,de SHOTS_DIR=...
import { chromium } from 'playwright';
import path from 'node:path';
import { mirrorData } from './lib/dataMirror.mjs';
import { DECLINED, Q, TYPE } from './lib/askQuestions.mjs';

const PORT = Number(process.env.CARTA_PORT) || 5182;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS_DIR || '';
const list = (name, fallback) => (process.env[name] || fallback).split(',');
const SAID = { nl: 'Je vindt er een oude kern en stille straten', en: 'You find an old centre and calm streets', de: 'Dort liegen ein alter Kern und stille Gassen' };
let fails = 0;
const check = (name, ok, extra = '') => {
  if (!ok) fails += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  ${extra}` : ''}`);
};
const figure = (s) => Number((s || '').replace(/[^\d]/g, '') || 0);
const GUIDE = '.xc-gd';
const LAST = '.xc-t:last-child';

async function start(browser, { width, height, lang, search = '', reduced = false }) {
  const touch = width < 1024;
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', hasTouch: touch, isMobile: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  if (!process.env.NO_MIRROR) await mirrorData(ctx);
  const page = await ctx.newPage();
  page.real = 0;
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message.split('\n')[0]));
  page.on('response', (r) => { if (/\/api\/ask/.test(r.url()) && r.headers()['x-verify'] !== '1') page.real += 1; });
  await ctx.route(/\/api\/ask/, (r) => (r.request().method() === 'POST'
    ? r.fulfill({ status: 200, headers: { 'x-verify': '1', 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify({ t: `${SAID[lang] || SAID.en} [1]. ` })}\n\nevent: done\ndata: {}\n\n` })
    : r.fulfill({ status: 503, headers: { 'x-verify': '1' }, body: '' })));
  await page.route(/supabase\.co\//, (r) => (/\/auth\/v1\/user/.test(r.request().url())
    ? r.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"no session"}' })
    : r.fulfill({ status: 200, contentType: 'application/json', body: '[]' })));
  await page.addInitScript((l) => {
    try {
      for (const k of ['continent.guestMode.v1', 'continent.homeSeen.v1', 'carta.welcomeSeen.v1', 'continent.mapGuideDismissed.v1', 'carta.styleStudio.seen.v1', 'carta.consent']) localStorage.setItem(k, '1');
      localStorage.setItem('continent.lang.v1', l);
    } catch { /* storage blocked */ }
  }, lang);
  await page.goto(`${BASE}${lang === 'en' ? '' : `${lang}/`}?tab=explore${search}`);
  await page.waitForSelector(GUIDE, { timeout: 60000 });
  return { ctx, page };
}
const shot = (page, name) => (SHOTS ? page.screenshot({ path: path.join(SHOTS, `ask-${name}.png`) }) : null);
const isOpen = (page) => page.evaluate(() => { const x = document.querySelector('.xc'); return !!x && !x.hidden && !x.inert; });
async function ask(page, q) {
  const n = await page.locator('.xc-t').count();
  await page.fill('.xc-box input', q);
  await page.press('.xc-box input', 'Enter');
  await page.waitForFunction(([k]) => document.querySelectorAll('.xc-t').length === k && document.querySelector('.xc-t:last-child .xc-an'), [n + 1], { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1100);
}
/** What stands on the guide's own box, sampled in five spots. */
const covered = (page) => page.evaluate((sel) => {
  const g = document.querySelector(sel).getBoundingClientRect();
  return [[0.5, 0.5], [0.12, 0.5], [0.88, 0.5], [0.5, 0.12], [0.5, 0.88]]
    .map(([x, y]) => document.elementFromPoint(g.left + g.width * x, g.top + g.height * y))
    .filter((e) => !e?.closest('.xc-gb')).map((e) => String(e?.className?.baseVal ?? e?.className ?? 'nothing').slice(0, 40));
}, GUIDE);

async function button(browser, width, height, lang) {
  const tag = `${width} ${lang}`;
  for (const [name, search] of [['front', ''], ['map', '&xw=map'], ['page', '#dest=gem:hallstatt']]) {
    const { ctx, page } = await start(browser, { width, height, lang, search });
    await page.waitForSelector('.xc-gb.is-saying', { timeout: 12000 }).catch(() => {});
    await page.waitForTimeout(900);
    const at = await page.evaluate((sel) => {
      const g = document.querySelector(sel).getBoundingClientRect();
      const n = document.querySelector('.xc-nu').getBoundingClientRect();
      return { w: g.width, right: window.innerWidth - g.right, bottom: window.innerHeight - g.bottom, left: n.left, words: document.querySelector('.xc-nu').innerText };
    }, GUIDE);
    check(`${tag} ${name}: the guide leans in with a question`, await page.locator('.xc-gb.is-saying').count() === 1 && at.words.length > 5 && at.left >= 0, at.words);
    const want = width >= 1024 ? 32 : { front: 100, map: 388, page: 108 }[name];
    check(`${tag} ${name}: it stands where it should`, Math.abs(at.bottom - want) <= 1 && at.w >= 62, `bottom ${at.bottom}, right ${at.right}`);
    const over = await covered(page);
    check(`${tag} ${name}: nothing covers it`, over.length === 0, over.join(', '));
    if (name === 'front') {
      await page.evaluate(() => { const d = document.createElement('div'); d.id = 'vf-note'; d.style.cssText = 'width:320px;height:64px;margin:0 auto'; document.querySelector('.bottom-slot')?.append(d); });
      await page.waitForTimeout(700);
      const clear = await page.evaluate((sel) => {
        const n = document.getElementById('vf-note')?.getBoundingClientRect();
        const g = document.querySelector(sel).getBoundingClientRect();
        return !n || g.bottom <= n.top || g.left >= n.right || g.top >= n.bottom;
      }, GUIDE);
      check(`${tag} front: a notice lifts it`, clear);
    }
    check(`${tag} ${name}: no error`, page.errors.length === 0, page.errors.join(' | '));
    await shot(page, `${width}-${lang}-${name}`);
    await ctx.close();
  }
}

async function chat(browser, width, height, lang) {
  const tag = `${width} ${lang}`;
  const words = Q[lang] || Q.en;
  const { ctx, page } = await start(browser, { width, height, lang });
  await page.waitForTimeout(900);
  const before = page.url();
  await page.locator(GUIDE).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.xc-ask');
  await page.waitForTimeout(900);
  check(`${tag} opens by key, focus inside`, await page.evaluate(() => !!document.activeElement?.closest('.xc')));
  check(`${tag} four or more questions, each with a picture`, await page.evaluate(() => { const a = [...document.querySelectorAll('.xc-ask')]; return a.length >= 4 && a.every((x) => x.querySelector('img')); }));
  await shot(page, `${width}-${lang}-hello`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  check(`${tag} Escape closes it and gives the focus back`, !(await isOpen(page)) && await page.evaluate((s) => document.activeElement?.matches(s), GUIDE));
  await page.locator(GUIDE).click();
  await page.waitForTimeout(700);
  await page.goBack();
  await page.waitForTimeout(700);
  check(`${tag} Back closes the chat, not the screen`, !(await isOpen(page)) && page.url() === before);

  await page.locator(GUIDE).click();
  await page.waitForTimeout(700);
  for (const [type, q] of Object.entries(words)) {
    await ask(page, q);
    const got = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const box = document.querySelector('.xc-scr').getBoundingClientRect();
      const small = [...el.querySelectorAll('button, a, summary')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5) && !e.closest('.ai-mark-line'); }).map((e) => e.className);
      return {
        type: el.dataset.type, say: el.querySelector('.xc-an')?.innerText || '', cards: el.querySelectorAll('.xc-c, .xc-vs > div, .xc-mo, .xc-tr, .xc-st, .xc-cov').length,
        report: !!el.querySelector('.ai-report-btn'), top: el.getBoundingClientRect().top - box.top, small, wide: document.querySelector('.xc').scrollWidth > document.querySelector('.xc').clientWidth,
      };
    }, LAST);
    check(`${tag} ${type}: ${q}`, got.type === (TYPE[type] || type) && got.say.length > 5 && !/undefined|NaN|\{|askv\./.test(got.say) && (type === 'outside' || got.cards > 0), got.say);
    check(`${tag} ${type}: at the top, reportable, 44 px, no side scroll`, got.top < 140 && got.report && !got.small.length && !got.wide, `${Math.round(got.top)} ${got.small.join(',')}`);
    await shot(page, `${width}-${lang}-${type}`);
  }

  // The figure on the button is the figure on the list.
  const all = page.locator('.xc-t:first-child .xc-ac .xc-go');
  const n = figure(await all.innerText());
  await all.scrollIntoViewIfNeeded();
  // A place and back, then the list.
  await page.locator('.xc-t:first-child .xc-c').first().click();
  await page.waitForTimeout(1800);
  check(`${tag} a card opens its page`, /#dest=/.test(page.url()));
  if (width < 700) check(`${tag} the chat steps aside`, !(await isOpen(page)));
  await page.goBack();
  await page.waitForTimeout(1400);
  check(`${tag} Back finds the thread`, await isOpen(page) && await page.locator('.xc-t').count() === Object.keys(words).length);
  await page.locator('.xc-t:first-child .xc-ac .xc-go').click();
  await page.waitForTimeout(1800);
  const heads = await page.evaluate(() => [...document.querySelectorAll('h2')].filter((h) => h.getClientRects().length && !h.closest('.xc')).map((h) => h.innerText));
  check(`${tag} "Show all ${n}" opens ${n}`, heads.some((h) => figure(h) === n), heads.join(' | '));

  await page.reload();
  await page.waitForSelector(GUIDE);
  await page.waitForTimeout(900);
  if (!(await isOpen(page))) await page.locator(GUIDE).click();
  await page.waitForTimeout(900);
  check(`${tag} a reload keeps the thread`, await page.locator('.xc-t').count() === Object.keys(words).length);
  await page.locator('.xc-top .xc-rb').first().click();
  await page.waitForTimeout(700);
  check(`${tag} the talk is in the history`, await page.locator('.xc-hr:not(.is-new)').count() >= 1);
  await page.locator('.xc-hr.is-new button').click();
  await page.waitForTimeout(500);
  check(`${tag} a new talk greets`, await page.locator('.xc-ask').count() >= 4 && await page.locator('.xc-t').count() === 0);
  check(`${tag} no error, no real request`, page.errors.length === 0 && page.real === 0, `${page.errors.join(' | ')} real ${page.real}`);
  await ctx.close();
}

/** E7: a refusal, an off-topic question, a place it lacks, one beside Europe. */
async function declined(browser, width, height, lang) {
  const { ctx, page } = await start(browser, { width, height, lang });
  let calls = 0;
  page.on('request', (r) => { if (/\/api\/ask/.test(r.url())) calls += 1; });
  await page.locator(GUIDE).click();
  await page.waitForTimeout(700);
  for (const [name, q] of Object.entries(DECLINED[lang] || DECLINED.en)) {
    calls = 0;
    await ask(page, q);
    const got = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const x = document.querySelector('.xc');
      const small = [...el.querySelectorAll('button, a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5) && !e.closest('.ai-mark-line'); }).map((e) => e.className);
      return {
        type: el.dataset.type, say: el.querySelector('.xc-an')?.innerText || '', cards: el.querySelectorAll('.xc-row .xc-c').length,
        go: el.querySelectorAll('.xc-fu').length, words: !!el.querySelector('p.xc-tx'), small, wide: x.scrollWidth > x.clientWidth,
      };
    }, LAST);
    const tag = `${width} ${lang} ${name}`;
    check(`${tag}: ${q}`, got.type === (name === 'neighbour' ? 'outside' : 'none') && /Viantra/.test(got.say) && !/[–—·{]|undefined|askChat\./.test(got.say), got.say);
    check(`${tag}: a way on`, name === 'lacking' ? got.cards >= 1 : got.go >= 2, `${got.cards} cards, ${got.go} questions`);
    check(`${tag}: no model asked, 44 px, no side scroll`, calls === 0 && !got.words && !got.small.length && !got.wide, `${calls} calls ${got.small.join(',')}`);
    await shot(page, `${width}-${lang}-no-${name}`);
  }
  check(`${width} ${lang} declined: no error`, page.errors.length === 0, page.errors.join(' | '));
  await ctx.close();
}

async function still(browser, width, height, lang) {
  const { ctx, page } = await start(browser, { width, height, lang, reduced: true });
  await page.waitForTimeout(2600);
  const run = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.target?.closest?.('.xc, .xc-gb')).length);
  const seen = [await run()];
  await page.locator(GUIDE).click();
  await page.waitForTimeout(150);
  seen.push(await run());
  await ask(page, (Q[lang] || Q.en).find);
  seen.push(await run());
  check(`${width} ${lang} reduced motion: nothing runs`, seen.every((x) => x === 0), seen.join(' '));
  await ctx.close();
}

const browser = await chromium.launch();
for (const size of list('SIZES', '390x844,820x1180,1440x900')) {
  const [w, h] = size.split('x').map(Number);
  for (const lang of list('LANGS', 'nl')) {
    await button(browser, w, h, lang);
    await chat(browser, w, h, lang);
    await declined(browser, w, h, lang);
    await still(browser, w, h, lang);
  }
}
await browser.close();
console.log(fails ? `${fails} failed` : 'all ok');
process.exit(fails ? 1 : 0);

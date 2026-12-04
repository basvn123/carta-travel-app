/**
 * The home page v2 (T606 batch, rebuilt from scratch; src/browse/home/; the
 * section checks follow the house style home of 2026-11, the hs-home lane).
 *
 * It drives a cold first visit (fresh browser storage) on two phones (390 x 844
 * and 375 x 812, touch) and a desktop (1440 x 800), and checks what the T606
 * rebuild promises:
 *
 *   landing   a first visit with no link opens on Explore (K1 reel tabs v2;
 *             on Home when homeVisit.js FIRST_VISIT_OPENS_HOME is true)
 *   home      ?tab=home (Home's door) opens the home page
 *   h1        exactly one visible h1, the slogan
 *   primary   exactly one visible primary button, "Ask Viantra"
 *   hscroll   nothing scrolls sideways
 *   hero      the film fills the page box and the window edge to edge
 *             (T620, T621), the slogan, the line and Ask Viantra stand on it
 *             under one tint, and nothing else sits on it or under it (no
 *             pill, no bars, no pause, no credit line)
 *   header    the app header is white on a see-through ink bar on the film
 *             (T623; on phones too since G14) and the usual bar once the
 *             film has scrolled by
 *   onebar    exactly one visible brand on the first screen (G14: the
 *             phone once showed the shell header and the film's own bar)
 *   film      a clip plays and the film moves on to the next shot by itself
 *   week      the cost post on the umber band: the day's formation, the
 *             week's lines and one total plate with a figure
 *   story     five chapter tabs; the clip in view is the page language's and
 *             plays
 *   tabs      a picked chapter tab is selected and names its panel
 *   try       moving the budget changes its figure and which places fit
 *   plans     three plans, each with its list
 *   footer    the site footer ends the page
 *   jump      a jump to the foot of the page leaves no section waiting to
 *             arrive above it
 *   taps      (phone) every control measures at least 44 by 44 px
 *   fold      (phone) the primary ends above the bottom nav in the first screen
 *   ask       a question asked in the hero opens the chat on Explore, asked
 *             exactly once, and the header is the usual bar there (T621)
 *   copy      no dash, middot, banned word, catalogue count or "est." on the page
 *   console   no page error and no console error
 * And once, with prefers-reduced-motion:
 *   reduced   the film stands still, no section waits to arrive, and nothing
 *             on the page animates
 * And in en, de, es, fr, it and nl at 360 x 740:
 *   lang      no sideways scroll and no text cut with an ellipsis
 *
 * It does not start a server. Serve the app first (never `npm run dev`,
 * whose predev rewrites public/):
 *   npx vite --port 5202 --strictPort
 *   node scripts/verify_home.mjs --port=5202
 * Options: --vp=mobile,small,desktop  --skip=lang,reduced  --timeout=240 (seconds
 * to wait for the page on a cold dev server). Exit code 1 when a check fails.
 */
import { chromium } from 'playwright';
import { FIRST_VISIT_OPENS_HOME } from '../src/lib/homeVisit.js';

const argv = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] ?? true] : [a, true];
}));
const BASE = `http://${argv.host || '127.0.0.1'}:${argv.port || 5202}/`;
const WAIT = Number(argv.timeout || 240) * 1000;
const SKIP = new Set(String(argv.skip || '').split(',').filter(Boolean));
const VIEWPORTS = [
  { key: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  // G14: the double header showed at 375, the narrowest common phone.
  { key: 'small', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { key: 'desktop', viewport: { width: 1440, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
].filter((v) => !argv.vp || String(argv.vp).split(',').includes(v.key));
const BANNED = ['seamless', 'unlock', 'effortless', 'elevate', 'leverage', 'empower', 'curated', 'simply', 'just', 'easy'];

const results = [];
const check = (vp, name, ok, detail = '') => {
  results.push({ vp, name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${vp.padEnd(8)} ${name.padEnd(9)} ${detail}`);
};

async function coldPage(browser, vp, opts = {}) {
  const ctx = await browser.newContext({
    viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch,
    deviceScaleFactor: vp.deviceScaleFactor || 1, reducedMotion: opts.reducedMotion || 'no-preference',
  });
  if (opts.lang) await ctx.addInitScript((l) => { try { localStorage.setItem('continent.lang.v1', l); } catch {} }, opts.lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    // A dev server is not the data host's origin: the host refuses it (CORS),
    // a dev proxy for it has no status.json and drops the odd shard. These
    // say nothing about the page and never happen on Pages.
    if (/data\.carta-europetravel\.com.*CORS|net::ERR_FAILED|r2data\/status\.json|status of 404|status of 502/.test(text)
      && /^https?:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) return;
    errors.push(`console: ${text}`);
  });
  // K1 reel tabs v2: Home is a place (the dock, the header, ?tab=home); a
  // first visit with no link opens on Explore until Home's redesign, unless
  // FIRST_VISIT_OPENS_HOME says otherwise. The cold visit is read first, then
  // Home is opened through its own door.
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: WAIT });
  const landSel = FIRST_VISIT_OPENS_HOME ? '.hv-page' : '.band-input';
  const landing = await page.waitForSelector(landSel, { timeout: WAIT }).then(() => true).catch(() => false);
  if (!FIRST_VISIT_OPENS_HOME) {
    await page.goto(`${BASE}?tab=home`, { waitUntil: 'domcontentloaded', timeout: WAIT });
  }
  await page.waitForSelector('.hv-page', { timeout: WAIT });
  await page.waitForSelector('.hv-slogan', { timeout: WAIT });
  await page.waitForSelector('.hm-tour', { timeout: WAIT });
  return { ctx, page, errors, landing };
}

/** Scroll the home page's own scroller to a section, then let it settle. */
async function toSection(page, sel, ms = 1600, offset = 40) {
  await page.evaluate(([s, o]) => {
    const box = document.querySelector('.hv-page');
    const el = document.querySelector(s);
    if (box && el) box.scrollTo(0, Math.max(0, el.offsetTop - o));
  }, [sel, offset]);
  await page.waitForTimeout(ms);
}

async function run(browser, vp) {
  const { ctx, page, errors, landing } = await coldPage(browser, vp);
  const k = vp.key;
  check(k, 'landing', landing, FIRST_VISIT_OPENS_HOME ? 'first visit opens the home page' : 'first visit with no link opens on Explore');
  check(k, 'home', await page.locator('.hv-page').isVisible(), FIRST_VISIT_OPENS_HOME ? 'first visit opens the home page' : '?tab=home opens the home page');

  const floor = await page.evaluate(() => {
    const vis = (e) => !!(e.offsetParent || e.getClientRects().length);
    const h1 = [...document.querySelectorAll('h1')].filter(vis);
    const prim = [...document.querySelectorAll('.btn-primary')].filter(vis);
    const box = document.querySelector('.hv-page');
    return {
      h1: h1.length, h1Text: h1[0]?.textContent.trim(),
      prim: prim.length, primText: prim[0]?.textContent.trim(),
      wide: document.documentElement.scrollWidth > window.innerWidth || (box?.scrollWidth || 0) > (box?.clientWidth || 0),
    };
  });
  check(k, 'h1', floor.h1 === 1, `${floor.h1} visible, "${floor.h1Text}"`);
  check(k, 'primary', floor.prim === 1, `${floor.prim} visible, "${floor.primText}"`);
  check(k, 'hscroll', !floor.wide, floor.wide ? 'sideways scroll' : '');

  // The hero (T620): the film fills the page's visible box from edge to edge
  // (a hair inside on a wider screen), the slogan, Ask Viantra and the primary
  // stand on it, and nothing sits on the film but those words.
  const hero = await page.evaluate(() => {
    const box = document.querySelector('.hv-page').getBoundingClientRect();
    const stage = document.querySelector('.hv-hero-stage');
    const r = stage.getBoundingClientRect();
    const inside = (sel) => { const e = document.querySelector(sel); return !!e && stage.contains(e); };
    return {
      wGap: Math.round(box.width - r.width), hShare: r.height / box.height,
      words: inside('.hv-slogan') && inside('.hv-sub') && inside('#hv-ask') && inside('.hv-ask-go-main'),
      extras: stage.querySelectorAll('.hv-pill, .hv-film-steps, .hv-film-pause, .hv-cta, button[aria-pressed]').length
        + document.querySelectorAll('.hv-film-credit').length,
      tint: getComputedStyle(document.querySelector('.hv-film'), '::after').backgroundColor,
      winGap: Math.round(window.innerWidth - r.width),
      // The whole placeholder shows (T623): measured in the field's own font.
      cut: (() => {
        const i = document.querySelector('#hv-ask'); const cs = getComputedStyle(i);
        const c = document.createElement('canvas').getContext('2d'); c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        return c.measureText(i.placeholder).width > i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 1;
      })(),
      // The page hides sideways overflow, so hscroll cannot see a field
      // that runs off the film: every word and control must end inside it.
      spill: [...stage.querySelectorAll('.hv-hero-copy *')].filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1);
      }).length,
    };
  });
  check(k, 'hero', hero.wGap <= 1 && hero.winGap <= 1 && hero.hShare >= 0.95 && hero.spill === 0 && !hero.cut && hero.words && hero.extras === 0 && /^(rgba?|color)\(/.test(hero.tint),
    `gap to page ${hero.wGap}px, to window ${hero.winGap}px, ${Math.round(hero.hShare * 100)}% of the page box, words on film ${hero.words}, ${hero.spill} spilling, placeholder cut ${hero.cut}, ${hero.extras} extras, tint ${hero.tint}`);

  // The header on the film (T621; every width since G14): transparent and
  // white over the film, the usual bar once the film has scrolled by. The
  // ink is read from the brand's name, which a phone shows too (it has no
  // nav items there).
  {
    const bar = (pos) => page.evaluate(async (y) => {
      const box = document.querySelector('.hv-page');
      box.scrollTo(0, y === 'past' ? document.querySelector('.hv-hero-stage').offsetHeight + 40 : 0);
      await new Promise((r) => setTimeout(r, 400));
      const tb = document.querySelector('.top-bar');
      const cs = getComputedStyle(tb);
      const name = tb.querySelector('.app-header-brand .brand-name');
      const face = [...document.querySelectorAll('.account-door, .signin-pill')].find((e) => e.getBoundingClientRect().height > 0);
      const fb = face?.getBoundingClientRect();
      return { state: document.documentElement.dataset.homeFilm, bg: cs.backgroundColor,
        ink: name ? getComputedStyle(name).color : null,
        face: fb ? Math.round(fb.top) : null,
        overlap: Math.round(document.querySelector('.hv-hero-stage').getBoundingClientRect().top) };
    }, pos);
    const under = await bar('top');
    const past = await bar('past');
    await bar('top');
    // Under the film the bar is a see-through ink (T623: --home-film-bar,
    // 30 percent); past it, the usual opaque bar. K1 reel tabs v2: below
    // 1024 px there is no header; the page face (Account) stands on the film.
    const alpha = (c) => { const m = c.match(/\/\s*([\d.]+)\)|rgba\([^)]*,\s*([\d.]+)\)/); return m ? Number(m[1] ?? m[2]) : 1; };
    if (vp.viewport.width >= 1024) {
      check(k, 'header', under.state === 'under' && alpha(under.bg) > 0.2 && alpha(under.bg) < 0.4 && /255, 255, 255/.test(under.ink || '') && under.overlap === 0
        && past.state === 'past' && alpha(past.bg) === 1,
        `top: ${under.state}, ${under.bg}, ink ${under.ink}, film at ${under.overlap}px; past: ${past.state}, ${past.bg}`);
    } else {
      check(k, 'header', under.state === 'under' && under.ink === null && under.face !== null && under.face >= 0 && under.face < 80 && under.overlap === 0
        && past.state === 'past',
        `no header; the face at ${under.face}px on the film at ${under.overlap}px; top: ${under.state}, past: ${past.state}`);
    }
  }

  // One brand on the first screen (G14), whichever bar carries it; none
  // below 1024 px, where no header shows (K1 reel tabs v2).
  const brands = await page.evaluate(() => [...document.querySelectorAll('.app-header-brand, .hv-top-brand')]
    .filter((e) => { const b = e.getBoundingClientRect(); return b.height > 0 && b.bottom > 0 && getComputedStyle(e).visibility !== 'hidden'; }).length);
  const wantBrands = vp.viewport.width >= 1024 ? 1 : 0;
  check(k, 'onebar', brands === wantBrands, `${brands} visible brand bars (want ${wantBrands})`);

  // The film: a clip playing, and the next shot by itself, with no control.
  await page.waitForFunction(() => {
    const v = document.querySelector('.hv-shot.is-on video');
    return v && v.readyState >= 2 && !v.paused && v.currentTime > 0;
  }, null, { timeout: 60000 }).catch(() => {});
  const film0 = await page.evaluate(() => ({
    shot: [...document.querySelectorAll('.hv-shot')].findIndex((s) => s.classList.contains('is-on')),
    running: document.querySelector('.hv-film')?.classList.contains('is-running')
      && !document.querySelector('.hv-shot.is-on video')?.paused,
  }));
  await page.waitForTimeout(9800);
  const film1 = await page.evaluate(() => [...document.querySelectorAll('.hv-shot')].findIndex((s) => s.classList.contains('is-on')));
  check(k, 'film', film0.running && film1 !== film0.shot, `shot ${film0.shot} then ${film1}`);

  if (vp.isMobile) {
    const fold = await page.evaluate(() => {
      const nav = document.querySelector('.bottom-nav');
      const cta = document.querySelector('.hv-ask-go-main');
      return { top: nav ? nav.getBoundingClientRect().top : window.innerHeight, cta: cta?.getBoundingClientRect().bottom };
    });
    check(k, 'fold', fold.cta != null && fold.cta <= fold.top, `primary ends ${Math.round(fold.cta)}, nav at ${Math.round(fold.top)}`);
  }

  // The week (house style 2026-11): the cost post on the umber band holds
  // the place's day as a formation, at least the bed and food lines, and
  // one total plate with a figure. Shown only when the story place is priced.
  await toSection(page, '.hm-tour', 400);
  const week = await page.evaluate(() => ({
    post: !!document.querySelector('.hm-cost .hm-post'),
    rows: document.querySelectorAll('.hm-post .costrow').length,
    plates: document.querySelectorAll('.hm-post .hs-plate.is-total').length,
    total: document.querySelector('.hm-post .hs-plate.is-total .hs-plate-fig')?.textContent.trim(),
    formation: !!document.querySelector('.hm-post .hs-formation'),
  }));
  check(k, 'week', week.post && week.rows >= 2 && week.plates === 1 && /\d/.test(week.total || '') && week.formation,
    `${week.rows} lines, ${week.plates} total plate, "${week.total}"`);

  // The tour: five chapter tabs; the clip in view is the page language's and plays.
  await toSection(page, '.hm-tour', 5200, -60);
  const story = await page.evaluate(() => {
    const v = document.querySelector('.hm-clip');
    return {
      tabs: document.querySelectorAll('.hm-tour [role="tab"]').length,
      src: v?.currentSrc || '', t: v?.currentTime || 0, err: v?.error?.code || null,
      lang: document.documentElement.lang,
    };
  });
  check(k, 'story', story.tabs === 5 && story.src.includes(`/home/clips/${story.lang || 'en'}/`) && story.t > 0.5 && !story.err,
    `${story.tabs} tabs, ${story.src.split('/home/')[1] || 'no clip'} at ${story.t.toFixed(1)} s${story.err ? `, error ${story.err}` : ''}`);
  // A picked tab takes over: it is selected and its panel names it.
  await page.locator('.hm-tour [role="tab"]').nth(2).click();
  await page.waitForTimeout(600);
  const picked = await page.evaluate(() => ({
    sel: document.querySelector('.hm-tour [role="tab"][aria-selected="true"]')?.id,
    panel: document.querySelector('#hm-tour-panel')?.getAttribute('aria-labelledby'),
  }));
  check(k, 'tabs', picked.sel === 'hm-tab-plan' && picked.panel === 'hm-tab-plan', `${picked.sel}, panel ${picked.panel}`);

  // Try it: moving the budget changes the figure and which places fit.
  await toSection(page, '.hm-try', 1400);
  const tryAt = () => page.evaluate(() => ({
    fig: document.querySelector('.hm-budget-fig')?.textContent.trim(),
    over: document.querySelectorAll('.hm-card.is-over').length,
    cards: document.querySelectorAll('.hm-card').length,
  }));
  const try0 = await tryAt();
  await page.evaluate(() => {
    const i = document.querySelector('#hm-budget');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(i, i.min);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(600);
  const try1 = await tryAt();
  check(k, 'try', try0.cards >= 3 && try1.fig !== try0.fig && try1.over > try0.over,
    `${try0.cards} places, ${try0.fig} (${try0.over} over) then ${try1.fig} (${try1.over} over)`);

  await toSection(page, '.hv-plans', 800);
  const plans = await page.evaluate(() => ({
    cols: document.querySelectorAll('.hv-plan').length,
    lists: [...document.querySelectorAll('.hv-plan .hv-plan-list')].filter((l) => l.children.length > 0).length,
  }));
  check(k, 'plans', plans.cols === 3 && plans.lists === 3, `${plans.cols} plans, ${plans.lists} lists`);

  // A jump to the foot: nothing above the screen may still wait to arrive.
  await page.evaluate(() => { const b = document.querySelector('.hv-page'); b.scrollTo(0, b.scrollHeight); });
  await page.waitForTimeout(1200);
  const jump = await page.evaluate(() => ({
    waiting: [...document.querySelectorAll('.hv-page [data-reveal="wait"]')]
      .filter((s) => s.getBoundingClientRect().top < window.innerHeight).map((s) => s.className),
    footer: !!document.querySelector('.hv-page .site-footer-col'),
  }));
  check(k, 'footer', jump.footer, '');
  check(k, 'jump', jump.waiting.length === 0, jump.waiting.join(', '));

  if (vp.isMobile) {
    const small = await page.evaluate(() => [...document.querySelectorAll('.hv-page a, .hv-page button, .hv-page [role="tab"]')]
      .filter((e) => e.offsetParent && !e.closest('.site-footer-col') && !e.closest('.hv-caption'))
      .map((e) => ({ t: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30), r: e.getBoundingClientRect() }))
      .filter((x) => x.r.width > 0 && (x.r.height < 43.5 || x.r.width < 43.5))
      .map((x) => `${x.t} ${Math.round(x.r.width)}x${Math.round(x.r.height)}`));
    check(k, 'taps', small.length === 0, small.slice(0, 6).join('; '));
  }

  const copy = await page.evaluate((banned) => {
    const text = document.querySelector('.hv-page')?.innerText || '';
    const bad = [];
    if (/[–—·•]/.test(text)) bad.push('dash or middot');
    if (/\best\./i.test(text)) bad.push('"est."');
    for (const w of banned) if (new RegExp(`\\b${w}\\b`, 'i').test(text)) bad.push(w);
    if (/\b\d{1,3}(,\d{3})+\s+(places|destinations|trails)\b/i.test(text)) bad.push('a catalogue count');
    return bad;
  }, BANNED);
  check(k, 'copy', copy.length === 0, copy.join(', '));

  // Ask Viantra from the hero (T621): the chat opens on Explore already asking,
  // and the question is asked once.
  await page.evaluate(() => document.querySelector('.hv-page').scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.fill('#hv-ask', 'A beach in May for two under 900 euros');
  const t0 = Date.now();
  await page.press('#hv-ask', 'Enter');
  await page.waitForSelector('.ac .ac-q', { timeout: 30000 }).catch(() => {});
  const opened = Date.now() - t0;
  await page.waitForTimeout(2500);
  const asked = await page.evaluate(() => ({
    qs: document.querySelectorAll('.ac .ac-q').length,
    film: document.documentElement.dataset.homeFilm || null,
    bar: getComputedStyle(document.querySelector('.top-bar')).backgroundColor,
  }));
  const ring = await page.evaluate(() => {
    const h = document.querySelector('.ac-title');
    return h && document.activeElement === h ? getComputedStyle(h).outlineStyle : 'n/a';
  });
  check(k, 'ask', asked.qs === 1 && !asked.film && (ring === 'none' || ring === 'n/a'), `chat open in ${opened} ms, ${asked.qs} question(s) asked, header ${asked.bar}, title ring ${ring}`);
  check(k, 'console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function reduced(browser) {
  const vp = VIEWPORTS.find((v) => v.key === 'desktop') || VIEWPORTS[0];
  const { ctx, page } = await coldPage(browser, vp, { reducedMotion: 'reduce' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const b = document.querySelector('.hv-page'); b.scrollTo(0, b.scrollHeight / 2); });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({
    running: document.querySelector('.hv-film')?.classList.contains('is-running'),
    waiting: document.querySelectorAll('.hv-page [data-reveal="wait"]').length,
    moving: document.getAnimations().filter((a) => a.playState === 'running'
      && a.effect?.target?.closest?.('.hv-page')).length,
  }));
  check('reduced', 'reduced', !r.running && r.waiting === 0 && r.moving === 0,
    `film running ${r.running}, ${r.waiting} waiting, ${r.moving} animations`);
  await ctx.close();
}

async function langs(browser) {
  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'nl']) {
    const vp = { key: lang, viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
    const { ctx, page } = await coldPage(browser, vp, { lang });
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
      const box = document.querySelector('.hv-page');
      const cut = [...box.querySelectorAll('h1, h2, h3, p, a, button, span')]
        .filter((e) => e.offsetParent && getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.textContent.trim().slice(0, 30));
      return { wide: document.documentElement.scrollWidth > innerWidth || box.scrollWidth > box.clientWidth, cut };
    });
    check(lang, 'lang', !r.wide && r.cut.length === 0, `${r.wide ? 'sideways scroll; ' : ''}${r.cut.join(' | ')}`);
    await ctx.close();
  }
}

const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) await run(browser, vp);
  if (!SKIP.has('reduced')) await reduced(browser);
  if (!SKIP.has('lang')) await langs(browser);
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);

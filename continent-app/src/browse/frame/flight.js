/*
 * The card that flies open into its page, and back (K1, Explore's final
 * round, lane P; comp v2, app2.js `go` and `back`). No React state.
 *
 * A card in a list carries `data-fly="<id>"` (the id its page opens with:
 * FCO, gem:hallstatt, a walk's or a beach's id, country:IT, region:...); its
 * photo is `[data-fly-photo]` in it, else its first img. The page finds the
 * card by itself: the last one pressed. So a card only opens its row, and a
 * page opened any other way (a link, a search, the guide) simply opens.
 *
 *   flyIn({ id, page, hero, sheet, foot, nav })   once, as the page mounts
 *   flyOut({ card, hero, gone })                  as it goes, by any way out
 *
 * The way back checks that the card is still there and in sight: a list that
 * scrolled, a tab that changed or another page underneath gives no flight.
 * Reduced motion: none of it, the page is just there.
 */
import { prefersReducedMotion } from '../../lib/motion.js';

const SETTLE = 'cubic-bezier(.22, 1, .36, 1)';
/** A page's code may still have to load, so a press counts for a while. */
const FRESH_MS = 6000;

let pressed = null; // { el, id, at }
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const el = e.target?.closest?.('[data-fly]');
    if (el) pressed = { el, id: el.getAttribute('data-fly'), at: Date.now() };
  }, true);
}

const photoOf = (card) => card?.querySelector?.('[data-fly-photo]') || card?.querySelector?.('img') || null;
const imgOf = (node) => (node?.tagName === 'IMG' ? node : node?.querySelector?.('img')) || null;

/** Is the middle of the card's photo on screen, with nothing over it? */
function inSight(card, photo) {
  if (!card?.isConnected || !photo?.isConnected) return false;
  const r = photo.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return false;
  const x = r.left + r.width / 2;
  const y = r.top + Math.min(r.height / 2, Math.max(8, window.innerHeight - r.top - 8));
  if (x < 0 || x > window.innerWidth || y < 0 || y > window.innerHeight) return false;
  const hit = document.elementFromPoint(x, y);
  return Boolean(hit) && (card.contains(hit) || hit.contains(photo));
}

function flyer(img, home = document.body) {
  const f = document.createElement('div');
  f.className = 'xp-fly';
  f.setAttribute('aria-hidden', 'true');
  const copy = document.createElement('img');
  copy.src = img.currentSrc || img.src;
  copy.alt = '';
  if (img.isConnected) copy.style.objectPosition = getComputedStyle(img).objectPosition;
  f.append(copy);
  home.prepend(f);
  return f;
}
const boxOf = (r, radius) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius });
const run = (el, frames, opts) => el?.animate?.(frames, { easing: SETTLE, fill: 'backwards', ...opts }) || null;
const frontOf = () => document.querySelector('[data-fly-front]');

/** The page opens out of its card. Returns the card's key, or null. */
export function flyIn({ id, page, hero, sheet, foot, nav }) {
  const p = pressed;
  pressed = null;
  if (!page || !p || p.id !== String(id) || Date.now() - p.at > FRESH_MS) return null;
  const photo = photoOf(p.el);
  const img = imgOf(photo);
  if (prefersReducedMotion() || !img || !photo.isConnected || !page.animate) return p.el;
  const from = photo.getBoundingClientRect();
  const to = hero?.getBoundingClientRect();
  if (!to?.width || !from.width) return p.el;
  // In the page, under its pane: the pane rises over the photo it lands on.
  const f = flyer(img, page);
  const radius = getComputedStyle(photo).borderTopLeftRadius || '24px';
  page.classList.add('is-flying');
  const flight = run(f, [boxOf(from, radius === '0px' ? '24px' : radius), boxOf(to, '0px')], { duration: 520, fill: 'both' });
  run(sheet, [{ transform: 'translateY(480px)' }, { transform: 'none' }], { duration: 560, delay: 60 });
  run(foot, [{ transform: 'translateY(110px)' }, { transform: 'none' }], { duration: 460, delay: 220 });
  run(nav, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 240 });
  // The pane's lines come up one after the other, a line that loads a moment
  // later too (99-explore-p.css, .is-arriving).
  page.classList.add('is-arriving');
  setTimeout(() => page.classList.remove('is-arriving'), 1100);
  run(frontOf(), [{ transform: 'none', opacity: 1 }, { transform: 'scale(.94)', opacity: 0 }], { duration: 420, fill: 'none' });
  const land = () => {
    page.classList.remove('is-flying');
    // The page's own photo may still be on its way: the flown one waits for it.
    const own = hero.querySelector('img');
    const drop = () => f.remove();
    if (!own || own.complete) { drop(); return; }
    own.addEventListener('load', drop, { once: true });
    own.addEventListener('error', drop, { once: true });
    setTimeout(drop, 1500);
  };
  flight?.finished.then(land, land);
  return p.el;
}

/**
 * The photo goes back to its card. Called while the page is still in the
 * document (a layout effect's cleanup); it waits for React to take the page
 * out (`gone()`), so a mount that only ran twice flies nowhere.
 */
export function flyOut({ card, hero, gone }) {
  if (!card || prefersReducedMotion()) return;
  const img = [...(hero?.querySelectorAll('img') || [])].find((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && r.left > -r.width / 2 && r.left < r.width / 2;
  }) || null;
  const from = hero?.getBoundingClientRect();
  if (!img || !from || from.bottom < 60) return;
  const src = img.currentSrc || img.src;
  queueMicrotask(() => {
    if (!gone()) return;
    const photo = photoOf(card);
    if (!inSight(card, photo)) return;
    const f = flyer({ currentSrc: src, src });
    const to = photo.getBoundingClientRect();
    const radius = getComputedStyle(photo).borderTopLeftRadius || '24px';
    const flight = run(f, [boxOf(from, '0px'), boxOf(to, radius)], { duration: 420, fill: 'both' });
    run(frontOf(), [{ transform: 'scale(.96)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 380, fill: 'none' });
    const drop = () => f.remove();
    if (flight) flight.finished.then(drop, drop); else drop();
  });
}

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { haptic } from '../../lib/haptics.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import {
  DECK_PHOTO_W, KF_TAP_PX,
  barThumb, cardPose, deckLayout, deckPos, dragVelocity, focusAt, keyTarget, releaseTarget, scrollFor, slideX,
} from './kindFlowModel.js';
import '../../styles/96-plan-r1-deck.css';

/** A mouse release's smooth scroll has surely ended by now (ms), if scrollend never fires. */
const SNAP_BACK_MS = 900;

/**
 * "Viantra's Custom Trips" on Plan home (K1, Plan round 1, owner note 71 b,
 * comp v2; round 1b, owner note 77 f, comp v6-5): a deck of large photo
 * cards, one per kind of ready-made trip. The card in focus stands in the
 * middle; its neighbours turn away and step back.
 *
 * Round 1b: the deck is the browser's own horizontal scroller with
 * scroll-snap on the centre, so a thumb is followed natively, with iOS
 * momentum, and the 3D pose (turn, scale, depth, shade, the photo's pan) is
 * drawn from the scroll position on requestAnimationFrame. A mouse drags it
 * on a desktop. A tap on a side card scrolls it to the middle, a tap on the
 * middle card opens that kind, "Alles" opens them all. Under the deck: the
 * kind in focus by name, and a slim bar whose thumb slides with the scroll
 * (no dots, no count). A tick for every card that passes the middle.
 *
 *   kinds          [{ slug, name, hero: { url } }], names already translated
 *   start          the index in focus first (the season's kind), centred
 *                  before the first paint, so it never jumps
 *   onOpenKind     (slug) that kind's trips
 *   onOpenAll      every ready-made trip
 *
 * One tab stop: the middle card. Arrow keys move one card, Home and End go
 * to the ends; every card carries its name for a screen reader. Reduced
 * motion: no turn, no depth, no pan, no smooth scroll; it still snaps.
 */
export function KindFlow({ kinds = [], start = 0, onOpenKind, onOpenAll }) {
  const { t } = useI18n();
  const n = kinds.length;
  const deckRef = useRef(null);
  const barRef = useRef(null);
  // The deck's own width sets how far it spreads (deckLayout), so it fits
  // whatever column Plan home gives it.
  const [deckW, setDeckW] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth));
  const lay = useMemo(() => deckLayout(deckW), [deckW]);
  const first = Math.min(Math.max(0, start), Math.max(0, n - 1));
  // pos: the scroll position in cards; quiet: no tick until the traveller
  // moves the deck; moved: they did, so a late start no longer recentres it.
  const st = useRef({ pos: first, at: first, raf: 0, quiet: true, moved: false, drag: null, swiped: false, keys: false });
  const [at, setAt] = useState(first);
  const flat = prefersReducedMotion();

  const paint = useCallback(() => {
    const deck = deckRef.current;
    const s = st.current;
    s.raf = 0;
    if (!deck || !n) return;
    s.pos = deckPos(deck.scrollLeft, lay.snap);
    for (const slot of deck.children) paintCard(slot, +slot.dataset.i - s.pos, lay, flat);
    barRef.current?.style.setProperty('--kd-at', barThumb(s.pos, n).toFixed(4));
    const f = focusAt(s.pos, n);
    if (f !== s.at) {
      s.at = f;
      setAt(f);
      if (!s.quiet) haptic('tick');
    }
  }, [n, lay, flat]);

  // Measure the deck before the first paint, and again when it resizes.
  useLayoutEffect(() => {
    const deck = deckRef.current;
    if (!deck) return undefined;
    setDeckW(deck.clientWidth);
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver(() => setDeckW(deck.clientWidth));
    ro.observe(deck);
    return () => ro.disconnect();
  }, [n]);

  // Centre the season's kind before the first paint (and the card in focus
  // after a resize), without motion and without a tick.
  useLayoutEffect(() => {
    const deck = deckRef.current;
    if (!deck || !n) return;
    const s = st.current;
    const to = s.moved ? s.at : first;
    const quiet = s.quiet;
    s.quiet = true;
    deck.scrollLeft = scrollFor(to, lay.snap);
    paint();
    s.quiet = quiet;
  }, [first, n, lay, paint]);

  // The scroll drives the pose, one paint a frame; any input of the
  // traveller's own ends the quiet arrival.
  useEffect(() => {
    const deck = deckRef.current;
    const s = st.current;
    if (!deck) return undefined;
    const onScroll = () => { if (!s.raf) s.raf = requestAnimationFrame(paint); };
    const woke = () => { s.quiet = false; s.moved = true; };
    deck.addEventListener('scroll', onScroll, { passive: true });
    for (const ev of ['pointerdown', 'wheel', 'touchstart', 'keydown']) deck.addEventListener(ev, woke, { passive: true });
    return () => {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      deck.removeEventListener('scroll', onScroll);
      for (const ev of ['pointerdown', 'wheel', 'touchstart', 'keydown']) deck.removeEventListener(ev, woke);
    };
  }, [paint]);

  // React re-renders the cards' style at the pose of its render: paint the live one over it.
  useLayoutEffect(() => { paint(); }, [at, paint]);

  // Focus follows the card in focus while it is in the deck.
  useEffect(() => {
    const deck = deckRef.current;
    if (!deck || !(st.current.keys || deck.contains(document.activeElement))) return;
    deck.querySelector('[aria-current="true"]')?.focus({ preventScroll: true });
  }, [at]);

  // A name never breaks inside a word: a long one shrinks until its longest
  // word fits the card (owner-eye: nothing cut, never under the floor).
  useLayoutEffect(() => {
    const deck = deckRef.current;
    if (!deck) return undefined;
    let live = true;
    const fit = () => { if (live) deck.querySelectorAll('.kd-name').forEach(fitName); };
    fit();
    document.fonts?.ready?.then(fit);
    return () => { live = false; };
  }, [n]);

  if (!n) return null;

  const scrollTo = (i) => {
    deckRef.current?.scrollTo({ left: scrollFor(i, lay.snap), behavior: flat ? 'auto' : 'smooth' });
  };

  const onKeyDown = (e) => {
    const to = keyTarget(e.key, st.current.at, n);
    if (to == null) return;
    e.preventDefault();
    st.current.keys = true;
    scrollTo(to);
  };

  // A mouse drags the row on a desktop; touch and trackpads scroll it natively.
  const onPointerDown = (e) => {
    const s = st.current;
    s.swiped = false;
    s.keys = false;
    if (e.pointerType !== 'mouse' || e.button > 0) return;
    const deck = deckRef.current;
    s.drag = { id: e.pointerId, x0: e.clientX, left0: deck.scrollLeft, from: s.at, moving: false, samples: [{ x: e.clientX, t: e.timeStamp }] };
  };
  const onPointerMove = (e) => {
    const s = st.current;
    const d = s.drag;
    const deck = deckRef.current;
    if (!d || d.id !== e.pointerId || !deck) return;
    const dx = e.clientX - d.x0;
    if (!d.moving) {
      if (Math.abs(dx) < KF_TAP_PX) return;
      d.moving = true;
      // Snap would pull the row back to a card under the hand.
      deck.style.scrollSnapType = 'none';
      deck.setPointerCapture?.(e.pointerId);
      deck.setAttribute('data-drag', '');
    }
    d.samples.push({ x: e.clientX, t: e.timeStamp });
    if (d.samples.length > 8) d.samples.shift();
    deck.scrollLeft = d.left0 - dx;
  };
  const endDrag = (e) => {
    const s = st.current;
    const d = s.drag;
    const deck = deckRef.current;
    if (!d || d.id !== e.pointerId || !deck) return;
    s.drag = null;
    if (!d.moving) return;
    // The click that ends a drag belongs to the drag.
    s.swiped = true;
    deck.removeAttribute('data-drag');
    const vel = dragVelocity(d.samples, lay.snap);
    const to = Math.min(n - 1, Math.max(0, releaseTarget({ pos: s.pos, vel, from: d.from, dx: e.clientX - d.x0 })));
    // Snap comes back once the row rests on the card, so it cannot cut the glide short.
    let timer = 0;
    const back = () => { clearTimeout(timer); deck.removeEventListener('scrollend', back); deck.style.scrollSnapType = ''; };
    deck.addEventListener('scrollend', back);
    timer = setTimeout(back, flat ? 0 : SNAP_BACK_MS);
    scrollTo(to);
  };

  const onPick = (e, i, slug) => {
    const s = st.current;
    // A keyboard click (detail 0) is never the end of a drag.
    if (s.swiped && e.detail !== 0) { s.swiped = false; return; }
    if (i !== at) { scrollTo(i); return; }
    haptic('tick');
    onOpenKind(slug);
  };

  return (
    <section className="kf kd pfa" style={{ '--t': 360 }} aria-labelledby="kf-h">
      <h2 className="pfx-h kd-h" id="kf-h">{t('pf.custom.title')}</h2>
      <div className="kd-deck" ref={deckRef} role="group" aria-labelledby="kf-h" onKeyDown={onKeyDown}
        style={{ '--kd-snap': `${lay.snap}px`, '--kd-pad': `${Math.max(0, (deckW - lay.snap) / 2)}px` }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        {kinds.map((k, i) => {
          const on = i === at;
          const pose = poseOf(i - st.current.pos, lay, flat);
          // The slot holds the card's even place in the row and its snap
          // point; only the card inside turns, so the snap never moves.
          return (
            <div className="kd-slot" key={k.slug} data-i={i} style={{ zIndex: pose.layer }}>
              <Pressable className={`kd-card${on ? ' is-on' : ''}`} data-kind={k.slug} data-i={i}
                aria-current={on ? 'true' : undefined} tabIndex={on ? 0 : -1}
                aria-label={on ? t('pf.custom.open', { name: k.name }) : k.name}
                style={poseStyle(pose)}
                onClick={(e) => onPick(e, i, k.slug)}>
                <span className="kd-face">
                  <HeroImage url={k.hero.url} image={k.hero} className="kd-photo" maxWidth={1280} ratio={[3, 4]} sizes={`${DECK_PHOTO_W}px`} />
                  <span className="kd-shade" />
                  <span className="kd-name" aria-hidden="true">{k.name}</span>
                  <span className="kd-cue" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
                </span>
              </Pressable>
            </div>
          );
        })}
      </div>
      <div className="kd-foot">
        <span className="kd-now" key={at} aria-hidden="true">{kinds[at]?.name}</span>
        <span className="kd-bar" ref={barRef} aria-hidden="true"><i /></span>
        <Pressable className="kd-all" haptic="tick" title={t('pf.custom.all')} onClick={onOpenAll}>
          {t('pf.custom.allPill')}<HouseIcon.arrow size={16} />
        </Pressable>
      </div>
    </section>
  );
}

/** Card d cards from the centre: its pose, and the shift from its place in the row to it. */
function poseOf(d, lay, flat) {
  const p = cardPose(d, { flat, side: lay.side, first: lay.first, step: lay.step });
  return { ...p, shift: slideX(d, p, lay.snap) };
}

/** A pose as React's inline style, for the first paint of a card. */
function poseStyle(p) {
  return {
    transform: transformOf(p),
    opacity: p.opacity,
    visibility: p.opacity > 0 ? 'visible' : 'hidden',
    '--kd-shade': p.shade,
    '--kd-pan': p.pan,
    '--kd-label': p.label,
    '--kd-cue': p.cue,
  };
}

/** The same pose written straight onto a mounted card and its slot, every frame. */
function paintCard(slot, d, lay, flat) {
  const p = poseOf(d, lay, flat);
  slot.style.zIndex = String(p.layer);
  const el = slot.firstElementChild;
  if (!el) return;
  const s = el.style;
  s.transform = transformOf(p);
  s.opacity = String(p.opacity);
  s.visibility = p.opacity > 0 ? 'visible' : 'hidden';
  s.setProperty('--kd-shade', String(p.shade));
  s.setProperty('--kd-pan', String(p.pan));
  s.setProperty('--kd-label', String(p.label));
  s.setProperty('--kd-cue', String(p.cue));
}

/** Shrinks a card's name one px at a time while a word runs past its box; 18 px is the floor. */
function fitName(el) {
  el.style.fontSize = '';
  el.classList.remove('is-tight');
  let size = parseFloat(getComputedStyle(el).fontSize) || 0;
  while (el.scrollWidth > el.clientWidth + 0.5 && size > NAME_FLOOR_PX) {
    size -= 1;
    el.style.fontSize = `${size}px`;
  }
  // Still too long at the floor: only then may the word wrap.
  if (el.scrollWidth > el.clientWidth + 0.5) el.classList.add('is-tight');
}
const NAME_FLOOR_PX = 18;

const transformOf = (p) => `translate3d(${p.shift.toFixed(2)}px, 0, ${p.z.toFixed(1)}px) rotateY(${p.turn.toFixed(2)}deg) scale(${p.scale.toFixed(4)})`;

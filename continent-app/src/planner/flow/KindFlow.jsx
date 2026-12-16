import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { haptic } from '../../lib/haptics.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import {
  DECK_PHOTO_W, KF_TAP_PX, DECK,
  cardPose, deckLayout, dragVelocity, focusAt, positionFor, releaseTarget, ringOffset, springStep, swipeDir, windowOf,
} from './kindFlowModel.js';
import '../../styles/96-plan-r1-deck.css';

/**
 * "Viantra's Custom Trips" on Plan home (K1, Plan round 1, owner note 71 b,
 * comp v2): a deck of large photo cards, one per kind of ready-made trip.
 * The card in focus stands in the middle; its neighbours turn away and step
 * back. The cards follow the finger, a release carries on with its speed
 * and a spring settles them on one card with a little overshoot. A tap on a
 * side card brings it to the middle, a tap on the middle card opens that
 * kind, "Alles" opens them all. A small track under the deck shows where
 * the traveller is.
 *
 *   kinds          [{ slug, name, hero: { url } }], names already translated
 *   start          the index in focus first (the season's kind)
 *   onOpenKind     (slug) that kind's trips
 *   onOpenAll      every ready-made trip
 *
 * One tab stop: the middle card. Arrow keys move along the ring, Home and
 * End jump; every card carries its name for a screen reader. Reduced
 * motion: no turn, no depth, no zoom and no spring; a swipe or a key still
 * changes the card, at once.
 *
 * The motion runs outside React: one requestAnimationFrame loop writes each
 * card's transform while the deck moves and stops when it rests. React only
 * re-renders when the card in focus changes.
 */
export function KindFlow({ kinds = [], start = 0, onOpenKind, onOpenAll }) {
  const { t } = useI18n();
  const n = kinds.length;
  const deckRef = useRef(null);
  // The deck's own width sets how far it spreads (deckLayout), so it fits
  // whatever column Plan home gives it.
  const [deckW, setDeckW] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth));
  const { side, first, step } = deckLayout(deckW);
  // pos: where the deck stands now; target: where the spring takes it.
  const st = useRef({ pos: start, vel: 0, target: start, at: start, raf: 0, last: 0, drag: null, swiped: false, quiet: false, moved: false });
  const [at, setAt] = useState(start);
  const flat = prefersReducedMotion();

  const paintAll = useCallback(() => {
    const deck = deckRef.current;
    const s = st.current;
    if (!deck || !n) return;
    for (const card of deck.children) paint(card, cardPose(ringOffset(+card.dataset.i, s.pos, n), { flat, side, first, step }));
    const f = focusAt(s.pos, n);
    if (f !== s.at) {
      s.at = f;
      setAt(f);
      // One tick for every card that passes the middle (never on the arrival).
      if (!s.quiet) haptic('tick');
    }
  }, [n, flat, side, first, step]);

  const frame = useCallback((now) => {
    const s = st.current;
    const dt = s.last ? (now - s.last) / 1000 : 1 / 60;
    s.last = now;
    const r = springStep(s.pos, s.vel, s.target, dt);
    s.pos = r.pos;
    s.vel = r.vel;
    paintAll();
    if (r.done || s.drag?.moving) { s.raf = 0; s.last = 0; s.quiet = false; return; }
    s.raf = requestAnimationFrame(frame);
  }, [paintAll]);

  const settle = useCallback(() => {
    const s = st.current;
    if (flat) { s.pos = s.target; s.vel = 0; paintAll(); return; }
    if (!s.raf) s.raf = requestAnimationFrame(frame);
  }, [flat, frame, paintAll]);

  // The index arrives after the first paint: follow its start until the
  // traveller has moved the deck themselves.
  useLayoutEffect(() => {
    const s = st.current;
    if (s.moved || !n) return;
    s.quiet = true;
    s.pos = s.target = Math.min(start, n - 1);
    s.vel = 0;
    // Plan's staged arrival: the deck slides in from the right once.
    if (!flat && deckRef.current?.closest('.is-arriving')) { s.pos += 2.4; settle(); }
    else paintAll();
  }, [start, n, flat, settle, paintAll]);

  // A new window of cards mounts as the focus moves: paint them where they stand.
  useLayoutEffect(() => { paintAll(); }, [at, paintAll]);
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);
  useLayoutEffect(() => {
    const deck = deckRef.current;
    if (!deck) return undefined;
    setDeckW(deck.clientWidth);
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver(() => setDeckW(deck.clientWidth));
    ro.observe(deck);
    return () => ro.disconnect();
  }, [n]);
  // Focus follows the card in focus while it is in the deck, through every
  // card a jump (Home, End) passes, so it never stays behind on a side card.
  useEffect(() => {
    const deck = deckRef.current;
    // A key jump without motion can unmount the focused card at once, so a
    // key press keeps the claim even when focus already fell to the page.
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
  }, [at, n]);

  if (!n) return null;
  const go = (pos) => {
    const s = st.current;
    s.moved = true;
    s.quiet = false;
    s.target = pos;
    settle();
  };

  const onKeyDown = (e) => {
    const s = st.current;
    const base = Math.round(s.target);
    const next = e.key === 'ArrowRight' ? base + 1 : e.key === 'ArrowLeft' ? base - 1
      : e.key === 'Home' ? positionFor(0, base, n) : e.key === 'End' ? positionFor(n - 1, base, n) : null;
    if (next == null) return;
    e.preventDefault();
    s.keys = true;
    go(next);
  };

  const onPointerDown = (e) => {
    if (e.button > 0) return;
    const s = st.current;
    s.swiped = false;
    s.keys = false;
    // A finger on a moving deck catches it where it is; one on a deck that
    // has all but settled leaves it to rest, so its tap still opens.
    const caught = s.raf !== 0 && (Math.abs(s.pos - s.target) > 0.08 || Math.abs(s.vel) > 0.6);
    if (caught) { cancelAnimationFrame(s.raf); s.raf = 0; s.last = 0; s.vel = 0; }
    s.drag = { id: e.pointerId, x0: e.clientX, pos0: s.pos, from: Math.round(s.pos), moving: false, caught, samples: [{ x: e.clientX, t: e.timeStamp }] };
  };
  const onPointerMove = (e) => {
    const s = st.current;
    const d = s.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.moving) {
      if (Math.abs(dx) < KF_TAP_PX) return;
      // A drag, not a tap: the deck takes the finger.
      d.moving = true;
      s.moved = true;
      s.quiet = false;
      if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; s.last = 0; s.vel = 0; }
      // Pick up from wherever the deck stands now, without a jump.
      d.pos0 = s.pos + dx / DECK.drag;
      deckRef.current?.setPointerCapture?.(e.pointerId);
      deckRef.current?.setAttribute('data-drag', '');
    }
    d.samples.push({ x: e.clientX, t: e.timeStamp });
    if (d.samples.length > 8) d.samples.shift();
    if (flat) return;
    s.pos = d.pos0 - dx / DECK.drag;
    paintAll();
  };
  const endDrag = (e, cancelled) => {
    const s = st.current;
    const d = s.drag;
    if (!d || d.id !== e.pointerId) return;
    s.drag = null;
    deckRef.current?.removeAttribute('data-drag');
    // A tap that caught a moving deck only stops it; it settles on and opens nothing.
    if (!d.moving && d.caught) { s.swiped = true; settle(); return; }
    if (!d.moving) return;
    // The click that ends a drag belongs to the drag.
    s.swiped = true;
    const dx = e.clientX - d.x0;
    if (cancelled) { go(Math.round(s.pos)); return; }
    if (flat) { go(d.from + swipeDir(dx)); return; }
    s.vel = dragVelocity(d.samples);
    go(releaseTarget({ pos: s.pos, vel: s.vel, from: d.from, dx }));
  };

  const onPick = (e, i, slug) => {
    const s = st.current;
    // A keyboard click (detail 0) is never the end of a drag.
    if (s.swiped && e.detail !== 0) { s.swiped = false; return; }
    if (i !== at) { go(positionFor(i, s.pos, n)); return; }
    haptic('tick');
    onOpenKind(slug);
  };

  // One card more on each side than stand in view, so the next one fades in.
  const shown = windowOf(n, at, side + 1);
  return (
    <section className="kf kd pfa" style={{ '--t': 360 }} aria-labelledby="kf-h">
      <h2 className="pfx-h kd-h" id="kf-h">{t('pf.custom.title')}</h2>
      <div className="kd-deck" ref={deckRef} role="group" aria-labelledby="kf-h" onKeyDown={onKeyDown}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e, false)} onPointerCancel={(e) => endDrag(e, true)}>
        {shown.map((i) => {
          const k = kinds[i];
          const on = i === at;
          return (
            <Pressable key={k.slug} className={`kd-card${on ? ' is-on' : ''}`} data-kind={k.slug} data-i={i}
              aria-current={on ? 'true' : undefined} tabIndex={on ? 0 : -1}
              aria-label={on ? t('pf.custom.open', { name: k.name }) : k.name}
              style={poseStyle(cardPose(ringOffset(i, st.current.pos, n), { flat, side, first, step }))}
              onClick={(e) => onPick(e, i, k.slug)}>
              <span className="kd-face">
                <HeroImage url={k.hero.url} image={k.hero} className="kd-photo" maxWidth={1280} ratio={[3, 4]} sizes={`${DECK_PHOTO_W}px`} />
                <span className="kd-shade" />
                <span className="kd-name" aria-hidden="true">{k.name}</span>
                <span className="kd-cue" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
              </span>
            </Pressable>
          );
        })}
      </div>
      <div className="kd-foot">
        <span className="kd-track" aria-hidden="true">
          {kinds.map((k, i) => <i key={k.slug} className={i === at ? 'is-on' : undefined} />)}
        </span>
        <Pressable className="kd-all" haptic="tick" title={t('pf.custom.all')} onClick={onOpenAll}>
          {t('pf.custom.allPill')}<HouseIcon.arrow size={16} />
        </Pressable>
      </div>
    </section>
  );
}

/** A pose as React's inline style, for the first paint of a card. */
function poseStyle(p) {
  return {
    transform: transformOf(p),
    zIndex: p.layer,
    opacity: p.opacity,
    visibility: p.opacity > 0 ? 'visible' : 'hidden',
    '--kd-shade': p.shade,
    '--kd-pan': p.pan,
    '--kd-label': p.label,
    '--kd-cue': p.cue,
  };
}

/** The same pose written straight onto a mounted card, every frame. */
function paint(el, p) {
  const s = el.style;
  s.transform = transformOf(p);
  s.zIndex = String(p.layer);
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

const transformOf = (p) => `translate3d(${p.x.toFixed(2)}px, 0, ${p.z.toFixed(1)}px) rotateY(${p.turn.toFixed(2)}deg) scale(${p.scale.toFixed(4)})`;

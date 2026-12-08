import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { IconButton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { haptic } from '../../lib/haptics.js';
import { useHasHeader } from '../../hooks/useIsDesktop.js';
import { KF_SIDE, KF_SIDE_WIDE, sliverLevel, stepFocus, swipeDir, windowOf } from './kindFlowModel.js';

/**
 * "Viantra's Custom Trips" on Plan home (K1, reel tabs v2, checkpoint C): a
 * cover-flow of photo slivers, one per kind of ready-made trip, its name
 * written along it; the one in focus opens wide. A tap or a swipe brings
 * another kind into focus, a tap on the open one opens that kind, the arrow
 * opens them all. The slivers sit on the page's own ground (no card).
 *
 *   kinds          [{ slug, name, hero: { url } }], names already translated
 *   start          the index in focus first (the season's kind)
 *   onOpenKind     (slug) that kind's trips
 *   onOpenAll      every ready-made trip
 *
 * One tab stop: the open sliver. Arrow keys move the focus along the ring,
 * Home and End jump; the vertical names are for the eye, each button carries
 * its name for a screen reader.
 */
export function KindFlow({ kinds = [], start = 0, onOpenKind, onOpenAll }) {
  const { t } = useI18n();
  const [focus, setFocus] = useState(start);
  const moved = useRef(false);
  const refocus = useRef(false);
  const drag = useRef({ id: null, x: 0, swiped: false });
  const rowRef = useRef(null);
  const wide = useHasHeader();
  const n = kinds.length;

  // The index arrives after the first paint: follow its start until the
  // traveller has moved the row themselves.
  useEffect(() => { if (!moved.current) setFocus(start); }, [start]);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    rowRef.current?.querySelector('[aria-current="true"]')?.focus();
  }, [focus]);

  if (!n) return null;
  const at = Math.min(focus, n - 1);
  const move = (i) => {
    if (i === at) return;
    moved.current = true;
    setFocus(i);
    haptic('tick');
  };
  const onKeyDown = (e) => {
    const next = e.key === 'ArrowRight' ? stepFocus(at, 1, n) : e.key === 'ArrowLeft' ? stepFocus(at, -1, n)
      : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (next == null) return;
    e.preventDefault();
    refocus.current = true;
    move(next);
  };
  const onPointerDown = (e) => { drag.current = { id: e.pointerId, x: e.clientX, swiped: false }; };
  const onPointerUp = (e) => {
    if (drag.current.id !== e.pointerId) return;
    const dir = swipeDir(e.clientX - drag.current.x);
    drag.current = { id: null, x: 0, swiped: dir !== 0 };
    if (dir) move(stepFocus(at, dir, n));
  };
  const onPick = (i, slug) => {
    // The click that ends a swipe belongs to the swipe.
    if (drag.current.swiped) { drag.current.swiped = false; return; }
    if (i !== at) { move(i); return; }
    haptic('tick');
    onOpenKind(slug);
  };

  return (
    <section className="kf pfa" style={{ '--t': 360 }} aria-labelledby="kf-h">
      <div className="kf-head">
        <div className="kf-heads">
          <h2 className="pfx-h" id="kf-h">{t('pf.custom.title')}</h2>
          <p className="kf-sub">{t('pf.custom.sub', { n })}</p>
        </div>
        <IconButton className="kf-all" label={t('pf.custom.all')} haptic="tick" onClick={onOpenAll}>
          <HouseIcon.arrow size={20} />
        </IconButton>
      </div>
      <div className="kf-row" ref={rowRef} role="group" aria-labelledby="kf-h" onKeyDown={onKeyDown}
        onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { drag.current = { id: null, x: 0, swiped: false }; }}>
        {windowOf(n, at, wide ? KF_SIDE_WIDE : KF_SIDE).map((i) => {
          const k = kinds[i];
          const on = i === at;
          return (
            <Pressable key={k.slug} className={`kf-sl is-n${sliverLevel(i, at, n)}`} data-kind={k.slug}
              aria-current={on ? 'true' : undefined} tabIndex={on ? 0 : -1}
              aria-label={on ? t('pf.custom.open', { name: k.name }) : k.name}
              onClick={() => onPick(i, k.slug)}>
              <HeroImage url={k.hero.url} className="kf-img" maxWidth={480} ratio={[3, 4]} sizes="132px" />
              <span className="kf-name" aria-hidden="true">{k.name}</span>
            </Pressable>
          );
        })}
      </div>
    </section>
  );
}

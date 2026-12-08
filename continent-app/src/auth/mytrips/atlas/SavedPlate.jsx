import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { PlusIcon } from '../../../components/Icons.jsx';
import { HeroImage } from '../../../components/HeroImage.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { formatMoney } from '../../../lib/money.js';
import { AtlasPlate } from './AtlasPlate.jsx';
import { project } from './project.js';
import { pickStamps, fanOut, stampRoom, apart } from './stampLayout.js';

const MAX_Z = 8;
// From this zoom every place in view with a photo shows as a stamp.
const PHOTO_Z = 2;
// K1 commit 8 (`mytrips-saved-map.png`): a few places all show as photo
// stamps from the start; more than this many start with one a country.
const FEW = 10;
// The stamps' turns, as the picture's six.
const TILTS = [-5, 4, -3, 5, -4, 3];
// The zoom discs' corner (two 44 px discs, 12 px in): no stamp under them.
const ZOOM_CORNER = { w: 64, h: 116 };
const pct = (vb, x, y) => ({ left: `${(((x - vb.x) / vb.w) * 100).toFixed(2)}%`, top: `${(((y - vb.y) / vb.h) * 100).toFixed(2)}%` });
const NO_TRIPS = { routes: [], stops: [], corners: [], labels: [], here: null };

function MinusIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M5 12h14" />
    </svg>
  );
}

/**
 * The Saved tab's map (G12; K1 `mytrips-saved-map.png`): the real plate of
 * Europe on warm sand with the saved places on it as tilted photo stamps.
 * No trip routes, no hatch and no count pills: the stamps are the subject
 * and the chips under the map carry the counts.
 *
 * The plate opens on one stamp a country (the rest are dots); a tap on a
 * country filters the list to it and shows all its saves as stamps. Zoom
 * (the +/- control, the wheel, a double click or tap, a pinch) redraws the
 * plate's own viewBox up to 8x, so hairlines keep their screen size; drag
 * pans once zoomed. From zoom 2 every place in view with a photo is a
 * stamp. The list stays the main path for the keyboard; the stamps are a
 * pointer shortcut to a card.
 *
 *   points   [{ lat, lon, name, img, key, cc }]
 *   cc       the country filter (ISO2) or ''
 *   onCountry(iso or '')   a country or pill tap
 *   onPin(point)           a pin tap
 *   hot      the hovered card's key: its pin shows the name and price plate
 *   chosen   the picked pin's key: rung, no plate (K1, `mytrips-saved-map.png`:
 *            the ringed card under the map already names it and its price)
 */
export function SavedPlate({ geo, europe, points, cc = '', hot = '', chosen = '', sweepKey = '', onCountry, onPin }) {
  const { t } = useI18n();
  const box = useRef(null);
  const vbRef = useRef(null);
  const [mz, setMz] = useState({ z: 1, cx: null, cy: null });
  // A list switch the traveller made sweeps the hatch in, west to east; two
  // names alternate so each switch restarts it. Never at first paint.
  const [lastSweep, setLastSweep] = useState(sweepKey);
  const [sweeps, setSweeps] = useState(0);
  if (lastSweep !== sweepKey) { setLastSweep(sweepKey); setSweeps((n) => n + 1); }
  const gesture = useRef({ ptrs: new Map(), drag: null, pinch: null, moved: false, lastTap: 0, lastType: '' });

  const zoomBy = useCallback((f, mx, my) => {
    const vb = vbRef.current;
    const el = box.current;
    if (!vb || !el) return;
    const r = el.getBoundingClientRect();
    setMz((s) => {
      const z1 = Math.min(MAX_Z, Math.max(1, s.z * f));
      if (z1 <= 1.01) return { z: 1, cx: null, cy: null };
      const cx = vb.x + vb.w / 2;
      const cy = vb.y + vb.h / 2;
      const px = mx == null ? cx : vb.x + ((mx - r.left) / r.width) * vb.w;
      const py = my == null ? cy : vb.y + ((my - r.top) / r.height) * vb.h;
      return { z: z1, cx: px - (px - cx) * (s.z / z1), cy: py - (py - cy) * (s.z / z1) };
    });
  }, []);

  // The wheel zooms the plate, not the page: it needs a listener that may
  // prevent the default, which React's onWheel cannot.
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const onWheel = (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.25 : 0.8, e.clientX, e.clientY); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomBy]);

  const plateEl = () => box.current?.querySelector('.atlas-plate');
  const dist = (m) => { const [a, b] = [...m.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const onPointerDown = (e) => {
    if (e.target.closest('button')) return;
    const g = gesture.current;
    g.lastType = e.pointerType;
    g.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    g.moved = false;
    if (g.ptrs.size === 2) {
      g.drag = null;
      const p = plateEl();
      if (p) p.style.transform = '';
      g.pinch = { d: dist(g.ptrs) };
    } else if (mz.z > 1) g.drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerMove = (e) => {
    const g = gesture.current;
    if (!g.ptrs.has(e.pointerId)) return;
    g.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.pinch && g.ptrs.size === 2) {
      const d = dist(g.ptrs);
      if (g.pinch.d > 0 && Math.abs(d / g.pinch.d - 1) > 0.03) {
        const [a, b] = [...g.ptrs.values()];
        zoomBy(d / g.pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
        g.pinch.d = d;
        g.moved = true;
      }
      return;
    }
    if (!g.drag) return;
    const dx = e.clientX - g.drag.x;
    const dy = e.clientY - g.drag.y;
    if (!g.moved && Math.abs(dx) + Math.abs(dy) > 4) {
      g.moved = true;
      box.current?.setPointerCapture?.(e.pointerId);
      box.current?.classList.add('is-dragging');
    }
    const p = plateEl();
    if (g.moved && p) p.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const onPointerUp = (e) => {
    const g = gesture.current;
    g.ptrs.delete(e.pointerId);
    if (g.ptrs.size < 2) g.pinch = null;
    const d = g.drag;
    if (d && d.id === e.pointerId) {
      g.drag = null;
      box.current?.classList.remove('is-dragging');
      const p = plateEl();
      if (p) p.style.transform = '';
      const vb = vbRef.current;
      const r = box.current?.getBoundingClientRect();
      if (g.moved && vb && r?.width) {
        const dx = ((e.clientX - d.x) / r.width) * vb.w;
        const dy = ((e.clientY - d.y) / r.height) * vb.h;
        setMz((s) => ({ ...s, cx: (s.cx ?? vb.x + vb.w / 2) - dx, cy: (s.cy ?? vb.y + vb.h / 2) - dy }));
      }
    }
    // A double tap on touch zooms in (a phone does not always send dblclick).
    if (e.pointerType === 'touch' && !g.moved && !e.target.closest('button')) {
      const now = e.timeStamp;
      if (now - g.lastTap < 320) { zoomBy(1.8, e.clientX, e.clientY); g.lastTap = 0; } else g.lastTap = now;
    }
  };
  // A drag or a pinch ends in a click on whatever is under it: not a pick.
  const onClickCapture = (e) => {
    if (gesture.current.moved) { e.stopPropagation(); e.preventDefault(); gesture.current.moved = false; }
  };
  const onDoubleClick = (e) => {
    if (gesture.current.lastType === 'touch' || e.target.closest('button')) return;
    zoomBy(1.8, e.clientX, e.clientY);
  };

  const pins = useMemo(() => {
    const seen = {};
    return points.map((p) => {
      const at = project(p.lat, p.lon);
      if (!at) return null;
      const c = String(p.cc || '').toUpperCase();
      const j = (seen[c] = (seen[c] ?? -1) + 1);
      return { ...p, cc: c, x: at[0], y: at[1], j };
    }).filter(Boolean);
  }, [points]);
  const per = useMemo(() => {
    const out = {};
    pins.forEach((p) => { if (p.cc) out[p.cc] = (out[p.cc] || 0) + 1; });
    return out;
  }, [pins]);
  const pick = cc.toUpperCase();
  // K1 commit 8 (`mytrips-saved-map.png`): the plate frames the places shown, so a country filter brings them close.
  // With a country picked the frame is tighter and padded wide, so its stamps stand in the middle with room to fan out.
  const layer = useMemo(() => ({
    ...europe, ...NO_TRIPS, whole: !pins.length, focus: pins.map((p) => [p.x, p.y]), pad: pick ? 0.6 : 0.35, minW: pick ? 200 : 320,
  }), [europe, pins, pick]);

  const overlay = (vb, k) => {
    vbRef.current = vb;
    const r = box.current?.getBoundingClientRect();
    const wpx = r?.width || vb.w / k;
    const hpx = r?.height || vb.h / k;
    // Places in one spot fan out a few pixels, as in the prototype.
    const off = (p) => [((p.j % 5) - 2) * 3 * k, ((Math.floor(p.j / 5) % 3) - 1) * 3 * k];
    const px = (p) => ({ x: (p.x - vb.x) / k, y: (p.y - vb.y) / k });
    // K1 (the Fable judge of My trips, fix 1; `mytrips-saved-map.png`): the
    // plate opens on photo stamps, one a country; a picked country, a few
    // saves or a closer zoom show every save in view as a stamp. Stamps that
    // would overlap fan out, so each can be tapped; the rest stay dots.
    const all = !!pick || pins.length <= FEW || mz.z >= PHOTO_Z;
    const inView = (p) => { const s = px(p); return s.x >= 0 && s.y >= 0 && s.x <= wpx && s.y <= hpx; };
    const want = pickStamps(pins.filter((p) => inView(p) && !(pick && p.cc !== pick)), { all, first: chosen })
      // The opening view stays light (the picture draws six on a phone); a picked country or a zoom may fill the plate.
      .slice(0, Math.max(1, Math.round(stampRoom(wpx, hpx) * (all ? 1 : 0.75))));
    const fanned = fanOut(want.map(px), { w: wpx, h: hpx }, { keep: ZOOM_CORNER });
    // A stamp the plate's edge left no room for stays a dot.
    const clear = apart(fanned);
    const stamps = clear.map((i) => want[i]);
    const spots = clear.map((i) => fanned[i]);
    const stampAt = new Map(stamps.map((p, i) => [p.key, i]));
    return (
      <div className="atlas-pins">
        {pins.filter((p) => !stampAt.has(p.key)).map((p) => {
          const [jx, jy] = off(p);
          const dim = pick && p.cc !== pick ? ' is-dim' : '';
          const on = p.key === chosen ? ' is-on' : '';
          return <span key={p.key} className={`atlas-pin-dot${dim}${on}`} style={pct(vb, p.x + jx, p.y + jy)} onClick={() => onPin?.(p)} aria-hidden="true" />;
        })}
        {stamps.map((p, i) => (
          <span
            key={p.key}
            className={`atlas-pin-photo${p.key === chosen ? ' is-on' : ''}`}
            style={{ left: `${spots[i].x.toFixed(1)}px`, top: `${spots[i].y.toFixed(1)}px`, '--r': `${TILTS[i % TILTS.length]}deg` }}
            onClick={() => onPin?.(p)}
            aria-hidden="true"
          >
            <HeroImage url={p.img} city={p.name} iso2={p.cc} className="atlas-pin-img" maxWidth={120} ratio={[1, 1]} sizes="58px" />
            <b className="atlas-pin-name">{p.name}</b>
          </span>
        ))}
        {pins.filter((p) => p.key === hot && p.key !== chosen).map((p) => (
          <span key={`hot-${p.key}`} className="atlas-pinplate" style={pct(vb, p.x, p.y)} aria-hidden="true">
            {p.img && <HeroImage url={p.img} city={p.name} iso2={p.cc} className="atlas-pinplate-img" maxWidth={120} ratio={[1, 1]} sizes="28px" />}
            <b>{p.name}</b>
            <span>{Number.isFinite(p.fig) ? formatMoney(p.fig) : t('saved.factNoPrice')}</span>
          </span>
        ))}
      </div>
    );
  };

  const nCountries = Object.keys(per).length;
  // The countries that hold a saved place take one flat sand tone; no hatch on this plate.
  const wish = useMemo(() => new Set(Object.keys(per)), [per]);
  return (
    <div
      ref={box}
      className={`atlas-zoom${mz.z > 1 ? ' is-zoomed' : ''}${sweeps ? ` is-sweep-${sweeps % 2}` : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={onClickCapture}
      onDoubleClick={onDoubleClick}
    >
      <AtlasPlate
        geo={geo}
        layer={layer}
        been={europe?.been}
        next={europe?.next}
        label={t('mt.mapSaved', { n: pins.length, c: nCountries })}
        picked={pick}
        onPick={(c) => onCountry?.(c || '')}
        zoom={mz}
        overlay={overlay}
        wish={wish}
        flat
      >
      </AtlasPlate>
      <div className="atlas-zoomctl">
        <Pressable haptic="tick" aria-label={t('mt.zoomIn')} disabled={mz.z >= MAX_Z} onClick={() => zoomBy(1.7)}><PlusIcon size={20} /></Pressable>
        <Pressable haptic="tick" aria-label={t('mt.zoomOut')} disabled={mz.z <= 1} onClick={() => zoomBy(1 / 1.7)}><MinusIcon size={20} /></Pressable>
      </div>
    </div>
  );
}

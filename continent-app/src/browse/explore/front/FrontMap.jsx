/*
 * Explore's one map, for all six kinds (K1, the final round). It fills the
 * screen under the floating bar; its sheet lists what is in view, best first.
 *
 * Every row of the list stands on the map as a dot. The best that fit in the
 * open part of the screen are photo pins, chosen so that no two touch; a
 * route or a ride draws its line. A tap on a pin or a dot picks: the pin
 * grows, wears its score, and the sheet scrolls to its row. A tap on the
 * picked pin, or on the row, opens the page. A filter changes what stands
 * here and never moves the camera; another kind or country frames it anew.
 *
 *   rows     the list's own rows, in its order; vm(row) as the card draws it
 *   fitKey   changes when the camera should frame the rows again
 *   active   false while the list shows; the map keeps its place meanwhile
 */
import React from 'react';
import { createPortal } from 'react-dom';
import maplibregl from '../../../map/maplibre.js';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ErrorBlock } from '../../../components/StateBlocks.jsx';
import { LadderImg } from '../../../components/HeroImage.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { ScoreArch } from '../../../components/ui/ScoreArch.jsx';
import { useIsDesktop } from '../../../hooks/useIsDesktop.js';
import { useI18n } from '../../../i18n/index.jsx';
import { cartaMapStyle } from '../../../lib/map/cartaMapStyle.js';
import { basemapFallback, registerPmtiles } from '../../../lib/map/pmtilesProtocol.js';
import { scrollBehavior } from '../../../lib/motion.js';
import { houseBasemap } from '../../../map/houseBasemap.js';
import { tokenColour } from '../../../map/tokenColors.js';
import { FrontRow } from './FrontCard.jsx';
import { setFront, useFront } from './frontStore.js';
import { Ic } from './icons.jsx';

const EUROPE = [[-11, 35], [32, 62]];
// Far enough south that Sicily can stand above the sheet.
const EUROPE_MAX = [[-40, -15], [60, 76]];
const STYLE_WAIT_MS = 12000;
const PIN = 56;
const PINS = 12;        // photo pins at most
const ROWS = 40;        // rows in the sheet; the list holds the rest
const REST_MS = 220;    // the camera rests this long before the sheet follows
const WIDE_DEG = 25;    // rows wider apart than this are framed by their first
const FIRST = 8;
const TAP = 22;         // a dot answers a finger this far away
const EMPTY = { type: 'FeatureCollection', features: [] };
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const num = (v) => typeof v === 'number' && Number.isFinite(v);

function pointsOf(items) {
  return { type: 'FeatureCollection', features: items.map((m, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [m.lon, m.lat] }, properties: { id: m.id, at: i } })) };
}
function linesOf(items) {
  return { type: 'FeatureCollection', features: items.filter((m) => m.line).map((m) => ({ type: 'Feature', geometry: m.line, properties: { id: m.id } })) };
}

function addLayers(map, items) {
  if (map.getSource('xf-dots')) return;
  const cream = tokenColour('--surface');
  const line = tokenColour('--umber-700');
  const hot = tokenColour('--action');
  const round = { 'line-cap': 'round', 'line-join': 'round' };
  map.addSource('xf-lines', { type: 'geojson', data: linesOf(items) });
  map.addSource('xf-dots', { type: 'geojson', data: pointsOf(items) });
  map.addLayer({ id: 'xf-casing', type: 'line', source: 'xf-lines', minzoom: 5, layout: round, paint: { 'line-color': cream, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 14, 8], 'line-opacity': 0.9 } });
  map.addLayer({ id: 'xf-line', type: 'line', source: 'xf-lines', minzoom: 5, layout: round, paint: { 'line-color': line, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.5, 14, 4.5] } });
  map.addLayer({ id: 'xf-hot', type: 'line', source: 'xf-lines', layout: round, filter: ['==', ['get', 'id'], ''], paint: { 'line-color': hot, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 14, 6] } });
  // Seen from afar only the list's first rows have a dot; every step closer
  // brings more, and from a region on all of them stand there.
  map.addLayer({ id: 'xf-dot', type: 'circle', source: 'xf-dots', filter: ['<', ['get', 'at'], ['step', ['zoom'], 80, 4, 160, 5, 400, 6, 1200, 7, 1e6]], paint: {
    'circle-color': line, 'circle-stroke-color': cream,
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 2.5, 7, 5],
    'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 0.75, 7, 1.5],
  } });
}

/** The part of the map no chrome covers, in canvas pixels. */
function openPart(map, wide) {
  const c = map.getContainer().getBoundingClientRect();
  // Its place in the layout: on the way in it is drawn lower than it stands.
  const pane = document.querySelector('.xf-map:not(.is-off) .xf-pane');
  const bar = document.querySelector('.xf-band')?.getBoundingClientRect();
  const minis = document.querySelector('.xf-minis.is-folded')?.getBoundingClientRect();
  const top = Math.max(0, (minis?.height ? minis.bottom : bar?.bottom || 0) - c.top);
  if (wide) return { l: pane ? pane.offsetLeft + pane.offsetWidth : 0, t: top, r: c.width, b: c.height };
  return { l: 0, t: top, r: c.width, b: pane ? pane.offsetTop : c.height };
}

/** The best-placed pins that fit without touching. */
function choose(map, items, picked, open) {
  const out = [];
  const taken = [];
  const put = (m, size) => {
    const p = map.project([m.lon, m.lat]);
    const h = size / 2;
    if (p.x < open.l + h || p.x > open.r - h || p.y < open.t + h || p.y > open.b - h) return;
    if (taken.some((q) => Math.abs(q.x - p.x) < q.h + h + 6 && Math.abs(q.y - p.y) < q.h + h + 6)) return;
    taken.push({ x: p.x, y: p.y, h });
    out.push(m);
  };
  const on = picked && items.find((m) => m.id === picked);
  if (on) put(on, 78);
  // The guide's button stands on the map too: no other pin under it.
  const c = map.getContainer().getBoundingClientRect();
  const g = document.querySelector('.xc-gd')?.getBoundingClientRect();
  if (g?.width) taken.push({ x: g.left + g.width / 2 - c.left, y: g.top + g.height / 2 - c.top, h: g.width / 2 });
  for (const m of items) {
    if (out.length >= PINS) break;
    if (m !== on && m.img) put(m, PIN);
  }
  return out;
}

/** One photo pin: a real button in a map marker, so the keyboard walks them. */
function Pin({ map, vm, on, order, onTap }) {
  const [el] = React.useState(() => document.createElement('div'));
  const marker = React.useRef(null);
  React.useLayoutEffect(() => {
    marker.current = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([vm.lon, vm.lat]).addTo(map);
    return () => marker.current.remove();
  }, [map, el, vm.lon, vm.lat]);
  React.useLayoutEffect(() => { el.style.zIndex = on ? 2 : 1; }, [el, on]);
  return createPortal(
    <Pressable className={`xf-pin${on ? ' is-on' : ''}`} haptic="tick" style={{ '--i': order }} data-pin={vm.id} aria-label={vm.name} aria-pressed={on}
      onClick={(e) => { e.stopPropagation(); onTap(vm.id); }}>
      <span>
        <i>{vm.img ? <LadderImg url={vm.img} image={vm.photo} maxWidth={160} sizes="78px" width={78} height={78} eager /> : <Ic n={vm.kind} size={24} w={1.9} />}</i>
        <ScoreArch rating={vm.rating} size="sm" />
      </span>
    </Pressable>, el);
}

export function FrontMap({ kind, rows, vm, active, fitKey = '', pickedId = null, onPick, onOpen, onClose, onBox }) {
  const { t, lang } = useI18n();
  const wide = useIsDesktop();
  const { lifted } = useFront();
  const box = React.useRef(null);
  const list = React.useRef(null);
  const [map, setMap] = React.useState(null);
  const [failed, setFailed] = React.useState(false);
  const [tries, setTries] = React.useState(0);
  const [seen, setSeen] = React.useState({ pins: [], rows: null, more: 0 });

  const byId = React.useMemo(() => new Map((rows || []).map((r) => [String(r.id), r])), [rows]);
  const items = React.useMemo(() => (rows || []).map((r) => vm(r)).filter((m) => num(m.lat) && num(m.lon)), [rows, vm]);
  const now = React.useRef({});
  now.current = { items, pickedId, onPick, onOpen, byId, wide, onBox, active };

  const tap = React.useCallback((id) => {
    const s = now.current;
    if (s.pickedId === id) { const r = s.byId.get(id); if (r) s.onOpen(s.items.find((m) => m.id === id), r); } else s.onPick(id);
  }, []);

  // One map, made once and kept, so the way back finds it where it was.
  React.useEffect(() => {
    if (!box.current) return undefined;
    registerPmtiles(maplibregl);
    const el = box.current;
    const m = new maplibregl.Map({
      container: el, style: cartaMapStyle({ lang }), bounds: EUROPE, fitBoundsOptions: { padding: 16 }, maxBounds: EUROPE_MAX, minZoom: 2.5,
      // A phone at 3x draws 2.25 times the pixels of 2x for nothing the eye sees.
      pixelRatio: Math.min(2, window.devicePixelRatio || 1), fadeDuration: 0, attributionControl: { compact: false },
      dragRotate: false, pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    houseBasemap(m);
    // Seams for the verify scripts: which basemap drew, and the camera.
    el.dataset.basemap = 'carta';
    el._cartaMap = m;
    basemapFallback(m, { onFallback: () => { el.dataset.basemap = 'carto'; } });
    let styled = false;
    m.on('styledata', () => { styled = true; });
    const fail = () => { if (!styled) setFailed(true); };
    m.on('error', fail);
    const timer = setTimeout(fail, STYLE_WAIT_MS);
    m.on('style.load', () => { addLayers(m, now.current.items); setFailed(false); setMap(m); });
    m.on('click', (e) => {
      const near = [[e.point.x - TAP, e.point.y - TAP], [e.point.x + TAP, e.point.y + TAP]];
      const hits = m.queryRenderedFeatures(near, { layers: ['xf-dot', 'xf-line'].filter((l) => m.getLayer(l)) });
      const far = (f) => {
        if (f.geometry.type !== 'Point') return TAP;
        const p = m.project(f.geometry.coordinates);
        return Math.hypot(p.x - e.point.x, p.y - e.point.y);
      };
      const best = hits.map((f) => [far(f), f.properties.id]).sort((a, b) => a[0] - b[0])[0];
      if (best) tap(String(best[1])); else now.current.onPick(null);
    });
    m.on('mousemove', 'xf-dot', () => { m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', 'xf-dot', () => { m.getCanvas().style.cursor = ''; });
    return () => { clearTimeout(timer); m.remove(); setMap(null); };
  }, [tap, tries, lang]);

  // The rows stand on the map, and what is in view stands in the sheet.
  const read = React.useCallback(() => {
    if (!map) return;
    const s = now.current;
    const open = openPart(map, s.wide);
    const a = map.unproject([open.l, open.b]);
    const b = map.unproject([open.r, open.t]);
    const inside = s.items.filter((m) => m.lon >= a.lng && m.lon <= b.lng && m.lat >= a.lat && m.lat <= b.lat);
    const top = inside.slice(0, ROWS);
    const on = s.pickedId && !top.some((m) => m.id === s.pickedId) && s.items.find((m) => m.id === s.pickedId);
    setSeen({ pins: choose(map, s.items, s.pickedId, open), rows: on ? [on, ...top] : top });
    s.onBox?.([a.lng, a.lat, b.lng, b.lat], map.getZoom());
  }, [map]);
  React.useEffect(() => {
    if (!map) return;
    map.getSource('xf-dots')?.setData(items.length ? pointsOf(items) : EMPTY);
    map.getSource('xf-lines')?.setData(items.length ? linesOf(items) : EMPTY);
    read();
  }, [map, items, read]);
  React.useEffect(() => {
    if (!map || !active) return undefined;
    map.resize();
    let h = 0;
    const later = () => { clearTimeout(h); h = setTimeout(read, REST_MS); };
    map.on('moveend', later);
    map.on('resize', later);
    later();
    return () => { clearTimeout(h); map.off('moveend', later); map.off('resize', later); };
  }, [map, active, read]);

  // The camera frames the rows when the kind or the country changes: all of
  // them, or the list's first ones when they lie across the whole continent,
  // which a phone could only show as a crowd of dots.
  const fitted = React.useRef(null);
  // A kind opens on the map with its best pin picked, once; a pick taken off
  // stays off.
  const picked = React.useRef(pickedId ? kind : '');
  React.useEffect(() => {
    if (!map || !active || !items.length || fitted.current === fitKey) return;
    const first = fitted.current == null;
    fitted.current = fitKey;
    const around = (list) => list.reduce((b, m) => b.extend([m.lon, m.lat]), new maplibregl.LngLatBounds());
    let b = around(items);
    if (b.getEast() - b.getWest() > WIDE_DEG) b = around(items.slice(0, FIRST));
    const o = openPart(map, wide);
    const size = map.getContainer().getBoundingClientRect();
    const pad = { left: o.l + 40, top: o.t + 40, right: size.width - o.r + 40, bottom: Math.max(0, size.height - o.b) + 40 };
    try { map.fitBounds(b, { padding: pad, maxZoom: 11, duration: first || calm() ? 0 : 420 }); } catch { /* a very small screen: the camera stays */ }
    if (picked.current !== kind) {
      picked.current = kind;
      const best = choose(map, items, null, o)[0];
      if (best) now.current.onPick(best.id);
    }
  }, [map, active, items, fitKey, wide, kind]);

  // A pick: its line lights up, its pin stands, its row comes into view.
  React.useEffect(() => {
    if (!map) return;
    if (map.getLayer('xf-hot')) map.setFilter('xf-hot', ['==', ['get', 'id'], pickedId || '']);
    read();
  }, [map, pickedId, read]);
  React.useEffect(() => {
    if (!pickedId || !active) return;
    const el = list.current;
    const row = el?.querySelector(`[data-id="${CSS.escape(pickedId)}"]`);
    if (row) el.scrollTo({ top: row.offsetTop - 4, behavior: scrollBehavior() });
  }, [pickedId, active, seen.rows]);

  // The sheet follows a drag on its grip: up lifts it, down lets it back.
  const from = React.useRef(null);
  const grip = {
    onPointerDown: (e) => { from.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); },
    onPointerUp: (e) => {
      const dy = from.current == null ? 0 : e.clientY - from.current;
      from.current = null;
      if (Math.abs(dy) < 8) return;
      e.currentTarget.dataset.dragged = '1';
      setFront({ lifted: dy < 0 });
    },
    onPointerCancel: () => { from.current = null; },
    onClick: (e) => {
      if (e.currentTarget.dataset.dragged) { delete e.currentTarget.dataset.dragged; return; }
      setFront({ lifted: !lifted });
    },
  };
  const retry = () => { setFailed(false); fitted.current = null; setTries((n) => n + 1); };

  return (
    <section className={`xf-map${active ? '' : ' is-off'}`} aria-label={t('explore.viewMap')} data-kind={kind} inert={active ? undefined : ''}>
      <div className="xf-canvas" ref={box} />
      {map && seen.pins.map((m, i) => <Pin key={`${m.kind}:${m.id}`} map={map} vm={m} order={i} on={m.id === pickedId} onTap={tap} />)}
      {failed && <div className="xf-mapfail"><ErrorBlock message={t('explore.mapFailed')} onRetry={retry} retryLabel={t('layer.retry')} /></div>}
      <div className={`xf-pane${lifted ? ' is-up' : ''}`}>
        <Pressable className="xf-grip" haptic="tick" aria-expanded={lifted} aria-label={t(lifted ? 'xf.sheetDown' : 'xf.sheetUp')} {...grip} />
        <div className="xf-panehead">
          <h2>{t('explore.map.scopeView')}</h2>
          <Pressable className="xf-tolist" onClick={onClose}><Ic n="list" size={18} w={2.3} />{t('explore.viewList')}</Pressable>
        </div>
        <div className="xf-panerows" ref={list}>
          {seen.rows && !seen.rows.length && <p role="status">{t(`xf.none.${kind}`)}</p>}
          {(seen.rows || []).map((m) => <FrontRow key={m.id} vm={m} on={m.id === pickedId} onOpen={() => onOpen(m, byId.get(m.id))} />)}
        </div>
      </div>
    </section>
  );
}

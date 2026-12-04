import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useAuth } from '../AuthContext.jsx';
import { Button, Switch } from '../../components/ui/index.js';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { ArrowDownIcon, ArrowUpIcon } from '../../components/Icons.jsx';
import { formatMoney } from '../../lib/money.js';
import { activeLocale } from '../../lib/localeState.js';
import { hapticDrag } from '../../lib/haptics.js';
import { unwatch, setWatchAlert, deltaSinceStart, latest } from '../../lib/watchStore.js';
import { alertsOn, listAlerts, saveAlert, deleteAlert, placeSpec, ALERTS_MOCK } from '../../lib/priceAlerts.js';
import { followTitle, followUnit, FollowMark } from './FollowCarousel.jsx';

/* A followed price, opened (K1, reel tabs v2, checkpoint E, commit 7; the
   owner on 2026-12-03 replaced the comp's two-figure drawing with "a clean
   graph with x axis time"). The change is the headline; under it a time
   graph from the day the price was followed to today: a dot on each stored
   day at its real date (uneven gaps show uneven), straight lines between
   them and nothing in between, the first price in ink and the current one in
   terracotta by their dots, a faint dashed line at the start price. A tap or
   a drag shows a point's date and price. Then the 10% mail, Open the place,
   Stop following. */

const DAY = 86400000;
const dayLabel = (ms) => {
  try { return new Date(ms).toLocaleDateString(activeLocale(), { day: 'numeric', month: 'short' }); } catch { return ''; }
};
const toMs = (iso) => { const n = Date.parse(iso || ''); return Number.isFinite(n) ? n : 0; };
const startOfDay = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** The stored points on a w x h plot: x by date from the day followed to
 *  today, y by price on a scale padded around the prices. Pure, for the graph. */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper of the graph
export function graphGeometry(pts, w, h, { now = Date.now(), pad = { l: 10, r: 10, t: 40, b: 30 } } = {}) {
  if (!pts?.length) return null;
  const t0 = startOfDay(toMs(pts[0].at));
  const t1 = Math.max(startOfDay(now) + DAY - 1, toMs(pts[pts.length - 1].at), t0 + DAY);
  const vals = pts.map((p) => p.eur);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const room = hi === lo ? Math.max(hi * 0.1, 1) : (hi - lo) * 0.18;
  lo = Math.max(0, lo - room);
  hi += room;
  const X = (ms) => pad.l + ((ms - t0) / (t1 - t0)) * (w - pad.l - pad.r);
  const Y = (v) => pad.t + ((hi - v) / (hi - lo)) * (h - pad.t - pad.b);
  return {
    t0, t1, lo, hi, X, Y, pad,
    dots: pts.map((p) => ({ x: X(toMs(p.at)), y: Y(p.eur), eur: p.eur, at: toMs(p.at) })),
  };
}

function FollowGraph({ pts, unit, t }) {
  const box = useRef(null);
  const [w, setW] = useState(350);
  const [on, setOn] = useState(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 190;
  const g = graphGeometry(pts, w, H);
  if (!g) return null;
  const { dots, X, Y, t0, t1, lo, pad } = g;
  const first = dots[0];
  const last = dots[dots.length - 1];
  const one = dots.length === 1;
  const pick = (clientX) => {
    const r = box.current.getBoundingClientRect();
    const x = clientX - r.left;
    let best = 0;
    dots.forEach((d, i) => { if (Math.abs(d.x - x) < Math.abs(dots[best].x - x)) best = i; });
    if (best !== on) { setOn(best); hapticDrag('step'); }
  };
  const onKey = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const cur = on ?? dots.length - 1;
    setOn(Math.max(0, Math.min(dots.length - 1, cur + (e.key === 'ArrowRight' ? 1 : -1))));
  };
  const midT = t0 + (t1 - t0) / 2;
  const sum = one
    ? t('mte.graphOne', { price: formatMoney(first.eur), date: dayLabel(first.at) })
    : t('mte.graphSum', { from: formatMoney(first.eur), date: dayLabel(first.at), to: formatMoney(last.eur), n: dots.length });
  const chip = on != null ? dots[on] : null;
  // The figures by their dots: the first over its dot, the current one beside its dot (left of it unless it stands at the start).
  const endAnchor = last.x > 120 ? 'end' : 'start';
  // Beside the dot only when the last stretch climbs or falls; on a flat one (or alone) the figure stands over the dot.
  const beside = !one && Math.abs(dots[dots.length - 2].y - last.y) >= 8;
  return (
    <div className="mte-graph" ref={box} data-mte="graph" tabIndex={0} role="group" aria-label={sum}
      onPointerDown={(e) => { box.current.setPointerCapture?.(e.pointerId); hapticDrag('start'); pick(e.clientX); }}
      onPointerMove={(e) => { if (e.buttons || e.pointerType !== 'mouse') pick(e.clientX); }}
      onPointerUp={() => hapticDrag('end')}
      onKeyDown={onKey}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden="true">
        <line className="mte-graph-base" x1={pad.l} x2={w - pad.r} y1={Y(first.eur)} y2={Y(first.eur)} />
        <line className="mte-graph-axis" x1={pad.l} x2={w - pad.r} y1={H - pad.b + 6} y2={H - pad.b + 6} />
        {!one && <path className="mte-fline-l" pathLength="1" d={dots.map((d, i) => `${i ? 'L' : 'M'}${d.x.toFixed(1)} ${d.y.toFixed(1)}`).join(' ')} />}
        {chip && <line className="mte-graph-guide" x1={chip.x} x2={chip.x} y1={pad.t - 6} y2={H - pad.b + 6} />}
        <circle className="mte-fline-halo" cx={last.x} cy={last.y} r="12" />
        {dots.map((d, i) => (
          <circle key={i} className={`mte-fline-p${i === dots.length - 1 ? ' is-end' : ''}${i === on ? ' is-on' : ''}`} cx={d.x} cy={d.y} r={i === dots.length - 1 ? 6 : 4} data-at={d.at} data-eur={d.eur} />
        ))}
        {!one && <text className="mte-graph-v" x={first.x} y={first.y - 12} textAnchor="start">{formatMoney(first.eur)}</text>}
        {/* Beside its dot at its height: the line comes in from the left above or below it, never through the figure. */}
        <text className="mte-graph-v is-now" x={last.x + (beside ? (endAnchor === 'end' ? -16 : 16) : 0)} y={beside ? last.y + 9 : last.y - 16}
          textAnchor={beside ? endAnchor : endAnchor === 'end' ? 'end' : 'middle'}>{formatMoney(last.eur)}</text>
        <text className="mte-graph-x" x={pad.l} y={H - 4} textAnchor="start">{one ? t('mte.sinceDate', { date: dayLabel(first.at) }) : dayLabel(t0)}</text>
        {w >= 300 && !one && <text className="mte-graph-x" x={X(midT)} y={H - 4} textAnchor="middle">{dayLabel(midT)}</text>}
        <text className="mte-graph-x" x={w - pad.r} y={H - 4} textAnchor="end">{t('mte.today')}</text>
      </svg>
      {lo > 0 && <span className="mte-graph-note">{t('mte.scaleFrom', { price: formatMoney(Math.round(lo)) })}</span>}
      <span className="mte-graph-chip" aria-live="polite" data-mte="graph-chip" hidden={!chip}
        style={chip ? { left: `${Math.min(Math.max(chip.x, 60), w - 60)}px` } : undefined}>
        {chip ? `${dayLabel(chip.at)}, ${formatMoney(chip.eur)}${unit ? ` ${unit}` : ''}` : ''}
      </span>
    </div>
  );
}

/**
 *   item        the followed item (lib/watchStore)
 *   img         the place's photo for the mark, or null
 *   placeName   the place's name for "Open {place}" (a flight's label names the route)
 *   dest        the place, for the alert's spec
 *   example     example mode: nothing is written
 *   onOpenPlace opens the place
 *   onSignIn    signed out, the mail switch opens sign in and stays off
 *   onStopped   after Stop following: the dark line's words
 */
export function FollowSheet({ item, img = null, placeName = '', dest = null, example = false, onOpenPlace, onSignIn = null, onStopped = null, onClose }) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const pts = item.pts || [];
  const last = latest(item);
  const delta = deltaSinceStart(item) || 0;
  const one = pts.length < 2;
  const unit = followUnit(t, item);
  const [alert, setAlert] = useState(!!item.alert);
  const userId = user?.id || (ALERTS_MOCK ? 'mock' : null);
  const ref = item.placeKey || '';
  const title = followTitle(t, item);
  // The mail is the account's price alert on the place; the switch is the
  // traveller's own act, the consent the alert asks for. Signed out there is
  // no one to mail: the switch opens sign in and stays off (N7).
  const toggle = async (on) => {
    // The sign-in sheet takes the screen: this one closes first.
    if (on && !user && !example && onSignIn) { onClose(); onSignIn(); return; }
    setAlert(on);
    if (example) return;
    setWatchAlert(item.id, on);
    if (!alertsOn() || !userId || !ref.startsWith('dest:')) return;
    if (on) {
      const month = new Date().getMonth() + 2;
      const spec = placeSpec({ dest, month: month > 12 ? month - 12 : month, nights: 3, adults: 2, bed: 'home' });
      if (spec) saveAlert({ kind: 'place', ref, label: item.label, spec, share: 0.1, lang });
    } else {
      const res = await listAlerts(userId);
      (res.alerts || []).filter((a) => a.kind === 'place' && a.ref === ref && !a.fired_at).forEach((a) => deleteAlert(a.id));
    }
  };
  const stop = () => {
    onClose();
    if (example) return;
    // Owner's answer 9 (2026-12-04): Undo on the dark line like every other
    // remove. The store is written only when the line ends (commit), so Undo
    // gives the followed price back with its stored points intact.
    const text = t('mte.stoppedFollowing', { name: title });
    if (onStopped) onStopped({ text, commit: () => unwatch(item.id) });
    else unwatch(item.id);
  };
  const Arrow = delta < 0 ? ArrowDownIcon : ArrowUpIcon;
  const place = placeName || item.label;
  return (
    <SheetShell title={<><FollowMark item={item} img={img} size={44} />{title}</>} onClose={onClose} labelId="mte-follow-title" width={460} className="mte-menu-sheet mte-follow-sheet">
      <div className="mte-follow-body" data-mte="follow-sheet" data-pts={pts.length}>
        {/* The headline: the change since following, or with one point the price itself. */}
        <p className="mte-fhead">
          {one ? (
            <><b>{formatMoney(last?.eur)}</b>{unit && <small>{unit}</small>}</>
          ) : (
            <>
              <b data-mte="change">
                <span aria-hidden="true">{delta ? <><Arrow size={28} />{formatMoney(Math.abs(delta))}</> : t('mte.steady')}</span>
                {delta !== 0 && <span className="sr-only">{t(delta < 0 ? 'watch.lower' : 'watch.higher', { price: formatMoney(Math.abs(delta)) })}</span>}
              </b>
              {unit && <small>{unit}</small>}
            </>
          )}
        </p>
        <FollowGraph pts={pts} unit={unit} t={t} />
        <Switch className="mte-follow-mail" label={t('watch.mail10')} checked={alert} onChange={toggle} />
        {item.placeKey && (
          <Button variant="primary" go block haptic="tick" onClick={() => { onClose(); onOpenPlace?.(item); }}>
            {t('mte.openPlace', { place })}
          </Button>
        )}
        <Button variant="quiet" block className="mte-follow-stop" haptic="confirm" onClick={stop}>{t('watch.stop')}</Button>
      </div>
    </SheetShell>
  );
}

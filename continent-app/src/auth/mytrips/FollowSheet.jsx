import React, { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useAuth } from '../AuthContext.jsx';
import { Button, Switch } from '../../components/ui/index.js';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { ArrowDownIcon, ArrowUpIcon } from '../../components/Icons.jsx';
import { formatMoney } from '../../lib/money.js';
import { activeLocale } from '../../lib/localeState.js';
import { hapticDrag } from '../../lib/haptics.js';
import { unwatch, setWatchAlert, deltaSinceStart, latest, samePts } from '../../lib/watchStore.js';
import { alertsOn, listAlerts, saveAlert, deleteAlert, placeSpec, ALERTS_MOCK } from '../../lib/priceAlerts.js';
import { followTitle, followUnit, FollowMark } from './FollowCarousel.jsx';
import { graphGeometry, lowMark, followInsight } from './followGraph.js';

/* A followed price, opened (K1, reel tabs v2, checkpoint E, commit 7; the
   owner on 2026-12-03 replaced the comp's two-figure drawing with "a clean
   graph with x axis time"; on checkpoint F, note 7, he asked for clear axes
   and an insight, and for "Scale from" to go). The change is the headline,
   with one line under it that the points themselves say (never lower, never
   higher, or how far above the lowest). Under it a time chart from the day
   the price was followed to today: three round price ticks with faint lines
   (the ticks say where the axis starts, it need not be zero), a dot on each
   stored day at its real date (uneven gaps show uneven), straight lines
   between them and nothing in between, a soft fill under the line, the first
   price by its dot, the price now right of its dot, and the lowest point
   named when it is neither. A tap or a drag shows a point's date and price.
   Then the 10% mail, Open the place, Stop following. */

const dayLabel = (ms) => {
  try { return new Date(ms).toLocaleDateString(activeLocale(), { day: 'numeric', month: 'short' }); } catch { return ''; }
};

function FollowGraph({ pts, unit, t }) {
  const box = useRef(null);
  const [w, setW] = useState(350);
  const [on, setOn] = useState(null);
  const fill = useId();
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 200;
  // The room left of the plot holds the widest price tick, the room right of
  // it the price now, so neither is ever cut or laid over the line.
  const vals = pts.map((p) => p.eur);
  const widest = formatMoney(Math.max(...vals, 0) * 1.5).length;
  const nowText = pts.length ? formatMoney(pts[pts.length - 1].eur) : '';
  const pad = { l: 12 + widest * 7, r: 20 + nowText.length * 12, t: 30, b: 30 };
  const g = graphGeometry(pts, w, H, { pad });
  if (!g) return null;
  const { dots, X, Y, t0, t1, ticks } = g;
  const first = dots[0];
  const last = dots[dots.length - 1];
  const one = dots.length === 1;
  const lowAt = lowMark(pts);
  const low = lowAt >= 0 ? dots[lowAt] : null;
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
  const lowText = low ? t('mte.graphLow', { price: formatMoney(low.eur), date: dayLabel(low.at) }) : '';
  const sum = one
    ? t('mte.graphOne', { price: formatMoney(first.eur), date: dayLabel(first.at) })
    : `${t('mte.graphSum', { from: formatMoney(first.eur), date: dayLabel(first.at), to: formatMoney(last.eur), n: dots.length })}${low ? `, ${lowText}` : ''}`;
  const chip = on != null ? dots[on] : null;
  const right = w - pad.r;
  const floor = Y(ticks[0]);
  const line = dots.map((d, i) => `${i ? 'L' : 'M'}${d.x.toFixed(1)} ${d.y.toFixed(1)}`).join(' ');
  // The first figure stands on the side of its dot the line leaves free:
  // over it when the price then falls or holds, under it when it climbs.
  const firstUnder = !one && dots[1].y < first.y;
  // ...and never on a price tick's own row, where it would read as a tick.
  let firstY = firstUnder ? first.y + 22 : first.y - 12;
  for (const v of ticks) if (Math.abs(firstY - 4 - Y(v)) < 10) firstY = firstUnder ? Y(v) + 18 : Y(v) - 7;
  return (
    <div className="mte-graph" ref={box} data-mte="graph" tabIndex={0} role="group" aria-label={sum}
      onPointerDown={(e) => { box.current.setPointerCapture?.(e.pointerId); hapticDrag('start'); pick(e.clientX); }}
      onPointerMove={(e) => { if (e.buttons || e.pointerType !== 'mouse') pick(e.clientX); }}
      onPointerUp={() => hapticDrag('end')}
      onKeyDown={onKey}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden="true">
        <defs>
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop className="mte-graph-a0" offset="0" />
            <stop className="mte-graph-a1" offset="1" />
          </linearGradient>
        </defs>
        {ticks.map((v, i) => (
          <g key={v} className="mte-graph-ytick" data-eur={v}>
            <line className={i ? 'mte-graph-grid' : 'mte-graph-axis'} x1={pad.l} x2={right} y1={Y(v)} y2={Y(v)} />
            <text className="mte-graph-y" x={pad.l - 8} y={Y(v) + 4} textAnchor="end">{formatMoney(v)}</text>
          </g>
        ))}
        {!one && <path className="mte-graph-area" fill={`url(#${fill})`} d={`${line} L${last.x.toFixed(1)} ${floor} L${first.x.toFixed(1)} ${floor} Z`} />}
        {!one && <path className="mte-fline-l" pathLength="1" d={line} />}
        {chip && <line className="mte-graph-guide" x1={chip.x} x2={chip.x} y1={pad.t - 6} y2={floor} />}
        <circle className="mte-fline-halo" cx={last.x} cy={last.y} r="11" />
        {dots.map((d, i) => (
          <circle key={i} className={`mte-fline-p${i === dots.length - 1 ? ' is-end' : ''}${i === lowAt ? ' is-low' : ''}${i === on ? ' is-on' : ''}`} cx={d.x} cy={d.y} r={i === dots.length - 1 ? 5.5 : 4} data-at={d.at} data-eur={d.eur} />
        ))}
        {!one && <text className="mte-graph-v" x={first.x - 4} y={firstY} textAnchor="start">{formatMoney(first.eur)}</text>}
        {low && <text className="mte-graph-low" data-mte="graph-low" x={Math.min(Math.max(low.x, pad.l + 56), right - 40)} y={low.y + 22} textAnchor="middle">{lowText}</text>}
        {/* Right of its dot, in the room kept for it: the line never runs through the price now. */}
        <text className="mte-graph-v is-now" x={last.x + 14} y={last.y + 7} textAnchor="start">{nowText}</text>
        <text className="mte-graph-x" x={pad.l} y={H - 6} textAnchor="start">{one ? t('mte.sinceDate', { date: dayLabel(first.at) }) : dayLabel(t0)}</text>
        {w >= 300 && !one && <text className="mte-graph-x" x={X(midT)} y={H - 6} textAnchor="middle">{dayLabel(midT)}</text>}
        <text className="mte-graph-x" x={right} y={H - 6} textAnchor="end">{t('mte.today')}</text>
      </svg>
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
  const pts = samePts(item);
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
  // One line the stored points say themselves; nothing when they say nothing.
  const seen = followInsight(pts);
  const insight = !seen ? '' : seen.kind === 'lowNow' ? t('mte.lowSince') : seen.kind === 'highNow' ? t('mte.highSince') : t('mte.aboveLow', { price: formatMoney(seen.eur) });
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
        {insight && <p className="mte-fnote" data-mte="insight">{insight}</p>}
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

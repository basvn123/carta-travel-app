import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { activeLocale } from '../../lib/localeState.js';
import { TrainIcon, BusIcon, CarIcon, PlaneIcon, FerryIcon } from '../../components/Icons.jsx';

const MODE_ICON = { train: TrainIcon, bus: BusIcon, car: CarIcon, fly: PlaneIcon, plane: PlaneIcon, ferry: FerryIcon };
const MAX_DOTS = 14;

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
};

/**
 * The trip's route on the hero card (K1 round 2, owner approved 2026-11-28;
 * replaces the journey line's pills there). Row 1: per stop its number (the
 * same as the map's pin), the name and its nights. Row 2: one bar per stop,
 * as long as its nights, a small dot per night, the stops in two terracotta
 * steps, the leg's mode between them as a paper disc. Row 3: the first day,
 * each change day and the last day. Drawn for the eye; `label` says it all
 * in words (role img), as the journey line did.
 *
 *   stops   [{ city, nights }]
 *   start   the first day (ISO), or null
 *   modes   the engine's mode per leg (index i: stop i to i + 1)
 */
export function TripRoute({ stops = [], start = null, modes = [], label = '', className = '' }) {
  const { t } = useI18n();
  if (!stops.length) return null;
  const total = stops.reduce((n, s) => n + Math.max(1, s.nights || 1), 0);
  const fmt = (d) => {
    try { return d.toLocaleDateString(activeLocale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); } catch { return ''; }
  };
  let at = 0;
  const marks = start ? [{ at: 0, d: fmt(addDays(start, 0)) }] : [];
  stops.forEach((s, i) => {
    at += Math.max(1, s.nights || 1);
    // Change days only while they fit (three stops); the first and last always.
    if (start && (i === stops.length - 1 || stops.length <= 3)) marks.push({ at, d: fmt(addDays(start, at)) });
  });
  return (
    <div className={`mt-route ${className}`.trim()} role="img" aria-label={label}>
      <div className="mt-route-names" aria-hidden="true">
        {stops.map((s, i) => (
          <div key={`${s.city}-${i}`}>
            <i>{i + 1}</i>
            <span><b>{s.city}</b><small>{t(s.nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: s.nights })}</small></span>
          </div>
        ))}
      </div>
      <div className="mt-route-bar" aria-hidden="true">
        {stops.map((s, i) => {
          const n = Math.max(1, s.nights || 1);
          const Icon = i < stops.length - 1 ? MODE_ICON[modes[i]] : null;
          return (
            <React.Fragment key={i}>
              <span className={`mt-route-seg${i % 2 ? ' is-b' : ''}`} style={{ flexGrow: n }}>
                {Array.from({ length: Math.min(n, MAX_DOTS) }, (_, k) => <span key={k} />)}
              </span>
              {i < stops.length - 1 && (Icon ? <span className="mt-route-leg"><Icon size={15} /></span> : <span className="mt-route-gap" />)}
            </React.Fragment>
          );
        })}
      </div>
      {marks.length > 0 && (
        <div className="mt-route-dates" aria-hidden="true">
          {marks.map((m, i) => (
            <span key={i} className={i === 0 ? 'is-first' : i === marks.length - 1 ? 'is-last' : ''} style={{ left: `${(m.at / total) * 100}%` }}>{m.d}</span>
          ))}
        </div>
      )}
    </div>
  );
}

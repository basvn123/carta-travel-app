import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';

const RING_R = 14;
const RING_C = 2 * Math.PI * RING_R;

/**
 * Your figures (K1 round 2, owner approved 2026-11-28): one glass strip on
 * Trips, three of the traveller's own figures from Your Europe's data, each
 * with its own small picture, and the whole strip one door to Your Europe.
 * Countries: a ring filling to been of the catalogue's total. Nights: tiny
 * bars per year, the latest full year in terracotta. Trips: the last three
 * trips' covers. The caller leaves it out while the record is empty (never
 * a row of zeros).
 *
 *   countries, total   been and the catalogue's countries
 *   years              [{ year, nights }] (lib/atlasFacts.nightsPerYear)
 *   trips              the count of past trips
 *   covers             up to three photo URLs, the newest first
 */
export function FiguresStrip({ countries = 0, total = 0, years = [], trips = 0, covers = [], onOpen, className = '' }) {
  const { t } = useI18n();
  const nights = years.reduce((n, y) => n + (y.nights || 0), 0);
  const thisYear = new Date().getUTCFullYear();
  const full = [...years].reverse().find((y) => y.year < thisYear) || years[years.length - 1] || null;
  const max = Math.max(1, ...years.map((y) => y.nights || 0));
  const share = total > 0 ? Math.min(1, countries / total) : 0;
  return (
    <Pressable className={`mt-figs ${className}`.trim()} onClick={onOpen}>
      <span className="mt-figs-c">
        <span className="mt-figs-v" aria-hidden="true">
          <svg className="mt-figs-ring" viewBox="0 0 34 34" focusable="false">
            <circle className="is-track" cx="17" cy="17" r={RING_R} />
            <circle className="is-fill" cx="17" cy="17" r={RING_R} strokeDasharray={`${share * RING_C} ${RING_C}`} transform="rotate(-90 17 17)" />
          </svg>
        </span>
        <b>{countries}{total > 0 && <small>/{total}</small>}</b>
        <span className="mt-figs-l">{t(countries === 1 ? 'mt.ycLand1' : 'mt.ycLandN')}</span>
      </span>
      <span className="mt-figs-c">
        <span className="mt-figs-v mt-figs-bars" aria-hidden="true">
          {years.slice(-6).map((y) => (
            <i key={y.year} className={full && y.year === full.year ? 'is-on' : ''} style={{ height: `${Math.max(12, (y.nights / max) * 100)}%` }} />
          ))}
        </span>
        <b>{nights}</b>
        <span className="mt-figs-l">{t(nights === 1 ? 'mt.ycNight1' : 'mt.ycNights')}</span>
      </span>
      <span className="mt-figs-c">
        <span className="mt-figs-v mt-figs-stack" aria-hidden="true">
          {covers.slice(0, 3).map((u, i) => (
            <span key={i} style={{ '--tilt': `${[-6, 3, 8][i]}deg` }}><HeroImage url={u} className="mt-figs-img" maxWidth={120} ratio={[1, 1]} sizes="30px" /></span>
          ))}
        </span>
        <b>{trips}</b>
        <span className="mt-figs-l">{t(trips === 1 ? 'mt.ycTrip1' : 'mt.ycTripN')}</span>
      </span>
      <span className="mt-figs-go" aria-hidden="true"><ChevronRightIcon size={18} /></span>
      <span className="sr-only">{t('mt.tabEurope')}</span>
    </Pressable>
  );
}

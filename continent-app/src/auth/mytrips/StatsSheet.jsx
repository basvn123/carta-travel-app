import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { ArrowDownIcon, ArrowUpIcon, ChevronRightIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { formatMoney } from '../../lib/money.js';
import { activeLocale } from '../../lib/localeState.js';
import { Frame2 } from './atlas/Ink.jsx';
import { LineIcon } from './ListCard.jsx';
import { busiestYear, costView } from '../../lib/europeStats.js';

/**
 * Your Europe's statistics (K1, owner 2026-12-10, comp v2 direction B "the
 * passport", https://claude.ai/artifact/YJ9qBiCdBYsq6fQzu7kZuJ): Your Europe
 * keeps one entry, the busiest year as an ink stamp beside the two figures;
 * Statistics opens as a sheet, like Badges. There each year is a round stamp,
 * sized by its nights, and the costs ride on the trips' photos. Owner notes
 * on comp v1 bind: no white or cream tiles, no small bars that need a legend,
 * no figures split by lines, an icon for each figure.
 */

const nf = (n) => Number(n).toLocaleString(activeLocale(), { maximumFractionDigits: 0 });

const LineBed = ({ size }) => <LineIcon name="bed" size={size} />;
const LineFood = ({ size }) => <LineIcon name="food" size={size} />;
const PART_ICON = {
  stay: LineBed, food: LineFood, flights: HouseIcon.flight, transport: HouseIcon.train,
  activities: HouseIcon.ticket, other: HouseIcon.coin,
};

/**
 * One year as a round ink stamp: the year along the top of its ring, the
 * nights in its middle, the word under them. The ink is roughened by a small
 * displacement so it reads stamped, not drawn.
 */
export function Stamp({ year, nights, size = 96 }) {
  const { t } = useI18n();
  const id = useId().replace(/:/g, '');
  const word = t(nights === 1 ? 'mt.nightsWord1' : 'mt.nightsWord').toLocaleUpperCase(activeLocale());
  return (
    <svg className="mte-st-stamp" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <path id={`a${id}`} d="M19 52a31 31 0 0 1 62 0" />
        <filter id={`f${id}`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
      <g filter={`url(#f${id})`}>
        <circle className="mte-st-paper" cx="50" cy="50" r="46" />
        <circle className="mte-st-ring" cx="50" cy="50" r="46" />
        <circle className="mte-st-ring2" cx="50" cy="50" r="39.5" />
        <text className="mte-st-y" fontSize="11"><textPath href={`#a${id}`} startOffset="50%" textAnchor="middle">{year}</textPath></text>
        <text className="mte-st-n" x="50" y="66" textAnchor="middle" fontSize={nights >= 100 ? 26 : 31}>{nights}</text>
        <text className="mte-st-w" fontSize="8" x="50" y="79" textAnchor="middle">{word}</text>
        <circle cx="14.5" cy="50" r="1.8" />
        <circle cx="85.5" cy="50" r="1.8" />
      </g>
    </svg>
  );
}

// Each stamp's own tilt and lift, so the row reads pressed by hand.
const TILT = [-11, 7, -5, 9, -8, 4];
const LIFT = [8, -10, 6, -6, 10, -4];
const OVERLAP = 22;

/**
 * Every year as a stamp in one row, sized by its nights; the picked year (or,
 * with all years, the busiest) inked in terracotta, the others quiet. The row
 * shrinks to its column (never under 60 percent) and wraps past that, so a
 * long record never runs off the sheet. A tap picks that year; a second tap
 * clears it.
 */
function Stamps({ bars, year, onYear }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const max = Math.max(1, ...bars.map((b) => b.nights));
  const busy = busiestYear(bars);
  const sizes = bars.map((b) => 62 + (30 * b.nights) / max);
  const natural = sizes.reduce((s, d) => s + d, 0) - OVERLAP * (bars.length - 1);
  const k = w ? Math.max(0.6, Math.min(1, w / natural)) : 1;
  const wrap = w > 0 && natural * 0.6 > w;
  return (
    <div ref={ref} className={`mte-st-stamps${wrap ? ' is-wrap' : ''}`} role="group" aria-label={t('mte.statsNights')}>
      {bars.map((b, i) => {
        const d = Math.round(sizes[i] * k);
        const on = year === b.year || (year == null && b.year === busy);
        const off = year != null && year !== b.year;
        return (
          <Pressable
            key={b.year}
            className={`mte-st-stb${on ? ' is-on' : ''}${off ? ' is-off' : ''}`}
            style={{
              width: d, height: d, marginInlineStart: i && !wrap ? -Math.round(OVERLAP * k) : 0,
              '--tilt': `${TILT[i % TILT.length]}deg`, '--lift': `${Math.round(LIFT[i % LIFT.length] * k)}px`, '--i': i,
            }}
            haptic="tick"
            aria-pressed={year === b.year}
            onClick={() => onYear?.(year === b.year ? null : b.year)}
          >
            <Stamp year={b.year} nights={b.nights} size={d} />
            {/* The name is the stamp's own words, as a screen reader should hear them. */}
            <span className="sr-only">{t('mt.yearBarAria', { year: b.year, n: b.nights })}</span>
          </Pressable>
        );
      })}
    </div>
  );
}

const nightsLine = (t, bars, year) => (year != null
  ? t('mt.nightsInYear', { year })
  : t(bars.length === 1 ? 'mt.nightsYears1' : 'mt.nightsYearsN', { n: bars.length }));

/**
 * The entry on Your Europe (comp v2 B): the head and See all, then the
 * busiest year's stamp (the picked year's, with a year picked) beside the
 * nights and the average a day, each with its icon. One button opens the
 * sheet; it follows the year filter so it never says something the map does
 * not.
 */
export function StatsRow({ bars, year, spent, onOpen, btnRef }) {
  const { t } = useI18n();
  const lead = year != null && bars.some((b) => b.year === year) ? year : busiestYear(bars);
  const leadN = bars.find((b) => b.year === lead)?.nights ?? 0;
  const nights = bars.filter((b) => year == null || b.year === year).reduce((s, b) => s + b.nights, 0);
  const cv = costView({ trips: spent, year, per: 'day' });
  return (
    <Pressable ref={btnRef} className="mte-st-row" data-mte="stats" haptic="tick" aria-haspopup="dialog" onClick={onOpen}>
      <span className="mte-st-row-h">
        <b>{t('mte.stats')}</b>
        <span className="mte-st-row-go">{t('mte.statsSee')}<ChevronRightIcon size={16} /></span>
      </span>
      <span className="mte-st-row-b">
        {lead != null && <span className="mte-st-stb is-on is-row" aria-hidden="true"><Stamp year={lead} nights={leadN} size={96} /></span>}
        <span className="mte-st-row-f">
          <span className="mte-st-fl"><i aria-hidden="true"><HouseIcon.moon size={22} /></i><b>{nf(nights)}</b><small>{t(nights === 1 ? 'mt.nightsWord1' : 'mt.nightsWord')}</small></span>
          {cv.avg != null && (
            <span className="mte-st-fl"><i aria-hidden="true"><HouseIcon.coin size={22} /></i><b>{formatMoney(cv.avg)}</b><small>{t('mt.costAvgDay')}</small></span>
          )}
        </span>
      </span>
    </Pressable>
  );
}

/**
 * Statistics (comp v2 B). The year pills drive the same year filter as the
 * map's year line. Nights: the big figure and the stamps. Spending (only
 * when a trip's spending is known): Per day or Per trip, the average, the
 * year's trips as photos with their figure, dearest first; the picked one
 * ringed, under them its name, nights and month, how far from the average,
 * and its parts as chips with their difference from the average part. A year
 * without spending says so and offers to fill it in; the page keeps its shape.
 *   bars    [{ year, nights }]          nightsPerYear(trips)
 *   spent   [{ id, title, year, start, nights, spendPP, spendByCat, img, iso2 }]
 */
export function StatsSheet({ bars, year, onYear, spent, per, onPer, missing = 0, onFill, fmtMonth, onClose }) {
  const { t } = useI18n();
  const [pick, setPick] = useState('');
  const nights = bars.filter((b) => year == null || b.year === year).reduce((s, b) => s + b.nights, 0);
  const cv = costView({ trips: spent, year, per, pick });
  const years = [...bars].map((b) => b.year).sort((a, b) => b - a);
  const setYear = (y) => { setPick(''); onYear?.(y); };
  const sel = cv.sel?.x;
  return (
    <SheetShell title={t('mte.stats')} onClose={onClose} labelId="mte-stats-title" width={560} className="mte-menu-sheet mte-stats">
      <div className="mte-st-pills" role="group" aria-label={t('mt.nightsPerYear')}>
        {[null, ...years].map((y) => (
          <Pressable key={y ?? 'all'} className="mte-st-pill" haptic="tick" aria-pressed={year === y} onClick={() => setYear(y)}>
            {y ?? t('mt.allYears')}
          </Pressable>
        ))}
      </div>
      <section className="mte-st-sec" aria-labelledby="mte-st-nh">
        <h3 className="mte-st-lab" id="mte-st-nh"><i aria-hidden="true"><HouseIcon.moon size={18} /></i>{t('mte.statsNights')}</h3>
        <p className="mte-st-big"><b>{nf(nights)}</b><small>{nightsLine(t, bars, year)}</small></p>
        <Stamps bars={bars} year={year} onYear={setYear} />
      </section>
      {spent.length > 0 && (
        <section className="mte-st-sec" aria-labelledby="mte-st-ch">
          <div className="mte-st-labrow">
            <h3 className="mte-st-lab" id="mte-st-ch"><i aria-hidden="true"><HouseIcon.coin size={18} /></i>{t('mte.statsSpend')}</h3>
            <Frame2 className="mt-cost-seg" label={t('mt.costTitle')} options={[['day', t('mt.costPerDay')], ['trip', t('mt.costPerTrip')]]} value={per} onChange={onPer} />
          </div>
          {cv.avg != null ? (
            <p className="mte-st-big"><b>{formatMoney(cv.avg)}</b><small>{t(per === 'day' ? 'mt.costAvgDay' : 'mt.costAvgTrip')}</small></p>
          ) : (
            <p className="mte-st-big is-none"><b>{t('mt.costNoneYear', { year })}</b></p>
          )}
          {cv.rows.length > 0 && (
            <div className="mte-st-rail" role="group" aria-label={t('mt.costTitle')}>
              {cv.rows.map((r, i) => (
                <Pressable
                  key={r.x.id}
                  className={`mte-st-pc${r === cv.sel ? ' is-on' : ''}`}
                  style={{ '--i': i }}
                  haptic="tick"
                  aria-pressed={r === cv.sel}
                  aria-label={t('mt.costColAria', { title: r.x.title, price: formatMoney(r.v) })}
                  onClick={() => setPick(r.x.id)}
                >
                  <span className="mte-st-pc-ph" aria-hidden="true">
                    <HeroImage url={r.x.img} city={r.x.title} iso2={r.x.iso2} className="mte-st-pc-img" maxWidth={240} ratio={[2, 3]} sizes="116px" />
                    <span className="mte-st-pc-tx"><small>{r.x.title}</small><b>{formatMoney(r.v)}</b></span>
                  </span>
                </Pressable>
              ))}
            </div>
          )}
          {sel && (
            <div className="mte-st-det" aria-live="polite">
              <div className="mte-st-det-h">
                <span>
                  <b>{sel.title}</b>
                  <small>{[`${nf(sel.nights)} ${t(sel.nights === 1 ? 'mt.nightsWord1' : 'mt.nightsWord')}`, fmtMonth?.(sel.start) || sel.year].filter(Boolean).join(', ')}</small>
                </span>
                <span className={`mte-st-delta${cv.dv > 0 ? ' is-up' : ''}`}>
                  {cv.dv > 0 ? <ArrowUpIcon size={13} /> : cv.dv < 0 ? <ArrowDownIcon size={13} /> : null}
                  {cv.dv === 0 ? t('mt.costOnAvg') : t(cv.dv > 0 ? 'mt.costAbove' : 'mt.costBelow', { price: formatMoney(Math.abs(cv.dv)) })}
                </span>
              </div>
              <ul className="mte-st-chips">
                {cv.parts.map((p) => {
                  const Icon = PART_ICON[p.cat] || HouseIcon.coin;
                  return (
                    <li key={p.cat}>
                      <i aria-hidden="true"><Icon size={17} /></i>
                      <span className="sr-only">{t(`mt.cat_${p.cat}`)}</span>
                      <b>{formatMoney(p.e)}</b>
                      {p.d !== 0 && <small className={p.d < 0 ? 'is-lo' : ''}>{`${p.d > 0 ? '+' : '−'}${Math.abs(p.d)}`}</small>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {missing > 0 && (
            <Pressable className="mte-st-miss" haptic="tick" onClick={onFill}>
              <span>{t(missing === 1 ? 'mte.statsMissing1' : 'mte.statsMissingN', { n: missing })}</span>
              <b>{t('mte.statsFill')}<ChevronRightIcon size={15} /></b>
            </Pressable>
          )}
        </section>
      )}
    </SheetShell>
  );
}

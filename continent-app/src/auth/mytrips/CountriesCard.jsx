import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { activeLocale } from '../../lib/localeState.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { REGIONS } from '../../lib/myTrips.js';

const R = 34;
const C = 2 * Math.PI * R;

/**
 * Your Europe's countries (K1 round 2, owner approved 2026-11-28; replaces
 * the big "14 of 44"): the count huge with the catalogue's total small, a
 * ring of the share of Europe's land (equal-area, plateData.landShare), and
 * one row per region of the app's own REGIONS (the "All of {region}"
 * milestones) with a square per country, filled where been. Countries in
 * no region stay out of the rows; no grouping is invented. A row opens the
 * countries list, as "Countries as a list" does.
 */
export function CountriesCard({ been = new Set(), total = 0, share = 0, onList = null }) {
  const { t } = useI18n();
  const n = been.size;
  const pct = Math.round(share);
  let pctText = `${pct}%`;
  try { pctText = new Intl.NumberFormat(activeLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(pct / 100); } catch { /* the plain figure */ }
  const Row = onList ? Pressable : 'div';
  return (
    <section className="mt-cc" aria-labelledby="mt-cc-h">
      <div className="mt-cc-top">
        <div className="mt-cc-fig">
          <b aria-hidden="true">{n}{total > 0 && <small>/{total}</small>}</b>
          <span id="mt-cc-h">
            <span className="sr-only">{t('mt.nOf', { n, total })} </span>
            <span aria-hidden="true">{t('mt.countriesInEurope')}</span>
          </span>
        </div>
        <div className="mt-cc-land">
          <span className="mt-cc-ring" aria-hidden="true">
            <svg viewBox="0 0 78 78" focusable="false">
              <circle className="is-track" cx="39" cy="39" r={R} />
              <circle className="is-fill" cx="39" cy="39" r={R} strokeDasharray={`${(Math.min(100, share) / 100) * C} ${C}`} />
            </svg>
            <b>{pctText}</b>
          </span>
          <span><span className="sr-only">{pctText} </span>{t('mt.ofEuropeLand')}</span>
        </div>
      </div>
      <ul className="mt-cc-regions">
        {REGIONS.map((r) => {
          const on = r.cc.filter((c) => been.has(c)).length;
          return (
            <li key={r.key}>
              <Row className="mt-cc-reg" {...(onList ? { onClick: onList } : {})}>
                <span className="mt-cc-name">{t(`mt.region.${r.key}`)}</span>
                <span className="mt-cc-dots" aria-hidden="true">
                  {r.cc.map((c) => <i key={c} className={been.has(c) ? 'is-on' : ''} />)}
                </span>
                <em>{t('mt.nOf', { n: on, total: r.cc.length })}</em>
              </Row>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

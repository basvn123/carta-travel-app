import React, { forwardRef, useMemo, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { haptic } from '../../lib/haptics.js';
import { EuropeMap } from './atlas/AtlasPlate.jsx';
import { plateColours } from './atlas/plateData.js';
import { fillStep, stampTilt } from './atlas/pastBeside.js';

// The comp's frame of europe_map.json (`comp/e/e1.js` VB0): all of the
// catalogue with sea to the east, where the ring stands.
// K1 (the Fable judge of My trips, fix 6): the frame is a step wider than the
// comp's (1130 by 995), so the ring stands east of Finland on clear ground
// and no country cuts it.
// The owner's note 8 on checkpoint F ("the map feels cut off"): the frame
// starts above Norway's north cape, so Europe shows to its natural extent.
const VB = [-20, 10, 1250, 1100];
// The ring of the catalogue's countries, one part each, in the frame's own
// units (the comp's ring43): drawn after the land around Europe and before
// the countries, so the land in front of it cuts it.
const RING = { cx: 1004, cy: 311, r: 196 };
// The land around Europe (Russia, Africa, Turkey) fades out before the
// plate's edges and round the ring: no straight cut at the east and the
// bottom, and the ring stands on clear ground (note 8). The clearing is the
// ring's outer edge (r plus half its 26 stroke) plus two blurs of room.
const SOFT = { inset: 56, blur: 28, clear: { cx: RING.cx, cy: RING.cy, r: RING.r + 13 + 56 } };
const FILL_KEY = 'mt-eu-filled';
const EMPTY = new Set();
const NO_LAYER = {};

const arc = (i, n) => {
  const { cx, cy, r } = RING;
  const seg = (2 * Math.PI) / n;
  const a0 = -Math.PI / 2 + i * seg;
  const a1 = a0 + seg * 0.74;
  const P = (a) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  return `M${P(a0)} A${r} ${r} 0 0 1 ${P(a1)}`;
};

function Ring43({ n, total, words }) {
  return (
    <g className="mte-ring" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <path key={i} className={i < n ? 'is-on' : ''} d={arc(i, total)} style={{ '--i': i }} />
      ))}
      {/* Sizes in the map's own units (the comp's), so the figure grows with the map. */}
      <text className="mte-ring-n" x={RING.cx} y={RING.cy + 62} textAnchor="middle" fontSize={230} letterSpacing={-10}>{n}</text>
      <text className="mte-ring-o" x={RING.cx} y={RING.cy + 122} textAnchor="middle" fontSize={40}>{words}</text>
    </g>
  );
}

// A stamp is centred on its place but kept whole inside the stage (Lagos sits on the west edge).
const at = (x, y) => ({
  left: `clamp(calc(var(--mt-stamp-w) / 2 + 4px), ${(((x - VB[0]) / VB[2]) * 100).toFixed(2)}%, calc(100% - var(--mt-stamp-w) / 2 - 4px))`,
  top: `${(((y - VB[1]) / VB[3]) * 100).toFixed(2)}%`,
});

/**
 * Your Europe's map (K1 commit 9, `mytrips-europe.png`, decision 6a): the
 * real map of Europe, each country in the tone of the year of its first
 * visit (decision 3), a ring of the catalogue's countries with the figure
 * in it standing in the sea and cut by the land, up to three of the newest
 * past trips and the next trip as photo stamps, the years as one line, and
 * "Countries as a list" under it.
 *
 * A tap on a country does what the old map stage's tap did: with an
 * empty record it marks the country by hand; with a record it opens the
 * country's sheet (which marks and unmarks). The list is the keyboard's and
 * the small countries' way to the same sheets and marks.
 *
 *   layer     europeLayer() output: lastYear, ramp, hand, visits, years
 *   been, next, total
 *   year, onYear      the year filter (the ring and figure follow it)
 *   picked            the country whose sheet is open
 *   onCountry(iso)    a tap with a record; onToggle(iso) a tap on an empty record
 *   stamps            [{ key, img, name, x, y }] in the frame's units
 */
export const EuropeStage = forwardRef(function EuropeStage({
  geo, layer, been = EMPTY, next = EMPTY, total = 0, year = null, onYear, picked = '', onCountry, onToggle, onList,
  stamps = [], nextLine = '',
}, listRef) {
  const { t } = useI18n();
  const L = layer || NO_LAYER;
  const empty = been.size === 0;
  // The fill by year plays once a session, the first time the tab shows.
  const [fill] = useState(() => {
    if (empty) return false;
    try { const play = !sessionStorage.getItem(FILL_KEY); sessionStorage.setItem(FILL_KEY, '1'); return play; } catch { return false; }
  });
  const ramp = L.ramp || {};
  const fillYears = useMemo(() => [...new Set(Object.values(L.lastYear || {}))].sort((a, b) => a - b), [L]);
  const classOf = (cc) => {
    if (L.hand?.has(cc)) return 'is-hand';
    const y = L.lastYear?.[cc];
    if (y == null) return '';
    if (year != null && y !== year) return 'is-off';
    return `is-r${ramp[y] ?? 0}${fill ? ` is-f${Math.min(9, fillYears.indexOf(y))}` : ''}`;
  };
  // The ring and its figure follow the year: the countries you were last in
  // that year (owner's answer 6, as the map's colour).
  const n = year == null ? been.size : Object.values(L.lastYear || {}).filter((y) => y === year).length;
  const onPick = (cc) => {
    if (!cc) return;
    haptic('tick');
    if (empty) onToggle?.(cc);
    else onCountry?.(cc);
  };
  const years = L.years || [];
  return (
    <section className="mte-eu" data-mte="europe-stage" aria-label={t('mt.mapEurope', { n: been.size, total })}>
      <div className={`mte-eu-stage atlas-plate${fill ? ' is-fill' : ''}`} style={{ ...plateColours(), ...(fill ? { '--fill-step': `${fillStep(fillYears.length)}ms` } : {}) }}>
        <EuropeMap
          geo={geo}
          been={been}
          next={next}
          saved={EMPTY}
          showSaved={false}
          label={t('mt.mapEurope', { n, total })}
          picked={picked}
          onPick={onPick}
          viewBox={VB.join(' ')}
          classOf={classOf}
          hatchW={9}
          dotR={11}
          className="is-tappable"
          soft={SOFT}
          mid={total > 0 ? <Ring43 n={n} total={total} words={t('mte.ofCountries', { n: total })} /> : null}
        />
        {geo && stamps.length > 0 && (
          <div className="mte-eu-stamps" aria-hidden="true">
            {stamps.map((s) => (
              <span key={s.key} className={`mte-eu-stamp${s.next ? ' is-next' : ''}`} style={{ ...at(s.x, s.y), '--r': `${stampTilt(s.key)}deg` }}>
                <HeroImage url={s.img} city={s.name} className="mte-eu-stamp-img" maxWidth={160} ratio={[1, 1]} sizes="54px" />
                <span className="mte-eu-stamp-n">{s.name}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      {empty && <p className="mte-eu-hint">{nextLine || t('mt.tapCountries')}</p>}
      {years.length > 0 && (
        <div className="mte-yline" role="group" aria-label={t('mt.yearFilter')}>
          <span className="mte-yline-trk" aria-hidden="true" />
          <Pressable className="mte-yline-y is-all" haptic="tick" aria-pressed={year == null} onClick={() => onYear?.(null)}>
            <i aria-hidden="true" />{t('mt.allYears')}
          </Pressable>
          {years.map((y) => (
            <Pressable key={y} className="mte-yline-y" haptic="tick" aria-pressed={year === y} onClick={() => onYear?.(year === y ? null : y)}>
              <i className={`is-r${ramp[y] ?? 0}`} aria-hidden="true" />{y}
            </Pressable>
          ))}
        </div>
      )}
      <Pressable ref={listRef} className="mte-eu-list" data-mte="countries-list" haptic="tick" onClick={onList}>{t('mt.countriesList')}</Pressable>
    </section>
  );
});

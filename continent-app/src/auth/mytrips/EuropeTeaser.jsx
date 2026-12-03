import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';

/**
 * Your Europe as a door on Trips (K1, reel tabs v2, checkpoint E round 4,
 * `mytrips-trips-scrolled.png`): the real map (the plate's own geometry),
 * the countries been to in the year tones, the count on it and one arrow.
 * It replaces the three figure boxes; the whole picture opens Your Europe.
 *
 *   geo      useEuropeMap(): { w, h, context, countries: [{ cc, d, dot, x, y }] }
 *   been     Set of ISO codes on the record
 *   ramp     { year: step } and firstYear { cc: year } from atlas/layers.europeLayer
 */
export function EuropeTeaser({ geo, been, ramp = {}, firstYear = {}, hand = null, countries = 0, total = 0, onOpen }) {
  const { t } = useI18n();
  const steps = Math.max(1, ...Object.values(ramp));
  const tone = (cc) => {
    if (!been?.has(cc)) return undefined;
    const r = ramp[firstYear[cc]];
    // A country marked by hand has no year: the lightest tone.
    return { '--mte-tone': r == null ? 0 : (r + 1) / (steps + 1) };
  };
  return (
    <Pressable className="mte-teaser" haptic="tick" onClick={onOpen} data-mte="teaser"
      aria-label={t('mte.europeOpen', { n: countries, total })}>
      {geo && (
        <svg className="mte-teaser-map" viewBox={`0 0 ${geo.w} ${geo.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
          <path className="mte-tz-context" d={geo.context} />
          {geo.countries.map((c) => {
            const on = been?.has(c.cc);
            const cls = `mte-tz${on ? ' is-been' : ''}${on && hand?.has(c.cc) ? ' is-hand' : ''}`;
            return c.dot
              ? <circle key={c.cc} className={cls} style={tone(c.cc)} cx={c.x} cy={c.y} r="7" />
              : <path key={c.cc} className={cls} style={tone(c.cc)} d={c.d} />;
          })}
        </svg>
      )}
      <span className="mte-teaser-fig">
        <b>{countries}</b>
        <span>{t('mte.ofCountries', { n: total })}</span>
      </span>
      <span className="mte-go2" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
    </Pressable>
  );
}

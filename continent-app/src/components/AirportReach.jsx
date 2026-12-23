import React, { useMemo } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Chip, ChipGroup, ChoiceRows, Segmented } from './ui/index.js';
import { airportsNear, originsWithin, REACH_HOURS, DEFAULT_REACH } from '../lib/airportReach.js';

/** "1 h 05" or "45 min", for a drive. */
function driveText(t, minutes) {
  if (!Number.isFinite(minutes)) return '';
  if (minutes < 60) return t('pf.reach.mins', { m: minutes });
  return t('flight.duration', { h: Math.floor(minutes / 60), m: String(minutes % 60).padStart(2, '0') });
}

/**
 * The airports within reach of home (T860, plan flow v3): how far the
 * traveller would go, as one Segmented (1, 2 or 3 hours, or Pick), and the
 * airports inside the longest reach as tick rows, nearest drive first, each
 * with its drive. A reach ticks every airport the flight sweep covers inside
 * it; a tap on a row switches to Pick with that row toggled. An airport the
 * sweep has no prices for cannot be ticked and says so. The setup question
 * and the settings line's From both draw this, on the same app-wide choice
 * (choices.origins, choices.airport_hours).
 *
 *   meta      the catalogue's meta (meta.origins)
 *   point     the From town { lat, lon }
 *   covered   the sweep index's origins (IATA -> priced days), or null
 *   hours     1 | 2 | 3 | 'pick' | null (null reads as the default reach)
 *   codes     the ticked IATA codes
 *   onChange(codes, hours)
 *   split     the Plan question's look (K1, checkpoint D1): "By travel time"
 *             or "Pick airports" first; by time the reach is a chip and the
 *             airports it holds are one card, the tick rows show under Pick.
 *             Same choices, same onChange.
 *   note      a plain line closing the card (split only)
 */
export function AirportReach({ meta, point, covered = null, hours = null, codes = [], onChange, labelId = 'pf-reach-h', split = false, note = '' }) {
  const { t } = useI18n();
  const lat = point?.lat ?? null;
  const lon = point?.lon ?? point?.lng ?? null;
  const list = useMemo(
    () => (lat != null && lon != null ? airportsNear(meta, { lat, lon }, { covered }) : []),
    [meta, lat, lon, covered],
  );
  const mode = hours === 'pick' ? 'pick' : (REACH_HOURS.includes(hours) ? hours : DEFAULT_REACH);
  const ticked = hours ? codes : originsWithin(list, mode);
  const pickMode = (v) => {
    if (v === 'pick') onChange(ticked, 'pick');
    else onChange(originsWithin(list, Number(v)), Number(v));
  };
  const toggle = (iata) => {
    const next = new Set(ticked);
    if (next.has(iata)) next.delete(iata); else next.add(iata);
    onChange(list.filter((a) => next.has(a.iata)).map((a) => a.iata), 'pick');
  };
  if (!list.length) return <p className="pf-help">{t('pf.reach.noTown')}</p>;
  const rows = (
    <ChoiceRows
      multi
      label={t('pf.reach.list')}
      className="pf-reach-rows"
      value={ticked}
      onPick={toggle}
      options={list.map((a) => ({
        value: a.iata,
        icon: split ? 'wayFly' : 'PlaneIcon',
        label: `${a.city} (${a.iata})`,
        sub: a.covered
          ? t('pf.reach.drive', { time: driveText(t, a.minutes) })
          : t('pf.reach.driveNoPrices', { time: driveText(t, a.minutes) }),
        disabled: !a.covered,
      }))}
    />
  );
  if (split) {
    const byTime = mode !== 'pick';
    const inReach = list.filter((a) => ticked.includes(a.iata));
    const reachText = t(mode === 1 ? 'pf.reach.h1' : 'pf.reach.hN', { n: mode });
    return (
      <div className="pf-reach is-split">
        <Segmented
          block
          label={t('pf.reach.label')}
          className="pf-fill-seg"
          value={byTime ? 'time' : 'pick'}
          // Back to "by travel time" lands on the default reach; "Pick" keeps what is ticked.
          onChange={(v) => pickMode(v === 'pick' ? 'pick' : DEFAULT_REACH)}
          options={[{ value: 'time', label: t('pf.reach.byTime') }, { value: 'pick', label: t('pf.reach.pickAirports') }]}
        />
        {byTime ? (
          <>
            <p className="pf-label" aria-hidden="true">{t('pf.reach.upTo')}</p>
            <ChipGroup label={t('pf.reach.upTo')} className="pf-reach-hours">
              {REACH_HOURS.map((h) => (
                <Chip key={h} kind="choice" selected={mode === h} onClick={() => pickMode(h)}>
                  {t(h === 1 ? 'pf.reach.h1' : 'pf.reach.hN', { n: h })}
                </Chip>
              ))}
            </ChipGroup>
            <div className="pf-group pf-reach-card">
              <p className="pf-reach-sum" role="status">
                <b>{t(inReach.length === 1 ? 'pf.reach.within1' : 'pf.reach.within', { n: inReach.length, time: reachText })}</b>
                {inReach.length > 0 && <span>{inReach.map((a) => a.city).join(', ')}</span>}
              </p>
              {note && <p className="pf-reach-note">{note}</p>}
            </div>
          </>
        ) : (
          <>
            <h3 className="pf-ls-h" id={labelId}>{t('pf.reach.list')}</h3>
            {rows}
            {note && <p className="pf-all-note">{note}</p>}
          </>
        )}
      </div>
    );
  }
  return (
    <div className="pf-reach">
      <Segmented
        block
        label={t('pf.reach.label')}
        className="pf-fill-seg"
        value={String(mode)}
        onChange={pickMode}
        options={[
          ...REACH_HOURS.map((h) => ({ value: String(h), label: t(h === 1 ? 'pf.reach.h1' : 'pf.reach.hN', { n: h }) })),
          { value: 'pick', label: t('pf.reach.pick') },
        ]}
      />
      <h3 className="pf-ls-h" id={labelId}>{t('pf.reach.list')}</h3>
      {rows}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Tabs } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { formatMoney } from '../../lib/money.js';
import { bagTier } from '../../lib/flights/bagFees.js';
import { rule } from '../../lib/price/config.js';
import { chooseFlight, optionsFor } from '../../lib/recommend/adapters/flight.js';
import { OptionRow } from './LinePicker.jsx';
import { groupHead, stopsText, withSlot } from './finderText.js';
import { useBcp47 } from '../flow/flowHooks.js';
import { slotTotals } from '../../lib/recommend/slots.js';

const GROUPS = ['cheapest', 'quickest', 'times'];

/** "1 h 35" from minutes. */
const duration = (t, min) => (Number.isFinite(min) ? t('tf.pick.duration', { h: Math.floor(min / 60), m: String(min % 60).padStart(2, '0') }) : '');

/** A day as the reader's calendar writes it: "Sat 21 Nov". */
const dayText = (iso, lang) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '');

/**
 * The flight picker's body (T800). It opens on the swept pick at once, then
 * asks /api/flights for the trip's out and back days (optionsFor) and shows
 * them as three tabs, cheapest, quickest and best times, each with an "Out"
 * and a "Back" group. A row: the airline's own mark, the times, the
 * airline, direct or its stops with the change airport, the duration, that
 * flight's own price a person and the difference to the trip. A fare the
 * traveller typed is theirs. When the live day fails or is empty the swept
 * pick stays and one line says so.
 *
 * K1 (reel tabs v2, checkpoint D2+D3): the chosen flights lead as one
 * boarding pass (the airline's own mark, the codes, the times and length
 * where the leg has them, the price for the group, "Book" as the door to the
 * live price); an estimated flight shows its codes and price with
 * "estimate". No source, checked time or "prices may have changed" on any
 * screen (carta-design 1, owner 2026-12-01 and 2026-12-02). The other
 * flights follow under "Other flights".
 *
 *   onPending(slot | null)   the flight slot as the picked flights would make it
 */
export function FlightOptions({ trip, slot, onPending, ui, note = '' }) {
  const { t, lang } = useI18n();
  const bcp47 = useBcp47();
  const airlines = ui.useAirlines();
  const { airlineName } = ui;
  const { AirlineMark } = ui;
  const [opts, setOpts] = useState(undefined); // undefined loading, null failed, object loaded
  const [tab, setTab] = useState('cheapest');
  const [choice, setChoice] = useState({ out: null, back: null });
  const facts = slot.pick?.facts || {};
  const typed = slot.pick?.id === 'yours';
  const drive = slot.pick?.id === 'drive';
  const offline = typed || drive || !trip.gateway;

  useEffect(() => {
    if (offline) return undefined;
    let alive = true;
    optionsFor(trip, { lang }).then((o) => { if (alive) setOpts(o || null); }, () => { if (alive) setOpts(null); });
    return () => { alive = false; };
  }, [trip.id]); // eslint-disable-line react-hooks/exhaustive-deps -- once per trip; a swap does not refetch the day

  // The slot the picked flights make, out then back (chooseFlight is order free).
  useEffect(() => {
    if (!choice.out && !choice.back) { onPending(null); return; }
    let next = trip;
    for (const dir of ['out', 'back']) {
      const o = choice[dir];
      if (o) next = withSlot(next, chooseFlight(next, o), slotTotals);
    }
    onPending(next.slots.find((s) => s.id === 'flight'));
  }, [choice]); // eslint-disable-line react-hooks/exhaustive-deps -- recomputed when a flight is picked

  const empty = opts === null || (opts && !opts.out && !opts.back)
    || (opts && GROUPS.every((g) => !(opts.out?.groups[g]?.length || opts.back?.groups[g]?.length)));
  const bag = bagTier(trip.state?.baggage || trip.base?.state?.baggage || rule('request.default_bag'));
  const head = groupHead(trip);
  const airline = facts.out?.airline || facts.back?.airline || '';
  const ends = [['out', trip.origin, trip.gateway?.iata, trip.dates?.out], ['back', trip.gateway?.iata, trip.origin, trip.dates?.back]]
    .filter(([, from, to]) => from && to);
  const estimate = ends.every(([dir]) => !(facts[dir]?.dep && facts[dir]?.arr));
  const pass = ends.length > 0 && (
    <section className="tff-pass" aria-label={t('tf.pick.title.flight')}>
      <div className="tff-pass-head">
        {airline && <AirlineMark code={airline} />}
        <b>{airline ? airlineName(airlines, airline) || airline : t('tf.pick.title.flight')}</b>
        <span>{t(head === 1 ? 'tf.fl.returnOne' : 'tf.fl.return', { n: head })}</span>
      </div>
      {ends.map(([dir, from, to, date]) => {
        const leg = facts[dir] || {};
        const timed = leg.dep && leg.arr;
        return (
          <div className="tff-pass-leg" key={dir}>
            <span className="tff-pass-day">{dayText(date, bcp47)}</span>
            {leg.flightNo && <span className="tff-pass-no">{leg.flightNo}</span>}
            <span className="tff-pass-end"><b>{from}</b>{timed && <span>{leg.dep}</span>}</span>
            <span className="tff-pass-mid" aria-hidden="true">
              {Number.isFinite(leg.minutes) && <small>{duration(t, leg.minutes)}</small>}
              <i><HouseIcon.wayFly size={16} /></i>
              {leg.stops != null && <small>{stopsText(t, leg.stops)}</small>}
            </span>
            <span className="tff-pass-end is-to"><b>{to}</b>{timed && <span>{leg.arr}</span>}</span>
          </div>
        );
      })}
      <div className="tff-pass-foot">
        <p className="tff-pass-fig">
          {slot.eurGroup != null ? <b className="money">{formatMoney(slot.eurGroup, { locale: lang })}</b> : <b className="is-none">{t('price.notMeasured')}</b>}
          <small>{[t(`tf.pick.bag.${bag}`), estimate && slot.eurGroup != null ? t('tf.fl.estimate') : ''].filter(Boolean).join(', ')}</small>
        </p>
        {facts.link && (
          <Button variant="primary" className="tff-pass-book" href={facts.link} external haptic="tick" iconEnd={<HouseIcon.outLink size={18} />}>
            {t('tp.pass.book')}
          </Button>
        )}
      </div>
    </section>
  );

  const currentRow = (dir) => {
    const leg = facts[dir];
    if (!leg) return null;
    return (
      <OptionRow
        key={`cur-${dir}`}
        t={t}
        lang={lang}
        lead={<AirlineMark code={leg.airline} />}
        label={t('flight.times', { dep: leg.dep, arr: leg.arr })}
        sub={[airlineName(airlines, leg.airline), stopsText(t, leg.stops), duration(t, leg.minutes)].filter(Boolean).join(', ')}
        eur={leg.price ?? leg.perSeat}
        each
        chosen
        selected={!choice[dir]}
        onPick={() => setChoice((c) => ({ ...c, [dir]: null }))}
      />
    );
  };

  const group = (dir) => {
    const leg = facts[dir];
    const live = opts?.[dir]?.groups?.[tab] || [];
    const from = dir === 'out' ? trip.origin : trip.gateway?.iata;
    const to = dir === 'out' ? trip.gateway?.iata : trip.origin;
    const date = dir === 'out' ? trip.dates?.out : trip.dates?.back;
    const same = (o) => leg && o.facts.flightNo && o.facts.flightNo === leg.flightNo;
    return (
      <section className="tff-fgroup" key={dir} aria-label={t(`tf.pick.dir.${dir}`, { day: dayText(date, bcp47), from, to })}>
        <h4 className="tff-fgroup-head">{t(`tf.pick.dir.${dir}`, { day: dayText(date, bcp47), from, to })}</h4>
        <div className="tff-opts" role="radiogroup" aria-label={t(`tf.pick.dir.${dir}`, { day: dayText(date, bcp47), from, to })}>
          {currentRow(dir)}
          {live.filter((o) => !same(o)).map((o) => (
            <OptionRow
              key={o.id}
              t={t}
              lang={lang}
              lead={<AirlineMark code={o.facts.airline} />}
              label={t('flight.times', { dep: o.facts.dep, arr: o.facts.arr })}
              sub={[
                airlineName(airlines, o.facts.airline),
                o.facts.stops > 0 && o.facts.via ? t('tf.pick.via', { stops: stopsText(t, o.facts.stops), via: o.facts.via }) : stopsText(t, o.facts.stops),
                duration(t, o.facts.minutes),
              ].filter(Boolean).join(', ')}
              eur={o.facts.price ?? o.facts.perSeat}
              each
              delta={o.eurGroup != null && slot.eurGroup != null ? o.eurGroup - slot.eurGroup : null}
              selected={choice[dir]?.id === o.id}
              onPick={() => setChoice((c) => ({ ...c, [dir]: o.legGroup == null ? null : o }))}
            />
          ))}
        </div>
      </section>
    );
  };

  if (typed || drive) {
    return (
      <div className="tff-opts" role="radiogroup" aria-label={t(slot.labelKey)}>
        <OptionRow t={t} lang={lang} label={t(typed ? 'tf.opt.flight.yours' : 'tf.opt.flight.drive')} eur={slot.eur} chosen selected onPick={() => {}} />
      </div>
    );
  }

  return (
    <div className="tff-flights">
      {pass}
      {/* The live check of the trip's own day, said here, by the flight (K1 judge, trips 1). */}
      {note && <p className="tff-tp-flightday" role="status">{note}</p>}
      <h4 className="tff-fl-other">{t('tf.fl.other')}</h4>
      {!empty && opts && (
        <Tabs
          label={t('tf.pick.title.flight')}
          className="tff-ftabs"
          tabs={GROUPS.map((g) => ({ id: g, label: t(`tf.opt.flight.${g}`) }))}
          value={tab}
          onChange={setTab}
        />
      )}
      {opts === undefined && <p className="tff-flights-note" role="status">{t('flight.loading')}</p>}
      {empty && <p className="tff-flights-note" role="status">{t('tf.pick.noFlights')}</p>}
      {group('out')}
      {group('back')}
    </div>
  );
}

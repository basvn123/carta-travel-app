import React from 'react';
import { Money } from '../../components/ui/index.js';
import { PriceNotes } from '../../components/PriceNotes.jsx';
import { FlightRow, FlightLink } from '../../components/flights/Flights.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { FromPanel, fromPoint } from '../../components/FromPicker.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { cheapestReturn, roundTripNear, legCost } from '../../lib/flights/flights.js';
import { destAnchor } from '../../lib/origins.js';
import { fetchDestPois } from '../../lib/appData.js';
import { More } from './cards.jsx';

/**
 * The rest of a trip, closed under its card (T571): the flight there and
 * back from the home airport, the bed, the table and what to do. Every
 * figure is one the rest of the app shows: Google Flights' swept price with
 * the link out, the row's own bed and food at the traveller's style.
 * "Change" sets the one From every price in the app follows (T622).
 *
 *   dest    the town's row
 *   month   the month the question named (1..12), else the settings dates
 *   trip    { origin, originName, flights, depart, back, destinations }
 */
const THINGS = 3;

function monthKey(month, depart) {
  const now = new Date();
  const base = depart ? new Date(`${depart}T00:00:00`) : now;
  let y = base.getFullYear();
  if (month < base.getMonth() + 1) y += 1;
  return `${y}-${String(month).padStart(2, '0')}`;
}

function From({ t, name }) {
  const s = useSettings();
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  if (!name || !s?.setFrom) return null;
  return (
    <>
      <p>{t('askChat.youreIn', { place: name })}</p>
      <Pressable className="xc-b xc-link" haptic="tick" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((v) => !v)}>
        {t('askChat.changeFrom')}
      </Pressable>
      {open && <div id={id}><FromPanel data={s.data} current={fromPoint(s)} onPick={(p) => { s.setFrom(p); setOpen(false); }} /></div>}
    </>
  );
}

export function TripMore({ t, lang, dest, month = null, trip }) {
  const { id } = dest;
  const airport = destAnchor(trip.destinations?.[id]);
  const flight = React.useMemo(() => {
    if (!trip.flights || !airport || airport === trip.origin) return null;
    // The month asked about, else (no fare swept that far ahead) the
    // traveller's own dates; the rows always print the dates they found.
    const r = (month && cheapestReturn(trip.flights, airport, monthKey(month, trip.depart)))
      || roundTripNear(trip.flights, airport, trip.depart, trip.back);
    if (!r) return null;
    const leg = (l) => ({ ...l, from: l === r.back ? airport : trip.origin, to: l === r.back ? trip.origin : airport });
    return { out: leg(r.out), back: leg(r.back), perSeat: r.perSeat ?? r.out.price + r.back.price };
  }, [trip.flights, trip.origin, trip.depart, trip.back, airport, month]);

  // What to do: the place's own list, the one its page shows, else the first
  // rated places from its file.
  const own = (dest.activities || trip.destinations?.[id]?.activities)?.items;
  const [shard, setShard] = React.useState(null);
  React.useEffect(() => {
    if (own?.length) return undefined;
    let live = true;
    Promise.resolve(fetchDestPois(id)).then((list) => {
      if (live) setShard([...(list || [])].sort((a, b) => (b.rate || 0) - (a.rate || 0)));
    }).catch(() => { if (live) setShard([]); });
    return () => { live = false; };
  }, [id, own]);
  const things = own?.length ? own.slice(0, THINGS) : shard && shard.slice(0, THINGS);
  const cost = dest.cost || {};

  return (
    <More label={t('askv.tripMore')}>
      <h5>{t('price.item.flight')}</h5>
      {flight ? (
        <>
          <FlightRow leg={flight.out} cost={legCost(flight.out)} dir="out" linkOut={false} />
          <FlightRow leg={flight.back} cost={legCost(flight.back)} dir="back" linkOut={false} />
          <p><Money value={flight.perSeat} /> {t('askChat.trip.perPersonReturn')}</p>
          <FlightLink from={flight.out.from} to={flight.out.to} date={flight.out.date} back={flight.back.date} />
        </>
      ) : <p>{t('askChat.trip.flightNone', { origin: trip.originName || trip.origin || '' })}</p>}
      <From t={t} name={trip.originName} />
      <h5>{t('askChat.trip.stay')}</h5>
      <p>
        {cost.stayEur != null
          ? <>{t('askChat.trip.bedFrom')} <Money value={cost.stayEur} /> {t('askChat.trip.aNight')}</>
          : t('askChat.trip.stayNone')}
        {cost.foodEur != null && <>, {t('askChat.trip.food')} <Money value={cost.foodEur} /> {t('askChat.trip.aDay')}</>}
      </p>
      <PriceNotes row={cost} />
      <h5>{t('askChat.trip.do')}</h5>
      {things && <p lang={things.length ? undefined : lang}>{things.length ? things.map((x) => x.name).join(', ') : t('askChat.trip.doNone')}</p>}
    </More>
  );
}

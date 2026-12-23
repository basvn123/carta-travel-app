import React, { useEffect, useMemo, useState } from 'react';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Field, Money, Segmented } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { ExternalIcon } from '../../components/Icons.jsx';
import { AirlineMark } from '../../components/flights/Flights.jsx';
import { useAirlines, airlineName } from '../../lib/flights/useAirlines.js';
import { liveKey, useLiveFlights } from '../../lib/flights/useLiveFlights.js';
import { HOURS, NO_FLIGHT_PREFS, googleFlightsLink } from '../../lib/flights/flights.js';
import { formatMoney } from '../../lib/money.js';
import { fmtDate } from '../../lib/dates.js';
import { cheaperDay, dayFlights, shiftIso, sweptStrip } from './changeFlight.js';
import './PassFlight.css';

const HOURS_ALL = Array.from({ length: 25 }, (_, h) => h);
const hh = (h) => `${String(h).padStart(2, '0')}:00`;
const NO_QUERIES = [];
const flightKey = (f) => `${f.airline}-${f.dep}-${f.arr}`;
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Add or change a flight (T840; K1 Reizen round 2 L7, comp v6 Flight): one
 * sheet for both ways, on the sand. The route is the title, the party under
 * it; Heen | Terug; a strip of five days around the trip's day, each with the
 * flight sweep's own fare a seat (data/flights/{IATA}.json, the same file
 * the trip is priced from), the cheapest outlined with how much it saves;
 * the trip's preferences as chips (direct only, morning, evening, own
 * hours); the day's flights on one cream card, the sweep's at once and the
 * live search's as they arrive; one pill takes the chosen flight. A flight
 * on another day moves the trip to that day (the whole trip for the way
 * out, the last stay's nights for the way home), and the sheet says so.
 *
 * Honest numbers only: every figure is a fare a seat one way as the sweep
 * or the live search holds it; a day the sweep did not search shows no
 * figure; with nothing known the sheet offers Google Flights and the
 * traveller's own ticket. No source or check time is shown.
 *
 *   dir          'out' | 'back', the way it opens on
 *   cartaFlight  priced.cartaFlight ({ out, back, queries, home })
 *   answers      the live answers (Map keyed by liveKey)
 *   file         the home airport's swept file, or null
 *   towns        { IATA: town } for the title
 *   people       how many travel
 *   minBack      the earliest day the way home may move to (the last stay keeps a night)
 *   prefs, onPrefs(p), onPick(dir, flight|null), onOwnFare(dir), onMove(dir, days)
 */
export function ChangeFlight({
  dir: startDir = 'out', cartaFlight, answers, prefs, onPrefs, onPick, onOwnFare, onClose,
  file = null, towns = null, people = 1, minBack = '', onMove = null,
}) {
  const { t, lang } = useI18n();
  const airlines = useAirlines();
  const [dir, setDir] = useState(startDir);
  const [day, setDay] = useState({});
  const [sel, setSel] = useState(null);
  const [hoursOpen, setHoursOpen] = useState(false);
  const [searching, setSearching] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setSearching(false), 15000);
    return () => window.clearTimeout(id);
  }, []);
  const p = { ...NO_FLIGHT_PREFS, ...(prefs || {}) };
  const q = cartaFlight?.queries?.[dir === 'out' ? 0 : 1] || null;
  const today = localToday();
  const tomorrow = shiftIso(today, 1);
  const outDay = cartaFlight?.queries?.[0]?.date || '';
  const minDate = dir === 'out' ? tomorrow : [tomorrow, outDay ? shiftIso(outDay, 1) : '', minBack].filter(Boolean).sort().pop();
  const strip = useMemo(() => sweptStrip({ file, dir, query: q, minDate }), [file, dir, q, minDate]);
  const chosen = day[dir] || q?.date || '';
  const dayQ = useMemo(() => (q && chosen && chosen !== q.date ? [{ o: q.o, d: q.d, date: chosen }] : NO_QUERIES), [q, chosen]);
  const extra = useLiveFlights(dayQ);
  const key = q && chosen ? liveKey(q.o, q.d, chosen) : '';
  const answer = key ? (answers?.get?.(key) || extra.get(key) || null) : null;
  const swept = strip.find((d) => d.date === chosen)?.leg || null;
  const current = q && chosen === q.date ? cartaFlight?.[dir] || null : null;
  const rows = dayFlights({ answer, swept, current, prefs: p });
  const picked = rows.find((r) => flightKey(r.leg) === sel) || rows.find((r) => r.current) || rows[0] || null;
  const cheaper = cheaperDay(strip);
  const moved = Boolean(q && chosen !== q.date);
  const loading = !answer && rows.length === 0 && searching;
  const anyFare = strip.some((d) => Number.isFinite(d.price));
  const liveAny = Array.isArray(answer?.flights) && answer.flights.length > 0;
  // K1 round 3 (D3): the day strip and the chips only show when there is
  // something to choose between; five "?" days and filters over nothing read
  // as a broken choice (owner, ANR to GOA, a route the sweep does not hold).
  const showPick = anyFare || moved || rows.length > 0 || liveAny;

  const town = (code) => towns?.[code] || code || '';
  const title = q ? `${town(q.o)} ${t('tp.fl.to')} ${town(q.d)}` : t('tp.fl.title');
  const wd = (iso, long = false) => {
    try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { weekday: long ? 'long' : 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)); } catch { return ''; }
  };
  const fmtMin = (min) => (Number.isFinite(min) ? t('flight.duration', { h: Math.floor(min / 60), m: String(min % 60).padStart(2, '0') }) : '');
  const stops = (n) => ((Number(n) || 0) === 0 ? t('flight.direct') : n === 1 ? t('flight.stop1') : t('flight.stops', { n }));
  const money = (v) => formatMoney(v, { precision: 'whole', locale: lang });
  const band = (b) => p.after === HOURS[b][0] && p.before === HOURS[b][1];
  const setBand = (b) => onPrefs(band(b) ? { ...p, after: 0, before: 24 } : { ...p, after: HOURS[b][0], before: HOURS[b][1] });
  const ownHours = !(p.after <= 0 && p.before >= 24) && !band('morning') && !band('evening');
  const gfHref = q && chosen ? googleFlightsLink(q.o, q.d, chosen, { lang }) : '';

  const take = () => {
    if (!picked || !q) return;
    const f = picked.leg;
    if (moved) onMove?.(dir, Math.round((Date.parse(`${chosen}T00:00:00Z`) - Date.parse(`${q.date}T00:00:00Z`)) / 86400000));
    onPick(dir, {
      price: f.price, airline: f.airline, dep: f.dep, arr: f.arr, stops: f.stops ?? 0, min: f.min ?? null,
      flightNo: f.flightNo || null, via: f.via || null, from: q.o, to: q.d, date: chosen,
      checked: picked.source === 'swept' ? f.checked : (answer?.checked || f.checked || null), link: answer?.link || null,
      source: picked.source,
    });
    onClose();
  };

  const head = (
    <>
      <span className="tfs-title">{title}</span>
      <span className="tfs-party">{t(people === 1 ? 'tp.fl.partyOne' : 'tp.fl.party', { n: people })}</span>
    </>
  );

  return (
    <SheetShell title={head} onClose={onClose} width={560} className="tpf-sheet tfs" labelId="tpf-title">
      <div className="tfs-body">
        <Segmented block label={t('tp.fl.way')} value={dir} onChange={(v) => { setDir(v); setSel(null); }} className="tfs-seg"
          options={[{ value: 'out', label: t('flight.out') }, { value: 'back', label: t('flight.back') }]} />

        {showPick && strip.length > 0 && (
          <div className="tfs-days" role="radiogroup" aria-label={t('tp.fl.days')}>
            {strip.map((d) => {
              const on = d.date === chosen;
              const best = cheaper && cheaper.date === d.date;
              return (
                <Pressable key={d.date} role="radio" aria-checked={on} disabled={!d.ok && d.shift !== 0}
                  className={`tfs-day${on ? ' is-on' : ''}${best ? ' is-best' : ''}${d.state === 'fare' ? '' : ' is-empty'}`} haptic="tick"
                  aria-description={best ? t('tp.fl.cheaper', { day: wd(d.date, true), price: money(cheaper.saving) }) : undefined}
                  onClick={() => { setDay((x) => ({ ...x, [dir]: d.date })); setSel(null); }}>
                  {/* K1 round 3 (comp v8, owner W7): the cheapest day wears a small tag, no loose line. */}
                  {best && <span className="tfs-best" aria-hidden="true">{t('tp.fl.cheapest')}</span>}
                  <span className="tfs-day-wd">{`${wd(d.date)} ${Number(d.date.slice(8))}`}</span>
                  {d.state === 'fare' ? <b>{money(d.price)}</b>
                    : d.state === 'none' ? <b className="is-none">{t('tp.fl.dayNone')}</b>
                      : <b className="is-none"><span aria-hidden="true">?</span><span className="sr-only">{t('rp5.noPrice')}</span></b>}
                </Pressable>
              );
            })}
          </div>
        )}
        {moved && <p className="tfs-moved">{t(dir === 'out' ? 'tp.fl.moveOut' : 'tp.fl.moveBack', { date: fmtDate(chosen, true) })}</p>}

        {showPick && (
        <div className="tfs-chips" role="group" aria-label={t('tp.fl.prefs')}>
          <Pressable className="tfs-chip" aria-pressed={p.direct} haptic="tick" onClick={() => onPrefs({ ...p, direct: !p.direct, maxStops: undefined })}>{t('tp.fl.directChip')}</Pressable>
          <Pressable className="tfs-chip" aria-pressed={band('morning')} haptic="tick" onClick={() => setBand('morning')}>{t('tp.fl.morning')}</Pressable>
          <Pressable className="tfs-chip" aria-pressed={band('evening')} haptic="tick" onClick={() => setBand('evening')}>{t('tp.fl.evening')}</Pressable>
          <Pressable className="tfs-chip" aria-pressed={ownHours} aria-expanded={hoursOpen} haptic="tick" onClick={() => setHoursOpen((o) => !o)}>
            {ownHours ? `${hh(p.after)} ${t('tp.fl.to')} ${hh(p.before)}` : t('tp.fl.hours')}
          </Pressable>
        </div>
        )}
        {showPick && hoursOpen && (
          <div className="tfs-hours">
            <Field as="select" label={t('tp.fl.after')} value={p.after} onChange={(e) => onPrefs({ ...p, after: Math.min(Number(e.target.value), p.before - 1) })}>
              {HOURS_ALL.slice(0, 24).map((h) => <option key={h} value={h}>{hh(h)}</option>)}
            </Field>
            <Field as="select" label={t('tp.fl.before')} value={p.before} onChange={(e) => onPrefs({ ...p, before: Math.max(Number(e.target.value), p.after + 1) })}>
              {HOURS_ALL.slice(1).map((h) => <option key={h} value={h}>{hh(h)}</option>)}
            </Field>
          </div>
        )}

        {loading ? (
          // D3: while the live fares load, quiet rows in the card, not a loose line.
          <div className="tfs-list tfs-wait" role="status" aria-busy="true" data-testid="tfs-wait">
            <span className="sr-only">{t('flight.loading')}</span>
            {[0, 1, 2].map((i) => (
              <span key={i} className="tfs-wait-row" aria-hidden="true">
                <span className="tfs-radio" />
                <span className="tfs-wait-lines"><i /><i /></span>
                <i className="tfs-wait-fig" />
              </span>
            ))}
          </div>
        ) : rows.length > 0 ? (
          // K1 round 3 (comp v8 "Vlucht kiezen", owner W7, the Skyscanner way):
          // each flight its own cream card, no lines between; the airline's
          // logo on the left, the times large joined by a short line with the
          // airports and the duration under them, the price on the right; the
          // chosen one ringed terracotta.
          <div className="tfs-list" role="radiogroup" aria-label={title}>
            {rows.map((r) => {
              const f = r.leg;
              const on = picked === r;
              const name = airlineName(airlines, f.airline) || f.airline;
              const dur = fmtMin(f.min);
              const how = (Number(f.stops) || 0) === 0 ? [dur, t('tp.fl.directLc')].filter(Boolean).join(' ') : [dur, stops(f.stops)].filter(Boolean).join(', ');
              return (
                <Pressable key={flightKey(f)} role="radio" aria-checked={on} className={`tfs-row${on ? ' is-on' : ''}`} haptic="tick" onClick={() => setSel(flightKey(f))}
                  aria-label={`${name}, ${t('flight.times', { dep: f.dep, arr: f.arr })}, ${how}, ${money(f.price)}`}>
                  <AirlineMark code={f.airline} />
                  <span className="tfs-main" aria-hidden="true">
                    <b className="tfs-t">{f.dep}</b>
                    <i className="tfs-line" />
                    <b className="tfs-t">{f.arr}</b>
                    <small>{q?.o || ''}</small>
                    <small className="tfs-how">{how}</small>
                    <small>{q?.d || ''}</small>
                  </span>
                  <b className="tfs-fig" aria-hidden="true"><Money value={f.price} /></b>
                </Pressable>
              );
            })}
          </div>
        ) : showPick ? (
          <p className="tfs-note">{liveAny ? t('tp.fl.noneFit') : t('flight.none')}</p>
        ) : (
          <div className="tfs-empty" data-testid="tfs-empty">
            <NoFlightArt />
            <b>{t('tp.fl.emptyTitle')}</b>
          </div>
        )}

        <div className="tfs-foot">
          {picked ? (
            <Button variant="primary" block className="tfs-go" data-foot="main" haptic="confirm" onClick={take}>
              {t('tp.fl.pickFor', { price: money(picked.leg.price) })}
            </Button>
          ) : gfHref ? (
            <Button href={gfHref} external variant="primary" block className="tfs-go" iconAfter={<ExternalIcon size={14} />}>
              {t('plan.findOn', { provider: 'Google Flights' })}
            </Button>
          ) : null}
          <Button variant="quiet" block className="tfs-own" haptic="tick" onClick={() => onOwnFare(dir)}>{t('tp.fl.own')}</Button>
        </div>
      </div>
    </SheetShell>
  );
}

/* No fare known on any day (K1 round 3, D3): a drawn ticket with a plane on
   a dashed route, in the house's empty-state drawing (the Kosten receipt's
   tones, classes only, so the tokens colour it). */
function NoFlightArt() {
  return (
    <svg className="tfs-empty-art" width="168" height="120" viewBox="0 0 168 120" aria-hidden="true" focusable="false">
      <ellipse className="is-shade" cx="84" cy="110" rx="62" ry="7" />
      <g transform="rotate(-5 84 60)">
        <path className="is-paper" d="M30 26h108a6 6 0 0 1 6 6v14a10 10 0 0 0 0 20v14a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6V66a10 10 0 0 0 0-20V32a6 6 0 0 1 6-6Z" />
        <path className="is-cut" d="M108 30v52" />
        <rect className="is-head" x="38" y="40" width="40" height="6" rx="3" />
        <rect className="is-line" x="38" y="54" width="54" height="5" rx="2.5" />
        <rect className="is-line" x="38" y="65" width="44" height="5" rx="2.5" />
        <rect className="is-line" x="116" y="44" width="18" height="5" rx="2.5" />
        <rect className="is-line" x="116" y="56" width="14" height="5" rx="2.5" />
      </g>
      <path className="is-route" d="M14 34C34 8 70 4 98 12" />
      <path className="is-plane" d="m120 14-14 4-6-6-4 1 4 7-8 2-4-3-3 1 3 5 1 0 24-6c2-1 3-3 2-4-1-1-2-1-3-1Z" />
    </svg>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { localTownName } from '../../lib/townNames.js';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Money } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import {
  SunIcon, PartSunIcon, CloudIcon, FogIcon, RainIcon, DrizzleIcon, SnowIcon, StormIcon, TicketIcon,
} from '../../components/Icons.jsx';
import { useForecast } from '../../lib/weather.js';
import { tripStops } from '../../lib/myTrips.js';
import { dayPlaceNames } from '../../planner/trip/dayNames.js';
import { ideasOnDay } from '../../planner/trip/ownIdeas.js';
import { useTripDayStore } from '../../planner/trip/useTripDayStore.js';
import { useTripCosts } from '../../planner/trip/costs/useTripCosts.js';
import { CalGlyph, CalNextGlyph, CamGlyph, GroupGlyph, NoteGlyph } from './spend/icons.jsx';
import { ReceiptGlyph } from './cardGlyphs.jsx';
import { AddRow } from './spend/AddRow.jsx';
import { TripNowCard } from './TripNowCard.jsx';
import { MoneyBlock } from './MoneyBlock.jsx';

const SKY = {
  sun: SunIcon, partsun: PartSunIcon, cloud: CloudIcon, fog: FogIcon,
  rain: RainIcon, drizzle: DrizzleIcon, snow: SnowIcon, storm: StormIcon,
};
const DONE_KEY = 'carta.mytrips.done.v1';
const readDone = () => { try { return JSON.parse(localStorage.getItem(DONE_KEY) || '{}') || {}; } catch { return {}; } };
const writeDone = (v) => { try { localStorage.setItem(DONE_KEY, JSON.stringify(v)); } catch { /* private mode */ } };

/**
 * While you travel (T924; K1 reel tabs v2, checkpoint E round 4,
 * `mytrips-travelling.png`): the trip's photo as its card (K1 round 5, owner
 * note 67q, TripNowCard: the weather, "Dag 13 van 24", the name, "Open reis",
 * which opens the whole trip, not today);
 * the day's plan as rows, each with its tick (places picked in the day
 * planner, the traveller's own ideas, booked things with their ticket mark);
 * an empty day is one designed row (K1 trip overview phase 4, comp v2
 * section 1: the calendar tile, "Vandaag", "Nog niets gepland", Plan je dag);
 * the money as a ring of the paid share beside "betaald" and the estimate
 * (phase 5, comp v4 B), also a door to the trip's Costs tab; four tiles:
 * Morgen, Kosten (the Costs tab), Foto's (the trip's Foto's tab, today on
 * top; adding a photo lives there now) and Groep for a trip with a crew or
 * Notities alone (on the last day Morgen gives its place to Notities or
 * Reisplan); the add row pinned over
 * the dock (K1 trip overview phase 3): Add a cost opens the Costs tab's add
 * sheet, the mic is hold to talk right here and the camera opens at once,
 * each landing on Costs once saved. "Open trip" stays first in the card's
 * More, with "Open today" under it.
 *
 *   plan, today          the trip row and lib/myTrips.tripToday()
 *   ticket               SavedTripsPanel's planModel(plan, true): the ticket's photo, menu, share and price
 *   priced, head         tripPriced() and the party size, for the money block
 *   crewNames            the crew as one line, '' when nobody is named
 *   onOpenTab(tab)       the trip page on 'photos', 'notes' or 'costs' (the tiles)
 *   onOpenCosts(ask)     the trip page on its Costs tab; ask 'add' opens the add sheet,
 *                        { kind: 'save', draft } keeps a spoken or scanned cost,
 *                        { kind: 'edit', draft, heard } opens it in the add sheet
 */
export function TodayCard({
  plan, today, destinations = {}, todayIso, crewNames = '',
  ticket = null, priced = null, head = 1,
  onPlanDay, onOpenTrip, onOpenTab = null, onOpenCosts = null, onCrew,
}) {
  const { t } = useI18n();
  const stops = useMemo(() => tripStops(plan), [plan]);
  const dests = useMemo(() => stops.map((s) => destinations[s.id]).filter(Boolean), [stops, destinations]);
  const store = useTripDayStore(plan.id, dests);
  const { extras, assignments, prefs, fetched } = store;
  // The Costs tab's own hook, once for the money block and the add row (who paid).
  const costs = useTripCosts({ planKey: plan.id, head, priced, per: 'group' });
  const dest = destinations[today.stop?.id] || null;
  const lat = dest?.city_lat ?? dest?.lat;
  const lon = dest?.city_lon ?? dest?.lon;
  const rows = useForecast(lat, lon, true);
  const sky = Array.isArray(rows) ? rows.find((r) => r.date === todayIso) : null;
  const Sky = sky ? (SKY[sky.kind] || CloudIcon) : null;

  // The day's plan, in the order the planner keeps it.
  const [done, setDone] = useState(readDone);
  const doneHere = done[plan.id]?.[today.dayNum] || [];
  const items = useMemo(() => {
    const picks = assignments?.[today.stopIndex]?.[today.dayIndex] || [];
    const places = dayPlaceNames({ dest, picks, fetched, customs: prefs?.customPois?.[dest?.id] || [] })
      .map((name) => ({ key: `p:${name}`, name }));
    const own = ideasOnDay(extras, today.dayNum).map((x) => ({ key: `i:${x.id}`, name: x.text }));
    const booked = (extras.dayExtras?.[today.dayNum] || []).filter((a) => a?.name).map((a) => ({
      key: `b:${a.id || a.name}`, name: a.name, booked: true, eur: Number.isFinite(a.eur) ? a.eur : null,
    }));
    return [...places, ...own, ...booked];
  }, [assignments, today, dest, fetched, prefs, extras]);
  const toggleDone = (key) => {
    const cur = readDone();
    const day = cur[plan.id]?.[today.dayNum] || [];
    const nextDay = day.includes(key) ? day.filter((k) => k !== key) : [...day, key];
    const next = { ...cur, [plan.id]: { ...(cur[plan.id] || {}), [today.dayNum]: nextDay } };
    writeDone(next);
    setDone(next);
  };

  // Add a cost, Say it and Scan stand in the column after the discs, so on
  // first paint they never cover the money or the discs (judgement mytrips 1,
  // fix 3). Once that place has scrolled up out of view the bar pins over the
  // dock; its slot keeps the bar's height so nothing jumps.
  const barSlot = useRef(null);
  const [pinned, setPinned] = useState(false);
  const [barPlace, setBarPlace] = useState(null);
  useEffect(() => {
    const el = barSlot.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const place = () => {
      const r = el.getBoundingClientRect();
      setBarPlace({ left: `${r.left}px`, width: `${r.width}px` });
    };
    const io = new IntersectionObserver(([e]) => {
      // A hidden tab measures 0 high: never pinned there (the bar would show on other tabs).
      const gone = !e.isIntersecting && e.boundingClientRect.height > 0 && e.boundingClientRect.bottom <= 0;
      if (gone) place();
      setPinned(gone);
    });
    io.observe(el);
    window.addEventListener('resize', place);
    return () => { io.disconnect(); window.removeEventListener('resize', place); };
  }, [onOpenCosts]);

  // Pinned, the bar lives on the body: the panel is its own containing block.
  const pinBar = (node) => (pinned && typeof document !== 'undefined' ? createPortal(node, document.body) : node);

  const tmr = today.tomorrow;
  const openToday = () => onPlanDay?.(today.stopIndex, today.dayIndex);
  // Four tiles (comp v4 section 1, the owner's pick B): Morgen, Kosten, Foto's,
  // and Groep with a crew or Notities alone. Kosten is the way to "just look
  // at how the costs stand" (owner note 47), the same open as the money
  // block. On the last day there is no tomorrow: with a crew Notities takes
  // its place, alone Reisplan (the trip page, as More's Open trip).
  const tile = {
    tomorrow: tmr && { key: 'tomorrow', icon: <CalNextGlyph size={22} />, label: t('mt.qkTomorrow'), onClick: () => onPlanDay?.(tmr.stopIndex, tmr.dayIndex) },
    costs: { key: 'costs', icon: <ReceiptGlyph size={22} />, label: t('tp.tab.costs'), onClick: () => (onOpenCosts ? onOpenCosts('') : onOpenTab ? onOpenTab('costs') : onOpenTrip?.()) },
    photos: { key: 'photos', icon: <CamGlyph size={22} />, label: t('tp.tab.photos'), onClick: () => (onOpenTab ? onOpenTab('photos') : onOpenTrip?.()) },
    notes: { key: 'notes', icon: <NoteGlyph size={22} />, label: t('tp.tab.notes'), onClick: () => (onOpenTab ? onOpenTab('notes') : onOpenTrip?.()) },
    people: crewNames && { key: 'people', icon: <GroupGlyph size={22} />, label: t('mte.qkGroup'), sr: `: ${crewNames}`, onClick: onCrew },
    trip: { key: 'trip', icon: <CalGlyph size={22} />, label: t('tp.tab.itinerary'), onClick: onOpenTrip },
  };
  const tiles = tile.people
    ? [tile.tomorrow || tile.notes, tile.costs, tile.photos, tile.people]
    : [tile.tomorrow || tile.trip, tile.costs, tile.photos, tile.notes];
  // K1 round 5 (owner note 67q): the card opens the whole trip; today's day
  // is the Vandaag row under it and "Open today" here. Open trip stays first.
  const menuActions = [
    { key: 'open', label: t('saved.openTrip'), icon: <HouseIcon.arrow size={16} />, onClick: onOpenTrip },
    { key: 'today', label: t('mt.openToday'), icon: <CalGlyph size={16} />, onClick: openToday },
    ...(ticket?.menuActions || []),
  ];
  const hasPrice = Boolean(ticket?.figure && ticket?.plateValue != null);

  return (
    <section className="mte-today" aria-label={t('mt.todayDay', { n: today.dayNum, of: today.of })} data-mte="today">
      <div className="mte-next">
        <TripNowCard
          id={`today-${plan.id}`}
          title={ticket?.title || localTownName(dest?.id, dest?.city, t.lang)}
          img={ticket?.img}
          iso2={ticket?.iso2}
          place={localTownName(dest?.id, dest?.city || today.stop?.city, t.lang)}
          dates={ticket?.dates || ''}
          dayNum={today.dayNum}
          of={today.of}
          weather={sky && Number.isFinite(sky.hi)
            ? { Icon: Sky, hi: Math.round(sky.hi), label: t('mt.todayWeather', { t: Math.round(sky.hi) }) }
            : null}
          onOpen={onOpenTrip}
          menuActions={menuActions}
          onRemove={ticket?.onRemove}
          removeLabel={ticket?.removeLabel}
          onImage={ticket?.onImage || null}
          onShare={ticket?.onShare || null}
          onReceipt={ticket?.onReceipt || null}
          onUnit={hasPrice ? ticket?.onUnit || null : null}
        />
      </div>

      {items.length > 0 ? (
        <ol className="mte-tl" aria-label={t('mt.todayPlan')}>
          {items.map((x) => {
            const isDone = doneHere.includes(x.key);
            return (
              <li key={x.key} className={`mte-ti${isDone ? ' is-done' : ''}`}>
                <span className="mte-ti-name">
                  {x.name}
                  {x.booked && (
                    <small><TicketIcon size={14} />{t('mt.booked')}{x.eur != null && <>{' '}<Money value={x.eur} precision="cents" /></>}</small>
                  )}
                </span>
                <Pressable className="mte-ck" haptic="confirm" aria-pressed={isDone}
                  aria-label={t(isDone ? 'mt.markNotDone' : 'mt.markDone', { name: x.name })} onClick={() => toggleDone(x.key)}>
                  <i aria-hidden="true"><HouseIcon.check size={14} /></i>
                </Pressable>
              </li>
            );
          })}
        </ol>
      ) : (
        // One designed control, not loose text and an outline pill (owner note 44).
        <div className="mte-dayrow" data-mte="dayrow">
          <span className="mte-dayrow-ic" aria-hidden="true"><CalGlyph size={20} /></span>
          <span className="mte-dayrow-tx"><b>{t('mte.today')}</b><small>{t('mt.dayEmpty')}</small></span>
          <Button variant="primary" size="sm" className="mte-dayrow-go" haptic="tick" onClick={() => onPlanDay?.(today.stopIndex, today.dayIndex, { start: true })}>{t('mt.planYourDay')}</Button>
        </div>
      )}

      {onOpenCosts && <MoneyBlock costs={costs} onOpen={() => onOpenCosts('')} />}

      <div className="mte-qk is-four">
        {tiles.map((x) => (
          <Pressable key={x.key} className="mte-qk-b" haptic="tick" onClick={x.onClick} data-qk={x.key}>
            <i aria-hidden="true">{x.icon}</i>{x.label}
            {x.sr && <span className="sr-only">{x.sr}</span>}
          </Pressable>
        ))}
      </div>

      {onOpenCosts && (
        <div className="mte-costbar-slot" ref={barSlot}>
        {pinBar(
        <AddRow className={`mte-costbar${pinned ? ' is-pinned' : ''}`} data-mte="costbar" style={pinned ? barPlace : undefined}
          people={costs.people} onAdd={() => onOpenCosts('add')}
          onSave={(draft) => onOpenCosts({ kind: 'save', draft })}
          onEdit={(draft, heard) => onOpenCosts({ kind: 'edit', draft, heard })} />,
        )}
        </div>
      )}
    </section>
  );
}

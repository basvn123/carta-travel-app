import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { loadMemory, saveMemory, emptyMemory, MAX_PHOTOS } from '../pastTripMemory.js';
import { readPhoto } from '../PastTripForm.jsx';
import { useTripCosts } from '../../planner/trip/costs/useTripCosts.js';
import { CamGlyph } from './spend/icons.jsx';
import { AddRow } from './spend/AddRow.jsx';
import { TripTicket } from './TripTicket.jsx';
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
 * `mytrips-travelling.png`): the trip's photo as today's ticket ("Today",
 * "Tap to open today", the stub with the day of the trip and the price);
 * the day's plan as rows, each with its tick (places picked in the day
 * planner, the traveller's own ideas, booked things with their ticket mark);
 * the money block, the door to the trip's Costs tab; Tomorrow, Add photos and
 * People as three discs; the add row pinned over the dock (K1 trip overview
 * phase 3): Add a cost opens the Costs tab's add sheet, the mic is hold to
 * talk right here and the camera opens at once, each landing on Costs once
 * saved. "Open trip" (the old Bookings tile and memory row opened it) is in
 * the ticket's More.
 *
 *   plan, today          the trip row and lib/myTrips.tripToday()
 *   ticket               SavedTripsPanel's planModel(plan, true): the ticket's photo, menu, share and price
 *   priced, head         tripPriced() and the party size, for the money block
 *   crewNames            the crew as one line, '' when nobody is named
 *   onOpenCosts(ask)     the trip page on its Costs tab; ask 'add' opens the add sheet,
 *                        { kind: 'save', draft } keeps a spoken or scanned cost,
 *                        { kind: 'edit', draft, heard } opens it in the add sheet
 */
export function TodayCard({
  plan, today, destinations = {}, todayIso, crewNames = '', spendLabels = {},
  ticket = null, priced = null, head = 1,
  onPlanDay, onOpenTrip, onOpenCosts = null, onCrew, onPhotoAdded,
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

  // Photos go to the trip's memory, marked with the day they were taken.
  const fileRef = useRef(null);
  const [photoNote, setPhotoNote] = useState('');
  const addPhotos = async (list) => {
    const files = [...(list || [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const mem = loadMemory(plan.id) || emptyMemory();
    const photos = [...(mem.photos || [])];
    let added = 0;
    for (const f of files) {
      if (photos.length >= MAX_PHOTOS) { setPhotoNote(t('saved.pastPhotoCap', { n: MAX_PHOTOS })); break; }
      try {
        photos.push({ id: `ph${Date.now()}${added}`, src: await readPhoto(f), caption: '', day: today.dayNum });
        added += 1;
      } catch { setPhotoNote(t('saved.pastPhotoFailed')); }
    }
    if (added) {
      saveMemory(plan.id, { ...mem, photos, cover: mem.cover || photos[0].id }, spendLabels);
      setPhotoNote(t(added === 1 ? 'mt.photoAdded1' : 'mt.photoAddedN', { n: added, day: today.dayNum }));
      onPhotoAdded?.();
    }
    if (fileRef.current) fileRef.current.value = '';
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
  const menuActions = [
    { key: 'open', label: t('saved.openTrip'), icon: <HouseIcon.arrow size={16} />, onClick: onOpenTrip },
    ...(ticket?.menuActions || []),
  ];

  return (
    <section className="mte-today" aria-label={t('mt.todayDay', { n: today.dayNum, of: today.of })} data-mte="today">
      <div className="mte-next">
        <TripTicket
          {...(ticket || {})}
          id={`today-${plan.id}`}
          title={ticket?.title || dest?.city || ''}
          today
          tag={t('mte.today')}
          capText={t('mte.tapToday')}
          stubTop={{ n: today.dayNum, word: t('mte.dayOfM', { m: today.of }) }}
          topExtra={sky && Number.isFinite(sky.hi) ? (
            <span className="mte-pill mte-sky"><Sky size={16} />{t('mt.todayWeather', { t: Math.round(sky.hi) })}</span>
          ) : null}
          onOpen={openToday}
          menuActions={menuActions}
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
        <div className="mte-tl-empty">
          <p>{t('mt.todayNothing')}</p>
          {/* The tab's quiet button, the cream pill (as Adjust on the year card), not a square outlined box. */}
          <Button variant="secondary" size="sm" className="mte-mini" haptic="tick" onClick={openToday}>{t('mt.planToday')}</Button>
        </div>
      )}

      {onOpenCosts && <MoneyBlock costs={costs} onOpen={() => onOpenCosts('')} />}

      <div className="mte-qk">
        {tmr && (
          <Pressable className="mte-qk-b" haptic="tick" onClick={() => onPlanDay?.(tmr.stopIndex, tmr.dayIndex)} data-qk="tomorrow">
            <i aria-hidden="true"><HouseIcon.whenDates size={22} /></i>{t('mt.qkTomorrow')}
          </Pressable>
        )}
        <Pressable className="mte-qk-b" haptic="tick" onClick={() => fileRef.current?.click()} data-qk="photos">
          <i aria-hidden="true"><CamGlyph size={22} /></i>{t('mte.addPhotos')}
        </Pressable>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
        {crewNames && (
          <Pressable className="mte-qk-b" haptic="tick" onClick={onCrew} data-qk="people">
            <i aria-hidden="true"><HouseIcon.whoGroup size={22} /></i>{t('mte.people')}
            <span className="sr-only">{`: ${crewNames}`}</span>
          </Pressable>
        )}
      </div>
      <p className="mte-today-note" role="status">{photoNote}</p>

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

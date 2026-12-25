import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isMustSee, poiKind } from './dayDraft.js';
import { useI18n } from '../i18n/index.jsx';
import {
  StarIcon, ChevronDownIcon, ShoeIcon, BusIcon, CarIcon,
  DiningIcon, ClockIcon, PlusIcon, CheckIcon,
} from '../components/Icons.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { Button, WarnLine, DarkLine } from '../components/ui/index.js';
import { DAY_BANDS, dayPhase, fmtClock, fmtClockLoose } from './daySchedule.js';
import { formatMoney } from '../lib/money.js';
import { fmtDur, fmtKm } from './dayFormat.js';
import { googleMapsDirUrl } from '../lib/routing.js';
import { durationMs } from '../lib/motion.js';
import { useSettledFigure } from '../lib/figureChange.js';
import { isWalkable } from '../lib/dayRoute.js';
import { AiMark } from '../components/AiMark.jsx';
import { SheetShell } from '../browse/SheetShell.jsx';
import { MoreMenu } from './trip/MoreMenu.jsx';
import { stopMarkFor } from './stopMarks.js';

/**
 * Close a popover on outside click and on Escape.
 *
 * T409 (brief V5-2): when the popover holds a role="menu", focus moves to its
 * first item as it opens, ArrowDown, ArrowUp, Home and End walk the items, and
 * Escape hands focus back to the button that opened it, so a keyboard or a
 * screen reader never loses its place.
 */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function useDismiss(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.querySelector('[role="menu"] [role^="menuitem"]:not(:disabled)')?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const root = ref.current;
    const items = () => [...(root?.querySelectorAll('[role="menu"] [role^="menuitem"]:not(:disabled)') || [])];
    const onDown = (e) => { if (!ref.current?.contains(e.target)) close(); };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        const had = root?.contains(document.activeElement);
        close();
        if (had) root.querySelector('button[aria-expanded]')?.focus();
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || !root?.contains(document.activeElement)) return;
      const list = items();
      if (!list.length) return;
      e.preventDefault();
      const at = list.indexOf(document.activeElement);
      let to = 0;
      if (e.key === 'ArrowDown') to = (at + 1) % list.length;
      else if (e.key === 'ArrowUp') to = (at <= 0 ? list.length : at) - 1;
      else if (e.key === 'End') to = list.length - 1;
      list[to].focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

/** A line of the day's figures that settles in place when they change: one
 *  opacity dip through the shared primitive, no count-up (design direction
 *  v6, part 2.3). `value` is the string of figures it shows. */
export function SettledLine({ className, value, children }) {
  const ref = useRef(null);
  useSettledFigure(ref, value);
  return <div className={className} ref={ref}>{children}</div>;
}

/** A stable key per stop, so React keeps a row's element when it moves. */
function stopKeys(items) {
  const seen = new Map();
  return items.map((it) => {
    const base = String(it.id ?? it.name ?? '');
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return n ? `${base}#${n}` : base;
  });
}

/** Slide rows to their new place after a reorder (FLIP, under --dur-2). */
function useRowSlide(listRef, keys) {
  const tops = useRef(new Map());
  const sig = keys.join('|');
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const rows = [...list.querySelectorAll('[data-key]')];
    const next = new Map();
    rows.forEach((el) => { next.set(el.dataset.key, el.getBoundingClientRect().top); });
    const prev = tops.current;
    tops.current = next;
    if (!prev.size) return;
    // House style (G1): the day's one signature, Best order's rows glide to
    // their new places on the settle spring (reduced motion: no duration).
    const dur = durationMs('--dur-settle');
    if (!dur) return;
    let ease = '';
    try { ease = getComputedStyle(document.documentElement).getPropertyValue('--ease-settle').trim(); } catch { /* no DOM */ }
    rows.forEach((el) => {
      const before = prev.get(el.dataset.key);
      const now = next.get(el.dataset.key);
      if (before == null || now == null || Math.abs(before - now) < 1 || typeof el.animate !== 'function') return;
      el.animate(
        [{ transform: `translateY(${before - now}px)` }, { transform: 'translateY(0)' }],
        { duration: dur, easing: ease || 'ease-in-out' },
      );
    });
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps -- value key: the order of the stops is the only change that should slide
}

/** What a leg is, in words, and the links that used to sit on its row. */
function legView(leg, from, to, t, lang) {
  const walk = isWalkable(leg.status) && !leg.ride;
  const transitUrl = from && to ? googleMapsDirUrl([from, to], leg.ride && leg.mode === 'car' ? 'driving' : 'transit') : null;
  const walkUrl = from && to ? googleMapsDirUrl([from, to], 'walking') : null;
  const words = walk
    ? (leg.ferry ? t('dayws.legFerry', { min: leg.min ?? '?' }) : t('dayws.legWalk', { min: leg.min ?? '?', km: fmtKm(leg.km, lang) }))
    : t(leg.mode === 'car' ? 'dayws.legDrive' : 'dayws.legRide', { min: leg.min ?? '?' });
  const why = walk || leg.ride ? null
    : leg.status === 'detour' ? t('dayws.legWhyDetour')
      : leg.status === 'far' ? t('dayws.legWhyFar')
        : leg.status === 'unreachable' ? t('dayws.legWhyOffPath')
          : t('dayws.legWhyNoPath');
  return { walk, transitUrl, walkUrl, words, why, est: !walk || !leg.checked };
}

/** A leg between two rows of the timeline (K1, reel tabs v2, owner note 14:
 *  the walks, the pluses and the chosen stop overlapped): a small mark on
 *  the line with its minutes, touching nothing. A tap opens the walk's
 *  sheet, which holds what the row used to: the directions, the bus or tram
 *  on a long walk, and adding a stop to that part of the day. A long walk
 *  and a ride's reason stay on the line as words. */
function LegRow({ leg, from, to, t, lang, stepFree, onOpen }) {
  if (!leg) return null;
  const v = legView(leg, from, to, t, lang);
  // The picture's walker, not footprints (the Fable judgement of the days, fix 10).
  const Icon = v.walk ? HouseIcon.walker : leg.mode === 'car' ? CarIcon : HouseIcon.bus;
  return (
    <li className={`dayt-leg${v.walk ? '' : ' is-ride'}${leg.status === 'long' ? ' is-long' : ''}`}>
      <span className="dayt-time" aria-hidden="true" />
      <span className="dayt-rail" aria-hidden="true"><Icon size={14} /></span>
      <span className="dayt-leg-text">
        <Button variant="quiet" size="sm" className="dayt-leg-btn" aria-haspopup="dialog" haptic="tick" onClick={onOpen}>
          {v.words}{v.est && <span className="dayt-est"> {t('money.est')}</span>}
        </Button>
        {v.why && <span className="dayt-flag">{v.why}</span>}
        {v.walk && leg.status === 'long' && (
          <WarnLine className="dayt-flag">{t(stepFree ? 'dayws.legLongStepFree' : 'dayws.legLong')}</WarnLine>
        )}
      </span>
    </li>
  );
}

const BAND_ADD_KEYS = { morning: 'dayws.addToMorning', afternoon: 'dayws.addToAfternoon', evening: 'dayws.addToEvening' };
// Judgement plan B: the walk's row reads "Add a stop here" as the approved
// picture does; the line under it says where the stop really lands.
const BAND_HERE_KEYS = { morning: 'day.addHereMorning', afternoon: 'day.addHereAfternoon', evening: 'day.addHereEvening' };
// One mark a stop on the line: what kind of place it is (stopMarkFor, shared with Add a stop).

/** The walk's sheet: adding a stop to the part of the day the walk is in
 *  (it lands at the end of that part, as the part's own Add does; an exact
 *  place between two stops would need new logic), the directions on foot,
 *  the bus or tram on a long walk, a ride's directions. */
function WalkSheet({ open, onClose, onAdd, t, lang }) {
  const { leg, from, to, band } = open;
  const v = legView(leg, from, to, t, lang);
  const rows = [
    onAdd && BAND_ADD_KEYS[band] && { key: 'add', label: t('day.addHere'), sub: t(BAND_HERE_KEYS[band]), Icon: PlusIcon, onClick: () => { onClose(); onAdd(band); } },
    v.walk && v.walkUrl && { key: 'walk', label: t('dayws.legDirections'), Icon: ShoeIcon, href: v.walkUrl },
    v.walk && leg.status === 'long' && v.transitUrl && { key: 'transit', label: t('dayws.legTransit'), Icon: BusIcon, href: v.transitUrl },
    !v.walk && (leg.dirUrl || v.transitUrl) && { key: 'ride', label: t('dayws.legDirections'), Icon: leg.mode === 'car' ? CarIcon : BusIcon, href: leg.dirUrl || v.transitUrl },
  ].filter(Boolean);
  return (
    <SheetShell title={v.words} onClose={onClose} width={420} className="tff-card-sheet trip-more-sheet dayt-walk-sheet" labelId="dayt-walk-title">
      {v.why && <p className="dayt-walk-why">{v.why}</p>}
      <ul className="tff-menu-rows trip-more-menu">
        {rows.map((r) => (
          <li key={r.key}>
            {r.href ? (
              <Button variant="quiet" href={r.href} external className="tff-card-item trip-more-item is-out" onClick={onClose}
                iconAfter={<HouseIcon.outLink size={16} className="trip-more-out" aria-hidden="true" />}>
                <span className="tff-menu-disc" aria-hidden="true"><r.Icon size={20} /></span>
                <span className="tff-menu-t">{r.label}</span>
              </Button>
            ) : (
              <Button variant="quiet" className={`tff-card-item trip-more-item dayt-walk-${r.key}`} haptic="tick" onClick={r.onClick}>
                <span className="tff-menu-disc" aria-hidden="true"><r.Icon size={20} /></span>
                <span className="tff-menu-t">{r.label}{r.sub && <small>{r.sub}</small>}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </SheetShell>
  );
}

/** "Check hours": the catalogue holds no opening hours yet, so the day never
 *  claims a place is open; it opens the place on Google Maps, where its hours
 *  and today's exceptions are. */
function hoursUrl(item, city) {
  if (!Number.isFinite(item?.lat)) return null;
  const q = [item.name, city].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

const UpIcon = ({ size }) => <ChevronDownIcon size={size} className="dayt-tool-up" />;

/** A stop's cost column (K1, reel tabs v2): the ticket price Viantra knows,
 *  "Free" where the map data says no fee, and "Not yet" for every other
 *  stop, as the picture (the Fable judgement of the days, fix 11): a ticket
 *  without a known price, or a place the data says nothing about. Never a
 *  figure the data does not hold. The full sentence ("Ticket €12") is what a
 *  screen reader hears. */
function CostCell({ ticket, t, lang }) {
  if (ticket?.kind === 'free') return <span className="dayt-cost is-none">{t('dest.doFree')}</span>;
  if (ticket?.kind !== 'known') {
    return (
      <span className="dayt-cost is-none">
        {ticket?.kind === 'unknown' && <span className="sr-only">{t('dayws.ticketUnknown')}</span>}
        <span aria-hidden={ticket?.kind === 'unknown' || undefined}>{t('day.costNotYet')}</span>
      </span>
    );
  }
  const price = formatMoney(ticket.eur, { precision: Math.round(ticket.eur) === ticket.eur ? 'whole' : 'cents', locale: lang });
  return (
    <span className="dayt-cost">
      <span className="sr-only">{t('dayws.ticket', { price })}</span>
      <span aria-hidden="true">{price}</span>
    </span>
  );
}

/** A stop on the day's grid (K1, reel tabs v2, checkpoint D2+D3): the time,
 *  one mark on the line, the name and one line, the cost in its own column
 *  and one menu at every width (it holds what the wide icon trio and the
 *  phone's menu held, plus Check hours as an outside link). A tap on the
 *  stop lifts it onto a soft outlined plate and shows it on the map. */
function StopRow({
  item, n, canEarlier, canLater, time, dwell, flash, on, onPick, onMoveUp, onMoveDown, onRemove, rowRef, rowKey,
  onHoverChange, offPathM, city, ticket, t, lang, onMenu = null, done = false, next = false,
}) {
  const url = hoursUrl(item, city);
  // K1 trip overview 5b (comp v4): a stop ticked done on the trip's card is
  // grey with a check on the line; today's next stop sits on a tint panel.
  const Mark = done ? CheckIcon : stopMarkFor(item);
  return (
    <li
      className={`dayt-stop${flash ? ' flash' : ''}${on ? ' is-on' : ''}${done ? ' is-done' : ''}${next ? ' is-next' : ''}`}
      ref={rowRef}
      data-key={rowKey}
      onMouseEnter={onHoverChange ? () => onHoverChange(true) : undefined}
      onMouseLeave={onHoverChange ? () => onHoverChange(false) : undefined}
    >
      <span className="dayt-time">{time}{n === 1 && time && <span className="sr-only"> {t('money.est')}</span>}</span>
      {/* Judgement plan B: one mark on the line, no photo. The stop's
          number (its pin on the map) shows where the map sits beside the
          day, and is always read out. */}
      <span className="dayt-mark">
        <span className="dayt-disc" aria-hidden="true"><Mark size={18} /></span>
        <span className="dayt-no">{n}</span>
      </span>
      <span className="dayt-body">
        <Button variant="quiet" className="dayt-pick" aria-pressed={on} haptic="tick" onClick={onPick}>
          <span className="dayt-name">
            {item.name}
            {/* The no-break space ties the star to the name's last word, so it never wraps alone. */}
            {isMustSee(item) && <>{'\u00A0'}<span className="dayt-must" title={t('dayws.mustTitle')} role="img" aria-label={t('dayws.mustTitle')}><StarIcon size={12} /></span></>}
          </span>
          <span className="dayt-meta">
            {[poiKind(item), dwell ? fmtDur(dwell) : null].filter(Boolean).join(', ')}
            {item.custom && (
              <span className="dayt-flag">{item.unmapped ? t('dayws.customApprox') : t('dayws.custom')}</span>
            )}
          </span>
        </Button>
        {offPathM != null && <WarnLine className="dayt-flag">{t('dayws.offPath', { m: offPathM })}</WarnLine>}
        {done && <span className="sr-only">{t('mt.done')}</span>}
      </span>
      <CostCell ticket={ticket} t={t} lang={lang} />
      <span className="dayt-tools" onClickCapture={onMenu || undefined}>
        <MoreMenu
          label={t('dayws.stopActions', { name: item.name })}
          title={item.name}
          btnClass="dayt-tool dayt-more"
          items={[
            { key: 'up', label: t('dayws.moveUp'), Icon: UpIcon, disabled: !canEarlier, onClick: onMoveUp, className: 'dayt-menu-up' },
            { key: 'down', label: t('dayws.moveDown'), Icon: ChevronDownIcon, disabled: !canLater, onClick: onMoveDown, className: 'dayt-menu-down' },
            url && { key: 'hours', label: t('dayws.checkHours'), Icon: HouseIcon.clock, href: url, className: 'dayt-menu-hours' },
            { key: 'remove', label: t('dayws.removeStop'), Icon: HouseIcon.bin, onClick: onRemove, danger: true, className: 'dayt-menu-remove' },
          ]}
        />
      </span>
    </li>
  );
}

/** A part's head (T501): the label, its hours, and "Add" for that part. A
 *  quiet heading over a group of rows, never a card and never coloured. */
function BandHead({ band, range, onAdd, t }) {
  return (
    <li className="dayt-band" data-band={band.key}>
      <h3 className="dayt-band-h">
        <span className="dayt-band-name">{t(band.labelKey)}</span>
        {range && <span className="dayt-band-range">{range}</span>}
      </h3>
      {onAdd && (
        <Button variant="quiet" size="sm" className="dayt-band-add" iconStart={<PlusIcon size={16} />}
          aria-label={t(BAND_ADD_KEYS[band.key])} onClick={() => onAdd(band.key)}>
          {t('dayws.bandAdd')}
        </Button>
      )}
    </li>
  );
}

/** A meal row (lunch, dinner): no amount of its own, since the food is in
 *  the day's price already. */
function MealRow({ kind, time, label }) {
  return (
    <li className={`dayt-lunch dayt-meal is-${kind}`}>
      <span className="dayt-time">{time}</span>
      <span className="dayt-rail" aria-hidden="true"><DiningIcon size={14} /></span>
      <span className="dayt-body"><span className="dayt-name">{label}</span></span>
    </li>
  );
}

/** The hours a part covers on this day, as its head prints them. */
function bandRange(band, startMin, t) {
  if (band.key === 'evening') return t('dayws.bandFrom', { time: fmtClock(band.fromMin) });
  const from = band.key === 'morning' && Number.isFinite(startMin) && startMin < band.untilMin ? startMin : band.fromMin;
  return t('dayws.timeSpan', { from: fmtClockLoose(from), to: fmtClock(band.untilMin) });
}

/**
 * The planned day (T433, T501). One list from the door and back, at the
 * detail the traveller chose (dayDetail.js):
 *
 *   list   the stops in order with the walks between: the default
 *   parts  the same under Morning, Afternoon and Evening, each with "Add";
 *          Lunch heads the afternoon and Dinner the evening, without amounts
 *   hour   the clock: every stop's time, lunch and dinner where they fall,
 *          when the day is done
 *
 *   items       today's stops, in order
 *   schedule    buildDaySchedule() result, plus startMin
 *   endNote     dayEndNote() (dayHome.js): the line under Day done, or null
 *   bands       the part each stop starts in (rowBands), aligned to items
 *   legs[i]     leg from stop i to i+1 (see DayPlannerTab legForRow)
 *   stayLeg     the leg from the start to stop 0, or null
 *   offPath[i]  metres from stop i to the nearest path, or null
 *   start       { label, lat, lon } where the day leaves from, or null
 *   tickets[i]  ticketOf(items[i]) (lib/dayTickets.js)
 *   onAdd(band) opens the places with that part chosen (null: the day's end)
 *   onMove(i, dir), canMove(i, dir)   tap moves, across parts
 *   onBestRoute  reorders inside the parts; asked first (owner T492-e)
 */
export function DayPlanPanel({
  items, dayNumber, city, schedule, bands = [], legs = [], stayLeg = null, offPath = [], start = null,
  onMove, canMove, onRemove, rowRefs, flashIdx, onHoverRow, focusIdx = null,
  onAdd, onBestRoute, aiSummary = '', dwellOf, stepFree = false,
  walksBlock = null, tickets = [], detail = 'list', bestAsk = null, onBestAsk = null,
  // K1 trip overview 5b: an empty day's ideas (DayIdeas); given, the empty day takes the comp's shape.
  ideas = null,
  // K1 trip overview 5b: the stop names ticked done on the trip's card (a Set), and whether this day is today.
  doneNames = null, nowDay = false, endNote = null, weekday = '',
}) {
  const { t, lang } = useI18n();
  const listRef = useRef(null);
  const keys = stopKeys(items);
  useRowSlide(listRef, keys);
  // Best order asks first (owner T492-e). The ask opens from the day's More
  // sheet (judgement trips 3), so the day page may hold its state.
  const [askingOwn, setAskingOwn] = useState(false);
  const asking = bestAsk ?? askingOwn;
  const setAsking = onBestAsk || setAskingOwn;
  // The stop on its plate (by key, so a move keeps it) and the walk whose
  // sheet is open.
  const [picked, setPicked] = useState(null);
  const [walkOpen, setWalkOpen] = useState(null);
  const keepRef = useRef(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new day closes what the last one had open
  useEffect(() => { setAsking(false); setPicked(null); setWalkOpen(null); }, [dayNumber]);

  const startMin = Number.isFinite(schedule?.startMin) ? schedule.startMin : schedule?.rows?.[0]?.arriveMin;

  // K1 trip overview 5b (comp v4 section 5): a trip's empty day is the
  // drawing (DayStart), one terracotta "Add a stop" and the day's ideas; no
  // dashed outlines, no sheet until asked.
  if (items.length === 0 && ideas && detail !== 'parts') {
    return (
      <div className="dayp is-empty is-ideas">
        <Button variant="primary" block className="dayt-add-big" haptic="tick" iconStart={<PlusIcon size={18} />} onClick={() => onAdd(null)}>{t('rp5.addStop')}</Button>
        {ideas}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="dayp is-empty">
        {detail === 'parts' ? (
          <ol className="dayt is-untimed is-bands">
            {DAY_BANDS.map((b) => (
              <BandHead key={b.key} band={b} range={null} onAdd={onAdd} t={t} />
            ))}
          </ol>
        ) : (
          // Judgement plan B (the approved "An empty day"): the stops to
          // come as two dashed outlines on the line.
          <div className="dayt-ghosts" aria-hidden="true">
            <span className="dayt-ghost"><i /><b /></span>
            <span className="dayt-ghost"><i /><b /></span>
          </div>
        )}
        {/* One "Add a stop" ends the line, as on a day with stops; Ask
            Viantra is the pinned door (the second button here opened the
            same sheet). */}
        <div className="dayp-tools" role="toolbar" aria-label={t('dayws.toolbarAria', { n: dayNumber })}>
          <Button variant="quiet" className="dayt-add" haptic="tick" iconStart={<span className="dayt-add-disc"><PlusIcon size={16} /></span>} onClick={() => onAdd(null)}>{t('rp5.addStop')}</Button>
        </div>
      </div>
    );
  }

  const rows = schedule?.rows || [];
  const isDone = (it) => Boolean(doneNames && it?.name && doneNames.has(it.name));
  const nextIdx = nowDay ? items.findIndex((it) => !isDone(it)) : -1;
  const timed = detail === 'hour';
  const banded = detail !== 'list';
  const pos = (it) => (Number.isFinite(it?.lat) ? { lat: it.lat, lon: it.lon } : null);
  const clock = (min) => (timed && Number.isFinite(min) ? fmtClockLoose(min) : '');
  const bandAt = (min) => dayPhase(min).key;
  const bandOf = (i) => bands[i] || bandAt(rows[i]?.arriveMin);
  const openWalk = (leg, from, to, band) => () => setWalkOpen({ leg, from, to, band });
  const legRow = (key, leg, from, to, band) => (
    <LegRow key={key} leg={leg} from={from} to={to} t={t} lang={lang} stepFree={stepFree} onOpen={openWalk(leg, from, to, band)} />
  );

  // Every row of the day, in clock order, each with the part it belongs to.
  // A walk belongs to the part of the stop it walks to, so a part's head
  // sits between a stop and the walk out of it.
  const seq = [];
  items.forEach((it, i) => {
    seq.push({ kind: 'stop', i, band: bands[i] || bandAt(rows[i]?.arriveMin) });
    if (timed && schedule?.lunch && schedule.lunch.afterIndex === i && i < items.length - 1) {
      seq.push({ kind: 'lunch', band: bandAt(schedule.lunch.startMin) });
    }
    if (timed && schedule?.dinner && schedule.dinner.afterIndex === i && i < items.length - 1) {
      seq.push({ kind: 'dinner', band: bandAt(schedule.dinner.startMin) });
    }
    if (i < items.length - 1) seq.push({ kind: 'leg', i, band: bands[i + 1] || bandAt(rows[i + 1]?.arriveMin) });
  });
  if (timed || banded) seq.push({ kind: 'end', band: banded ? bandAt(schedule?.endMin) : null });
  if (timed && schedule?.dinner && schedule.dinner.afterIndex === items.length - 1) {
    seq.push({ kind: 'dinner', band: 'evening' });
  }

  const renderEntry = (e, k) => {
    if (e.kind === 'stop') {
      const i = e.i;
      const it = items[i];
      return (
        <StopRow
          key={keys[i]}
          rowKey={keys[i]}
          item={it}
          n={i + 1}
          canEarlier={canMove ? canMove(i, -1) : i > 0}
          canLater={canMove ? canMove(i, 1) : i < items.length - 1}
          // Decision 4 (K1, reel tabs v2): a stop's time shows in every detail
          // mode; the modes only change the grouping.
          time={rows[i] && Number.isFinite(rows[i].arriveMin) ? fmtClockLoose(rows[i].arriveMin) : ''}
          dwell={dwellOf ? dwellOf(it) : null}
          flash={flashIdx === i || focusIdx === i}
          // Judgement plan B3: one lifted row at a time. The row under the
          // pointer wins over the picked one, and opening another stop's
          // menu lets the earlier pick go.
          on={focusIdx != null ? focusIdx === i : picked === keys[i]}
          onPick={() => {
            const on = picked !== keys[i];
            setPicked(on ? keys[i] : null);
            onHoverRow?.(on ? i : null);
          }}
          onMenu={() => { if (picked != null && picked !== keys[i]) setPicked(null); }}
          onMoveUp={() => onMove(i, -1)}
          onMoveDown={() => onMove(i, 1)}
          onRemove={() => onRemove(i)}
          rowRef={(el) => { if (rowRefs) rowRefs.current[i] = el; }}
          onHoverChange={(on) => onHoverRow?.(on ? i : null)}
          offPathM={offPath[i] ?? null}
          city={city}
          ticket={tickets[i] || null}
          done={isDone(it)}
          next={i === nextIdx}
          t={t}
          lang={lang}
        />
      );
    }
    if (e.kind === 'leg') {
      return legRow(`leg-${keys[e.i]}`, legs[e.i], pos(items[e.i]), pos(items[e.i + 1]), bandOf(e.i + 1));
    }
    if (e.kind === 'lunch') {
      return <MealRow key={`m-l-${k}`} kind="lunch" time={clock(schedule.lunch.startMin)} label={timed ? t('dayws.lunchFor', { min: schedule.lunch.endMin - schedule.lunch.startMin }) : t('dayws.lunch')} />;
    }
    if (e.kind === 'dinner') {
      return <MealRow key={`m-d-${k}`} kind="dinner" time={clock(schedule.dinner.startMin)} label={t('dayws.dinner')} />;
    }
    return (
      <li className={`dayt-end${endNote ? ' has-note' : ''}`} key="end">
        <span className="dayt-time">{clock(schedule?.endMin)}</span>
        <span className="dayt-rail is-end" aria-hidden="true"><ClockIcon size={14} /></span>
        <span className="dayt-body">
          <span className="dayt-name">{t('dayws.dayDone')}</span>
          {schedule?.freeMin >= 45 && <span className="dayt-meta">{t('dayws.freeLeft', { dur: fmtDur(schedule.freeMin) })}</span>}
          {endNote && <span className="dayt-meta">{endNote.closed ? t('dayws.closedOn', { day: weekday, places: endNote.closed.join(', ') }) : t('dayws.homeAbout', { time: fmtClock(endNote.homeMin) })}</span>}
        </span>
      </li>
    );
  };

  let body;
  if (!banded) {
    body = [stayLeg && legRow('stay-leg', stayLeg, pos(start), pos(items[0]), bandOf(0)), ...seq.map(renderEntry)];
  } else {
    // The parts, always all three: an empty part is its head and "Add".
    body = [];
    let s = 0;
    DAY_BANDS.forEach((b) => {
      body.push(<BandHead key={`band-${b.key}`} band={b} range={bandRange(b, startMin, t)} onAdd={onAdd} t={t} />);
      // In "Parts of the day" the meals head their part without a time.
      if (!timed && b.key === 'afternoon') body.push(<MealRow key="m-lunch" kind="lunch" time="" label={t('dayws.lunch')} />);
      if (!timed && b.key === 'evening') body.push(<MealRow key="m-dinner" kind="dinner" time="" label={t('dayws.dinner')} />);
      if (b.key === 'morning' && stayLeg && bands[0] === 'morning') {
        body.push(legRow('stay-leg', stayLeg, pos(start), pos(items[0]), bandOf(0)));
      }
      const bi = DAY_BANDS.indexOf(b);
      while (s < seq.length && (seq[s].band == null || DAY_BANDS.findIndex((x) => x.key === seq[s].band) <= bi)) {
        // The walk from the door belongs to the first stop's part.
        if (seq[s].kind === 'stop' && seq[s].i === 0 && stayLeg && bands[0] !== 'morning') {
          body.push(legRow('stay-leg', stayLeg, pos(start), pos(items[0]), bandOf(0)));
        }
        body.push(renderEntry(seq[s], s));
        s += 1;
      }
    });
  }

  return (
    <div className="dayp">

      <ol className={`dayt is-grid${timed ? '' : ' is-untimed'}${banded ? ' is-bands' : ''}`} ref={listRef}>
        {body}
      </ol>
      {/* K1, reel tabs v2 (P56): one "Add a stop" ends the line, on the
          line's own column; it opens the places as "Add more places" did. */}
      <div className="dayp-tools" role="toolbar" aria-label={t('dayws.toolbarAria', { n: dayNumber })}>
        <Button variant="quiet" className="dayt-add" haptic="tick" iconStart={<span className="dayt-add-disc"><PlusIcon size={16} /></span>} onClick={() => onAdd(null)}>{t('rp5.addStop')}</Button>
      </div>
      {/* Viantra's summary follows the stops. T1215: the summary is the
          model's words. */}
      {aiSummary && <p className="dayp-summary"><HouseIcon.fillDays size={14} /> {aiSummary}</p>}
      {aiSummary && <AiMark className="dayp-ai-mark" plain />}

      {walksBlock}

      {walkOpen && <WalkSheet open={walkOpen} onClose={() => setWalkOpen(null)} onAdd={onAdd} t={t} lang={lang} />}
      {/* Best order asks in a short sheet (the comp): the same question and
          the same two answers as the inline ask had. */}
      {asking && items.length > 1 && (
        <SheetShell title={t('days.bestOrder')} onClose={() => setAsking(false)} width={420}
          className="tff-card-sheet dayp-ask-sheet" labelId="dayp-ask-title" initialFocusRef={keepRef}>
          <div className="dayp-ask" role="group" aria-label={t('dayws.bestRoute')}>
            <p>{t(banded ? 'dayws.bestRouteAskParts' : 'dayws.bestRouteAsk', { n: dayNumber })}</p>
            <div className="dayp-ask-acts">
              <Button variant="secondary" size="sm" ref={keepRef} onClick={() => setAsking(false)}>{t('dayws.bestRouteKeep')}</Button>
              <Button variant="primary" size="sm" haptic="confirm" onClick={() => { setAsking(false); onBestRoute(); }}>{t('dayws.bestRouteGo')}</Button>
            </div>
          </div>
        </SheetShell>
      )}
    </div>
  );
}


/**
 * Undo instead of confirm (carta-design rule N6, T409).
 *
 *   offer(label, onUndo)            the change is already made; Undo puts it back.
 *   offer(label, onUndo, onCommit)  the change is only hidden; onCommit does the
 *                                   real work when the six seconds end.
 */
const UNDO_MS = 6000;

// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function useUndo() {
  const [pending, setPending] = useState(null);
  const ref = useRef(null);
  const timer = useRef(0);

  const settle = useCallback(() => {
    window.clearTimeout(timer.current);
    const cur = ref.current;
    ref.current = null;
    setPending(null);
    if (cur?.onCommit) cur.onCommit();
  }, []);

  const offer = useCallback((label, onUndo, onCommit) => {
    settle();
    ref.current = { label, onUndo, onCommit };
    setPending({ label });
    timer.current = window.setTimeout(settle, UNDO_MS);
  }, [settle]);

  const undo = useCallback(() => {
    window.clearTimeout(timer.current);
    const cur = ref.current;
    ref.current = null;
    setPending(null);
    cur?.onUndo?.();
  }, []);

  useEffect(() => () => {
    window.clearTimeout(timer.current);
    const cur = ref.current;
    ref.current = null;
    if (cur?.onCommit) cur.onCommit();
  }, []);

  return { pending, offer, undo, settle };
}

// The day's Undo is the app's one dark line (K1 checkpoint E); it ends
// itself when the pending change settles.
export function UndoToast({ pending, onUndo }) {
  const { t } = useI18n();
  if (!pending) return null;
  return <DarkLine className="day-undo" text={pending.label} undoLabel={t('dayws.undo')} onUndo={onUndo} />;
}


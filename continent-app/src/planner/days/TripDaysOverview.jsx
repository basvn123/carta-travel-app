import React, { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { ScoreChip } from '../../components/RatingBadge.jsx';
import NotYet from '../../components/NotYet.jsx';
import { Button, Card, Chip, ChipGroup, ChoiceRows, IconButton } from '../../components/ui/index.js';
import { BookmarkIcon, CheckIcon, ChevronRightIcon, PlusIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { addDays, fmtDate } from '../../lib/dates.js';
import { cityLabel } from '../../lib/placeName.js';
import { usePlannerStore } from '../plannerStore.js';
import { fromDraft, goalOfGoals } from '../flow/tripSettings.js';
import { plainRow, buildIdeaSections, poiRowsFor, savedKeys, toggleSaved, placeIdea, dayOfIdea } from './dayIdeas.js';
import { useStopIdeas } from './useStopIdeas.js';
import { StrokeText } from '../flow/PlanStage.jsx';
import { useTripDayStore } from '../trip/useTripDayStore.js';
import { OwnIdeas } from '../trip/OwnIdeas.jsx';
import { DayStrip } from '../trip/DayStrip.jsx';
import { ideasOnDay } from '../trip/ownIdeas.js';
import '../TripSummary.css';
import './DayFlow.css';

// A row names its first places, then "and n more".
const NAMED = 2;

/**
 * Your days (T672), the trip's days at a glance and what they can be made of:
 * the trip's money after TravelSpend's tiles (the total, a person a day, the
 * split), every day as a card that opens it, then for the chosen stop the
 * ideas Viantra has for it in sections after GetYourGuide's rails (can't miss,
 * top sights, adventures, walks, cycling, the outdoors, food, what is on),
 * each one kept with a tap and put on a day with one more. Kept ideas wait in
 * their own row until they have a day. Sections the data cannot fill yet keep
 * their place with the shared placeholder.
 *
 * T897 (the owner's plan days board 2026-10-30): the days lead. The head
 * names the trip and, while days are empty, offers to fill them all; every
 * day is a row with its own colour, its date and town, its stops and
 * whether it is planned; the money and the ideas follow.
 *
 * K1 step D, page 5, stage 6 (the approved flow comp, simpler 6): the one
 * day overview. "Your days" big with its stroke; each day a row with its
 * number disc (terracotta once planned), the town and date, its first
 * places by name and their photos. While Viantra plans (autoQueue) the
 * rows fill in here: the day in hand shimmers, the rest say Next. The
 * trip page's Days tab folded in: the traveller's own ideas sit under the
 * days, the booked activities and ideas put on a day are named in its
 * row, and a day's note and pace moved to the day itself. The money tiles
 * left: the cost lives on the trip's cost card.
 *
 *   autoQueue  the day planner's queue ({ phase, list: [[si, di]], i }), or null
 *   planKey    the plan's store key (own ideas, booked activities)
 */
export function TripDaysOverview({
  tripName, stops, planDays, assignments, prefs, itemsForStop, ensurePois, destinations,
  onChange, onOpenDay, onFillEmpty = null, autoQueue = null, planKey = '',
}) {
  const { t, lang } = useI18n();
  const draft = usePlannerStore();
  const settings = useMemo(() => fromDraft(draft), [draft]);
  const [si, setSi] = useState(0);
  const [picking, setPicking] = useState(null); // the idea row being put on a day
  const stop = stops[si] || stops[0];
  const destId = stop?.destination_id;
  const dest = stop?.dest;

  useEffect(() => { ensurePois?.(stops.map((s) => s.destination_id)); }, [stops, ensurePois]);

  // ---- the trip extras (own ideas, booked activities), the Days tab's ----
  const store = useTripDayStore(planKey, stops.map((x) => x.dest).filter(Boolean));
  const extras = store.extras || {};

  // ---- the stop's ideas ----
  const stay = dest && Number.isFinite(dest.lat) ? { lat: dest.city_lat ?? dest.lat, lon: dest.city_lon ?? dest.lon } : null;
  const raw = useStopIdeas(destId, dest?.iso2, stay);
  const pool = useMemo(() => (destId ? itemsForStop(stop) : { items: [], walkable: new Set(), limited: true }), [destId, stop, itemsForStop]);
  const customsN = (prefs?.customPois?.[destId] || []).length;
  const baseLen = Math.max(0, pool.items.length - customsN);
  const pois = useMemo(
    () => (pool.limited ? [] : poiRowsFor(pool.items, pool.walkable, destId, stay, destinations)),
    [pool, destId, stay?.lat, stay?.lon, destinations], // eslint-disable-line react-hooks/exhaustive-deps -- stay by value, not the object rebuilt each render
  );
  const stopDates = useMemo(
    () => Array.from({ length: stop?.nights || 0 }, (_, di) => (stop?.arrive_date ? addDays(stop.arrive_date, di) : '')).filter(Boolean),
    [stop?.arrive_date, stop?.nights],
  );
  const sections = useMemo(() => (raw.loading ? null : buildIdeaSections({
    pois,
    trails: raw.trails,
    water: raw.water,
    peaks: raw.peaks,
    cycling: raw.cycling,
    dossier: raw.dossier,
    town: dest ? { id: destId, lat: stay?.lat, lon: stay?.lon, km: 0 } : null,
    dates: stopDates,
    goal: settings.rhythm.goal || goalOfGoals(settings.rhythm.goals),
    party: { kids: settings.party.kids, slowWalkers: settings.party.slowWalkers },
  })), [raw, pois, dest, destId, stay?.lat, stay?.lon, stopDates, settings]);
  const kept = savedKeys(prefs, destId);
  const keptRows = (prefs?.savedIdeas?.[destId] || []).map(plainRow);

  const keep = (row) => onChange({ assignments, prefs: toggleSaved(prefs, destId, row) });
  const put = (row, di) => {
    const r = placeIdea({ assignments, prefs, si, di, destId, baseLen, row });
    onChange({ assignments: r.assignments, prefs: r.prefs });
    setPicking(null);
  };
  const onDay = (row) => dayOfIdea({ assignments, prefs, si, destId, baseLen, row });

  // ---- the days ----
  const running = autoQueue?.phase === 'run';
  const queued = running ? autoQueue.list.slice(autoQueue.i).map(([qs, qd]) => `${qs}-${qd}`) : [];
  const dayCards = planDays.map((d, k) => {
    const s = stops[d.si];
    const list = assignments?.[d.si]?.[d.di] || [];
    const items = s ? itemsForStop(s).items : [];
    const photos = list.map((i) => items[i]?.img).filter(Boolean).slice(0, 3);
    const iso = s?.arrive_date ? addDays(s.arrive_date, d.di) : '';
    const names = [
      ...list.map((i) => items[i]?.name),
      ...(extras.dayExtras?.[k + 1] || []).map((a) => a.name),
      ...ideasOnDay(extras, k + 1).map((x) => x.text),
    ].filter(Boolean);
    const at = queued.indexOf(`${d.si}-${d.di}`);
    const state = at === 0 ? 'work' : at > 0 ? 'next' : list.length ? 'done' : '';
    return { k, si: d.si, di: d.di, n: list.length, names, photos, iso, state, city: cityLabel(s?.dest?.city || '') };
  });

  const emptyN = dayCards.filter((d) => !d.n).length;
  const plannedN = dayCards.filter((d) => d.n).length;
  const lineOf = (d) => {
    if (d.state === 'work') return t('days.planningNow');
    if (d.state === 'next') return t('days.next');
    if (!d.names.length) return t('days.empty');
    const shown = d.names.slice(0, NAMED).join(', ');
    return d.names.length > NAMED ? `${shown} ${t('tp.days.more', { n: d.names.length - NAMED })}` : shown;
  };
  const first = stops[0]?.arrive_date || '';
  const lastStop = stops[stops.length - 1];
  const end = lastStop?.arrive_date ? addDays(lastStop.arrive_date, lastStop.nights || 0) : '';
  // Judgement plan B2 days 8: the range as the trip page writes it (TripSummary
  // datesShort): "12 to 19 Jan" in one month, "28 Apr to 5 May" across two.
  const dayFmt = (iso, opts) => {
    try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)); } catch { return ''; }
  };
  const oneMonth = Boolean(first && end && first.slice(0, 7) === end.slice(0, 7));
  const range = first && end
    ? t('plan.dateRange', { a: dayFmt(first, oneMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' }), b: dayFmt(end, { day: 'numeric', month: 'short' }) })
    : '';

  const metaOf = (r) => {
    const parts = [];
    if (r.kind === 'trail' || r.kind === 'cycle') {
      if (r.lenKm != null) parts.push(t('days.lenKm', { n: r.lenKm }));
      if (r.ascentM != null) parts.push(t('days.upM', { n: r.ascentM }));
    } else if (r.kind === 'peak' && r.eleM != null) {
      parts.push(t('days.eleM', { n: r.eleM }));
    } else if (r.kind === 'event' && r.sub) {
      parts.push(r.sub);
    } else if (r.sub && r.kind !== 'do') {
      parts.push(r.sub);
    }
    if (r.km != null && r.km >= 1 && r.kind !== 'do' && r.kind !== 'event') parts.push(t('days.kmAway', { n: Math.round(r.km) }));
    return parts.join(', ');
  };

  const ideaCard = (r) => {
    const day = onDay(r);
    return (
      <li key={r.key} className="tdo-idea">
        <Card
          layout="tile"
          wrap
          media={<HeroImage url={r.photo} city={r.name} iso2={dest?.iso2} className="tdo-idea-img" ratio={[4, 3]} maxWidth={480} />}
          title={r.name}
          meta={(
            <>
              {metaOf(r) && <span className="tdo-idea-meta">{metaOf(r)}</span>}
              {r.desc && <span className="tdo-idea-desc">{r.desc}</span>}
            </>
          )}
          rating={r.rating?.score != null ? <ScoreChip rating={r.rating} /> : null}
          actions={(
            <>
              <IconButton
                label={kept.has(r.key) ? t('days.unkeep', { name: r.name }) : t('days.keep', { name: r.name })}
                pressed={kept.has(r.key)}
                onClick={() => keep(r)}
              >
                <BookmarkIcon size={18} />
              </IconButton>
              <Button
                variant={day >= 0 ? 'secondary' : 'quiet'}
                size="sm"
                iconStart={day >= 0 ? <CheckIcon size={14} /> : <PlusIcon size={14} />}
                onClick={() => setPicking(r)}
              >
                {day >= 0 ? t('days.onDay', { n: dayNumberOf(planDays, si, day) }) : t('days.addToDay')}
              </Button>
            </>
          )}
        />
      </li>
    );
  };

  return (
    <div className={`tdo${running ? ' is-running' : ''}`}>
      {/* Judgement plan B (All days in the day's family): the trip's strip
          with its towns leads, a day disc opens that day; then the name and
          one quiet line. The trip's name is the head's. */}
      <DayStrip
        stopDetails={stops}
        tripStart={stops[0]?.arrive_date || ''}
        chosen={0}
        home={false}
        onDay={(d) => onOpenDay(d.n - 1)}
      />
      <header className="tdo-head">
        <div className="tdo-head-txt">
          <h1 className="tdo-title"><StrokeText text={t('days.title')} /></h1>
          <p className="tdo-sub"><span className="sr-only">{tripName ? `${tripName}, ` : ''}</span>{[range, t('days.headSub', { n: planDays.length, planned: plannedN })].filter(Boolean).join(', ')}</p>
        </div>
      </header>

      <section className="tdo-days" aria-labelledby="tdo-days-h">
        <h2 className="sr-only" id="tdo-days-h">{t('days.yourDays')}</h2>
        <ol className="tdo-daylist">
          {dayCards.map((d) => (
            <li key={d.k} className={`tdo-dayrow${d.state ? ` is-${d.state}` : ''}`} style={{ '--i': d.k }}>
              <Button variant="quiet" className="tdo-day" haptic="tick" onClick={() => onOpenDay(d.k)} iconEnd={<ChevronRightIcon size={18} className="pf-ico" />}>
                <span className="tdo-dn" aria-hidden="true">{d.k + 1}</span>
                <span className="tdo-day-text">
                  <span className="tdo-day-when">
                    <span className="sr-only">{`${t('itin.dayN', { n: d.k + 1 })}, `}</span>
                    {[d.city, d.iso ? fmtDate(d.iso, true) : ''].filter(Boolean).join(', ')}
                  </span>
                  <span className={`tdo-day-n${d.n || d.names.length ? '' : ' is-empty'}`}>{lineOf(d)}</span>
                </span>
                {d.state === 'work' ? (
                  <span className="tdo-day-skel" aria-hidden="true" />
                ) : d.photos.length > 0 && (
                  <span className="tdo-day-photos" aria-hidden="true">
                    {d.photos.map((u) => <img key={u} src={u} alt="" loading="lazy" />)}
                  </span>
                )}
              </Button>
            </li>
          ))}
        </ol>
      </section>

      <OwnIdeas store={store} dayPlan={planDays.map((d, k) => ({ dayNum: k + 1, stop: stops[d.si] }))} />

      <section className="tdo-ideas" aria-labelledby="tdo-ideas-h">
        <h2 className="tdo-h2" id="tdo-ideas-h">{t('days.ideasFor', { city: cityLabel(dest?.city || '') })}</h2>
        {stops.length > 1 && (
          <ChipGroup label={t('days.whichStop')} className="tdo-stops">
            {stops.map((s, i) => (
              <Chip key={`${s.destination_id}-${i}`} kind="choice" selected={i === si} onClick={() => setSi(i)}>
                {cityLabel(s.dest?.city || '')}
              </Chip>
            ))}
          </ChipGroup>
        )}

        {keptRows.length > 0 && (
          <div className="tdo-kept">
            <h3 className="tdo-h3">{t('days.kept', { n: keptRows.length })}</h3>
            <ul className="tdo-kept-list">
              {keptRows.map((r) => {
                const day = onDay(r);
                return (
                  <li key={r.key}>
                    <span className="tdo-kept-name">{r.name}</span>
                    <Button variant="quiet" size="sm" onClick={() => setPicking(r)}>
                      {day >= 0 ? t('days.onDay', { n: dayNumberOf(planDays, si, day) }) : t('days.addToDay')}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {!sections && <div className="tdo-loading" aria-busy="true"><span className="sr-only">{t('ready.loading')}</span></div>}
        {sections && sections.map((s) => (
          <div key={s.key} className={`tdo-section${s.empty ? ' is-empty' : ''}`}>
            <h3 className="tdo-h3">{t(`days.sec.${s.key}`)}</h3>
            {s.empty ? (
              <NotYet line as="p" className="tdo-notyet" />
            ) : (
              <ul className="tdo-rail">{s.rows.map(ideaCard)}</ul>
            )}
          </div>
        ))}
      </section>

      {/* K1, reel tabs v2 (checkpoint D2+D3, All days): "Fill all empty days"
          pinned at the foot, the same onFillEmpty the head's button ran. */}
      {onFillEmpty && emptyN > 0 && !running && (
        <div className="tdo-foot">
          <Button variant="primary" go data-foot="main" haptic="confirm" className="tdo-fill-all" iconStart={<HouseIcon.fillDays size={22} />} onClick={onFillEmpty}>
            {t(emptyN === 1 ? 'days.fillEmptyOne' : 'days.fillEmpty', { n: emptyN })}
          </Button>
        </div>
      )}

      {picking && (
        <DayPickSheet
          row={picking}
          days={planDays.map((d, k) => ({ ...d, k })).filter((d) => d.si === si)}
          stop={stop}
          current={onDay(picking)}
          onClose={() => setPicking(null)}
          onPick={(di) => put(picking, di)}
        />
      )}
    </div>
  );
}

/** The trip-wide day number of day `di` of stop `si`. */
function dayNumberOf(planDays, si, di) {
  const k = planDays.findIndex((d) => d.si === si && d.di === di);
  return k + 1;
}

/** Which day? A sheet of the stop's days (Wanderlog's add to a day). */
function DayPickSheet({ row, days, stop, current, onClose, onPick }) {
  const { t } = useI18n();
  const [di, setDi] = useState(current >= 0 ? current : (days[0]?.di ?? 0));
  const options = days.map((d) => ({
    value: String(d.di),
    icon: 'CalendarIcon',
    label: t('itin.dayN', { n: d.k + 1 }),
    sub: stop?.arrive_date ? fmtDate(addDays(stop.arrive_date, d.di), true) : '',
  }));
  return (
    <SheetShell title={t('days.pickDay', { name: row.name })} onClose={onClose} className="tdo-pick">
      <ChoiceRows label={t('days.pickDay', { name: row.name })} options={options} value={[String(di)]} onPick={(v) => setDi(Number(v))} />
      <div className="pf-foot">
        <Button variant="primary" block onClick={() => onPick(di)}>{current === di ? t('days.keepHere') : t('days.putHere')}</Button>
      </div>
    </SheetShell>
  );
}

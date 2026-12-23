import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useBcp47, useMonths, whenText } from './flowHooks.js';
import { formatMoney } from '../../lib/money.js';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { normalizeTaste } from '../../lib/taste.js';
import { likePhotos } from './guidePhotos.js';
import { syncParty, syncWhen } from './appSync.js';
import { QUESTIONS, toggleValue } from './questions.js';
import { useI18n } from '../../i18n/index.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { FromPanel, fromName, fromPoint } from '../../components/FromPicker.jsx';
import { StartStep } from '../../browse/settings/StartStep.jsx';
import { useSettingsModel } from '../../browse/settings/settingsModel.js';
import { startAsFrom } from '../../browse/settings/startModel.js';
import { countryCodeOf } from './home/fromLabel.js';
import { kmBetween } from '../../lib/search/places.js';
import { countryName } from '../../lib/countryName.js';
import { AirportReach } from '../../components/AirportReach.jsx';
import { airportsNear, originsWithin, DEFAULT_REACH } from '../../lib/airportReach.js';
import { nearestOrigin } from '../../lib/origins.js';
import { noFlying } from './flowGraph.js';
import { DateField } from '../../components/DateField.jsx';
import { RangeCalendar } from '../../browse/settings/RangeCalendar.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { FriendsInWindow } from '../../together/signals.jsx';
import { Stepper } from '../../components/FilterControls.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import {
  Button, Chip, ChipGroup, ChoiceRows, Field, IconButton, Segmented, Switch,
} from '../../components/ui/index.js';
import {
  CheckIcon, CloseIcon, PlusIcon,
} from '../../components/Icons.jsx';
import * as AllIcons from '../../components/Icons.jsx';
import SLOTS from '../../../config/slots.json' with { type: 'json' };
import { LifestyleStep } from './LifestyleStep.jsx';
import { StayTypes } from './StayTypes.jsx';
import { VisibilityChoice } from './VisibilityChoice.jsx';
import { PartyEditor } from '../PartyEditor.jsx';
import { StepFoot } from './PlanStage.jsx';
import { R2Tiles } from './R2Tiles.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { rangeText } from './ticket/ticketText.js';
import { useTownName } from './ticket/useTownName.js';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { useWhereabouts } from '../../lib/useWhereabouts.js';
import { answer, markAnswered, normalizeSettings, withPartyKind, PARTY_KINDS, WAYS } from './tripSettings.js';
import { MAX_TRIP_NIGHTS, addDaysUTC, nightsBetween, windowFromStart } from '../../lib/tripDates.js';

/*
 * The setup questions that need their own controls (T655), and the Create
 * trip screen. Each question writes the trip settings AND the app-wide value
 * it shares with Explore (people, dates, From, the Lifestyle), so the price a
 * place shows on Explore and in the planner is always the same figure.
 *
 * Each question gets { settings, commit }: commit(nextSettings) stores the
 * answer and moves on. QuestionScreen.jsx maps the question ids to them.
 */

// T815: the trip's date rules live in lib/tripDates.js, shared with the
// wizard's When and the trip settings (the local-noon addDaysISO here was a
// day early east of UTC+12, and the wizard allowed 21 nights to this 60).
const MAX_NIGHTS = MAX_TRIP_NIGHTS;
const addDaysISO = addDaysUTC;
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The step's foot (PlanStage StepFoot): the flow names the button, a sheet says Save. */
function Foot({ onContinue, disabled = false, label }) {
  return <StepFoot onGo={onContinue} disabled={disabled} label={label} />;
}

// ---- Who is going ----

const KIND_ICONS = { solo: 'whoSolo', couple: 'whoCouple', friends: 'whoFriends', family: 'whoFamily', group: 'whoGroup' };

/** The Who rows' options (T764: shared with the taste profile's first question). */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function partyKindOptions(t) {
  // K1 step D (the flow comp): each answer says, in a line, what it means for the traveller.
  return Object.keys(PARTY_KINDS).map((k) => ({ value: k, icon: KIND_ICONS[k], label: t(`pf.who.${k}`), sub: t(`pf.who.${k}Sub`) }));
}

export function WhoScreen({ settings, commit, doneLabel, store = null }) {
  const { t } = useI18n();
  const app = useSettings();
  const [s, setS] = useState(settings);
  // Round 2 (final-02): the child-price rule waits behind one question.
  const [rule, setRule] = useState(false);
  const p = s.party;
  const setParty = (patch) => setS((cur) => normalizeSettings({ ...cur, party: { ...cur.party, ...patch } }));
  const go = () => {
    syncParty(app, p);
    commit(answer(s, 'who', {}));
  };
  // K1 (reel tabs v2, checkpoint D1): the travel style is chosen in the
  // Style Studio through the Style tab, for this trip (tripStyleDoor); a
  // pick there re-seeds the trip, party included, so this screen starts
  // again from the trip's settings when the style changes under it.
  useEffect(() => { setS(settings); }, [settings.style]); // eslint-disable-line react-hooks/exhaustive-deps -- only a style change resets the screen
  // Round 2: the party is kept as it changes, so the ticket and the main
  // button ("Volgende: Leeftijden" once children come) follow at once.
  const firstParty = useRef(true);
  useEffect(() => {
    if (firstParty.current) { firstParty.current = false; return; }
    if (!doneLabel && store) store(normalizeSettings({ ...settings, party: s.party }));
  }, [s.party]); // eslint-disable-line react-hooks/exhaustive-deps -- store each change of the party only
  return (
    <>
      {/* Round 2 (comp v4 final-02): five tiles, the larger group across the
          row; in a sheet the five discs on a drawn line, as before. */}
      {doneLabel ? (
        <ChoiceRows
          className="pf-who-discs"
          label={t('pf.q.who')}
          options={partyKindOptions(t)}
          value={[p.kind]}
          onPick={(k) => setS((cur) => withPartyKind(cur, k))}
        />
      ) : (
        <R2Tiles
          label={t('pf.q.who')}
          options={partyKindOptions(t).map((o) => ({ ...o, sub: '' }))}
          value={[p.kind]}
          wide={['group']}
          onPick={(k) => setS((cur) => withPartyKind(cur, k))}
        />
      )}
      <div className={`pf-group${doneLabel ? '' : ' r2-card r2-party'}`}>
        {/* Decision 3: no age is filled in for a child; the Ages step (or
            the trip settings) asks each one, so no price rests on a guess. */}
        <PartyEditor
          value={{ adults: p.adults, children: p.kids, babies: p.babies }}
          onChange={({ adults, children, babies }) => setParty({ adults, kids: children, babies, kidAges: p.kidAges.slice(0, children) })}
        />
        <Switch
          label={t('pf.who.slow')}
          hint={t('pf.who.slowHint')}
          checked={p.slowWalkers}
          onChange={(v) => setParty({ slowWalkers: v })}
        />
      </div>
      {!doneLabel && (p.kids > 0 || p.babies > 0) && (
        <div className="r2-rule">
          <Pressable className="r2-info" haptic="tick" aria-expanded={rule} onClick={() => setRule((v) => !v)}>
            <HouseIcon.note size={16} />{t('pf.r2.howKids')}
          </Pressable>
          {rule && <p className="r2-rule-text">{t('plan.childRule')}</p>}
        </div>
      )}
      <Foot onContinue={go} label={doneLabel} />
    </>
  );
}

/**
 * The children's ages alone (G12 §12): a travel style knows how many
 * children come, never how old they are, and a child's age prices the bed
 * and the ticket, so it is asked even when the style holds Who.
 */
export function AgesScreen({ settings, commit, doneLabel }) {
  const { t } = useI18n();
  const p = settings.party;
  // Decision 3 (checkpoint D1): nothing is filled in; the button waits until every age is chosen.
  const [ages, setAges] = useState(() => Array.from({ length: p.kids }, (_, i) => p.kidAges[i] ?? ''));
  const ready = ages.every((a) => a !== '');
  return (
    <>
      {/* Round 2 (comp v4 final-03): a row of ages per child, slid with the
          thumb, the chosen one large; the app's range (3 to 11, babies have
          their own count on Who). */}
      <div className="r2-ages">
        {ages.map((a, i) => (
          <AgeRow key={i} n={i + 1} value={a} onPick={(v) => setAges((cur) => cur.map((x, k) => (k === i ? v : x)))} t={t} />
        ))}
      </div>
      <Foot
        onContinue={() => commit(markAnswered(normalizeSettings({ ...settings, party: { ...p, kidAges: ages } }), 'ages'))}
        disabled={!ready}
        label={doneLabel}
      />
    </>
  );
}

/** The ages a child may have here (babies are counted apart on Who). */
const KID_AGES = Array.from({ length: 9 }, (_, k) => k + 3);

/** One child's ages as a row of discs to slide; the chosen one scrolls to the middle. */
function AgeRow({ n, value, onPick, t }) {
  const rowRef = useRef(null);
  useEffect(() => {
    // The row's own scroll only: scrollIntoView would move the page sideways too.
    const row = rowRef.current;
    const el = row?.querySelector('[aria-checked="true"]');
    if (row && el) row.scrollLeft = el.offsetLeft - row.clientWidth / 2 + el.offsetWidth / 2;
  }, [value]);
  const id = `r2-age-${n}`;
  return (
    <div className="r2-kid">
      <div className="r2-kid-k">
        <b id={id}>{t('pf.who.ageOf', { n })}</b>
        <span className={`r2-kid-v${value === '' ? ' is-open' : ''}`} aria-hidden="true">{value === '' ? t('pf.ages.choose') : t('pf.who.age', { n: value })}</span>
      </div>
      <div className="r2-ruler" role="radiogroup" aria-labelledby={id} ref={rowRef}>
        {KID_AGES.map((a) => (
          <Pressable key={a} role="radio" aria-checked={value === a} aria-label={t('pf.who.age', { n: a })} haptic="tick"
            className="r2-age" onClick={() => onPick(a)}>{a}</Pressable>
        ))}
      </div>
    </div>
  );
}

// ---- Where you sleep and how you spend ----

/** The named places' countries (iso2), for a stay's typical night (T862). */
/** The whole Lifestyle (T750: where you sleep, how you spend and the
 *  counts). They are app-wide choices, so there is nothing to keep here but
 *  "answered". */
export function SleepScreen({ settings, commit, doneLabel }) {
  return (
    <>
      <LifestyleStep />
      <Foot onContinue={() => commit(markAnswered(settings, 'sleep'))} label={doneLabel} />
    </>
  );
}

/** Where to sleep alone (T862, row T858-b): the stay types, from Tell
 *  Viantra's stay chip. It answers the same question as the whole Lifestyle. */
export function StayScreen({ settings, commit, doneLabel }) {
  return (
    <>
      <StayTypes />
      <Foot onContinue={() => commit(markAnswered(settings, 'sleep'))} label={doneLabel} />
    </>
  );
}

// ---- When ----

export function WhenScreen({ settings, commit, doneLabel, store = null }) {
  const { t } = useI18n();
  const app = useSettings();
  const months = useMonths();
  const bcp47 = useBcp47();
  const [w, setW] = useState(settings.when);
  // After the first tap of a range the calendar waits for the day back.
  const [half, setHalf] = useState(false);
  const set = (patch) => setW((cur) => ({ ...cur, ...patch }));
  const min = app?.dateBounds?.min || todayISO();
  const max = app?.dateBounds?.max;
  const short = (iso) => new Intl.DateTimeFormat(bcp47, { day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`));

  // K1 (checkpoint D1): one range calendar in place of Start, End and a
  // date field. The rules are the old pickDate's: the first tap is the day
  // out and the end keeps the trip's length inside the last day that may be
  // planned (T815), so the button never goes grey on a half range; the
  // second tap, a later day, is the day back.
  const pickRange = (r) => {
    if (r.complete && r.start && r.end) {
      set({ start: r.start, end: r.end, nights: nightsBetween(r.start, r.end) });
      setHalf(false);
      return;
    }
    if (!r.start) return;
    set(windowFromStart(r.start, nightsBetween(w.start, w.end) || w.nights || 7, max));
    setHalf(true);
  };
  const tile = (mode, icon) => {
    // Round 2 (comp final-04): the flow's tiles carry the comp's short words.
    const brief = doneLabel ? t(`pf.when.${mode}Short`) : t(`pf.r2.when.${mode}`);
    const full = t(`pf.when.${mode}`);
    return { value: mode, icon, label: brief, aria: full === brief ? undefined : `${brief}, ${full}` };
  };
  const ready = w.mode !== 'exact' || (w.start && w.end);
  // Round 2 (bug 16): a pick is kept at once, so Back keeps it too.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!doneLabel && store) store(normalizeSettings({ ...settings, when: { ...w, mode: w.mode === 'months' && !w.months.length ? 'any' : w.mode } }));
  }, [w]); // eslint-disable-line react-hooks/exhaustive-deps -- store each change of the answer only
  const go = () => {
    const when = { ...w, mode: w.mode === 'months' && !w.months.length ? 'any' : w.mode };
    // The app-wide When follows, so Explore prices the same days.
    syncWhen(app, when);
    commit(answer(settings, 'when', { when }));
  };

  return (
    <>
      {/* Four tiles in one row: a short word each, the full answer as the
          tile's name and as one line under the row. */}
      {doneLabel ? (
        <ChoiceRows
          className="pf-when-tiles"
          label={t('pf.q.when')}
          options={[tile('exact', 'whenDates'), tile('months', 'whenMonths'), tile('any', 'whenAny'), tile('unsure', 'whenUnsure')]}
          value={[w.mode]}
          onPick={(mode) => set({ mode })}
        />
      ) : (
        <R2Tiles
          cols={4}
          className="r2-modes"
          label={t('pf.q.when')}
          options={[tile('exact', 'calendar'), tile('months', 'whenMonths'), tile('any', 'euro'), tile('unsure', 'whenUnsure')]}
          value={[w.mode]}
          onPick={(mode) => set({ mode })}
        />
      )}
      {/* Round 2 (final-04): the picked range large, its nights in a pill (bug 19: "1 tot 6 mei"). */}
      {!doneLabel && w.mode === 'exact' && w.start && w.end && (
        <p className="r2-sum" role="status">
          <b>{rangeText(w.start, w.end, { t, locale: bcp47 })}</b>
          <span>{t('pf.nightsN', { n: nightsBetween(w.start, w.end) })}</span>
        </p>
      )}
      {/* The chosen tile already says "Set dates" and the months carry their
          own label: the line under the row is for the two answers that say
          more than their tile. */}
      {w.mode !== 'exact' && w.mode !== 'months' && <p className="pf-when-full">{t(`pf.when.${w.mode}`)}{w.mode === 'any' ? `. ${t('pf.when.anySub')}` : ''}</p>}
      {w.mode === 'exact' && (
        <div className="pf-group pf-when-cal">
          {/* The chosen days head the calendar (the approved picture). */}
          {doneLabel && w.start && w.end && (
            <p className="pf-when-range" role="status">
              {t('pf.when.range', { a: short(w.start), b: short(w.end), n: nightsBetween(w.start, w.end) })}
            </p>
          )}
          <RangeCalendar start={w.start || ''} end={half ? '' : w.end || ''} min={min} max={max || ''} onPick={pickRange} />
          {/* T929: a friend's shown plan in these days, one line. */}
          <FriendsInWindow start={w.start || null} end={w.end || null} />
        </div>
      )}
      {w.mode === 'months' && (
        <div className="pf-group pf-months">
          <p className="pf-label" id="pf-months-label">{t('pf.when.monthsLabel')}</p>
          <div className="pf-chips" role="group" aria-labelledby="pf-months-label">
            {months.map(({ m, label }) => (
              <Chip
                key={m}
                kind="filter"
                selected={w.months.includes(m)}
                onClick={() => set({ months: w.months.includes(m) ? w.months.filter((x) => x !== m) : [...w.months, m] })}
              >
                {label}
              </Chip>
            ))}
          </div>
        </div>
      )}
      {w.mode !== 'exact' && (
        <div className="pf-group pf-line">
          <span className="pf-line-label">{t('pf.when.nights')}</span>
          <Stepper
            value={w.nights}
            min={1}
            max={MAX_NIGHTS}
            onChange={(n) => set({ nights: n })}
            ariaLabel={t('pf.when.nightsAria', { n: w.nights })}
            decLabel={t('trip.fewer')}
            incLabel={t('trip.more')}
          />
        </div>
      )}
      {/* T1123 (G4, row T1103-h): a grey Continue says why it waits. */}
      {!ready && <p className="sr-only" role="status">{t('pf.when.needDates')}</p>}
      <Foot onContinue={go} disabled={!ready} label={doneLabel} />
    </>
  );
}

// ---- Where from ----

/**
 * "Where do you leave from?" (K1 Plan round 1, owner note 73: one editor for
 * the departure): the Settings sheet's own start step (StartStep), so the
 * pill on Plan home and this question are one UI for one value. A pick is
 * the app's start at once, as on the pill; Continue stores it on the trip.
 * Opened again with nothing changed, the trip keeps the From it had.
 */
export function FromScreen({ settings, commit, doneLabel }) {
  const { t, lang } = useI18n();
  const app = useSettings();
  const model = useSettingsModel();
  const [touched, setTouched] = useState(false);
  const fromApp = startAsFrom(model.m, fromPoint(app), (iso) => countryName(iso));
  const pt = touched || !settings.from ? fromApp : settings.from;
  const go = () => commit(answer(settings, 'from', { from: pt }));
  // Round 2 (bug 12, comp final-05): the start as it stands, ticked on top,
  // in the reader's language, before any search.
  const ptName = useTownName(pt?.name || '', pt?.lat, pt?.lng ?? pt?.lon, lang);
  const where = useWhereabouts();
  // Round 2 (comp final-05): "In de buurt", the catalogue's towns nearest the start.
  // The towns Viantra prices from (the origins' cities), not every catalogue place.
  const origins = app?.data?.meta?.origins;
  const near = useMemo(() => nearStarts(originTowns(origins), pt), [origins, pt?.lat, pt?.lng]); // eslint-disable-line react-hooks/exhaustive-deps -- the point's place is what counts
  const iso = String(pt?.countryCode || (pt?.name === where.name ? where.iso2 : '') || '').toUpperCase();
  const nowRow = !doneLabel && pt?.name ? (
        <p className="r2-from-now" aria-current="true">
          {iso ? <span className="r2-from-flag" aria-hidden="true"><CountryFlag country={iso} size={22} /></span> : <HouseIcon.pin size={20} />}
          <span className="r2-from-name"><b>{ptName}</b>{iso && countryName(iso) !== ptName && <small>{countryName(iso)}</small>}</span>
          <span className="r2-from-tick" aria-hidden="true"><HouseIcon.check size={16} /></span>
          <span className="sr-only">{t('pf.r2.fromNow')}</span>
        </p>
      ) : null;
  return (
    <>
      <div className="pf-from">
        <StartStep model={model} onChange={() => setTouched(true)} afterSearch={nowRow}
          afterHere={!doneLabel && near.length ? (
            <>
              <p className="r2-lbl" id="r2-near-l">{t('pf.r2.nearby')}</p>
              <ul className="r2-near" aria-labelledby="r2-near-l">
                {near.map((town) => (
                  <li key={town.id}><NearRow town={town} lang={lang} onPick={() => { model.start.setPlace(town); setTouched(true); }} /></li>
                ))}
              </ul>
            </>
          ) : null} />
      </div>
      <Foot onContinue={go} disabled={!pt} label={doneLabel} />
    </>
  );
}

/** The origins' cities as start rows ({ id, name, lat, lon, iso2 }), one row a city. */
function originTowns(origins) {
  const seen = new Set();
  const out = [];
  for (const [code, o] of Object.entries(origins || {})) {
    const name = o?.city || o?.name;
    if (!name || !Number.isFinite(o.lat) || seen.has(name)) continue;
    seen.add(name);
    out.push({ id: code, name, lat: o.lat, lon: o.lon, iso2: countryCodeOf(o.country || '') || null, country: o.country || '' });
  }
  return out;
}

/** The start towns nearest a start, the start itself left out: at most three, within reach of a drive. */
const NEAR_MAX_KM = 160;
const NEAR_MIN_KM = 20;
function nearStarts(towns, pt) {
  if (!pt || !Number.isFinite(pt.lat)) return [];
  const lon = pt.lng ?? pt.lon;
  return towns
    .map((x) => ({ x, km: kmBetween(pt.lat, lon, x.lat, x.lon) }))
    // The start's own town (its airport may stand 15 km out) is not "nearby".
    .filter((r) => r.km > NEAR_MIN_KM && r.km < NEAR_MAX_KM && r.x.name.toLowerCase() !== String(pt.name || '').toLowerCase())
    .sort((a, b) => a.km - b.km)
    .slice(0, 3)
    .map((r) => r.x);
}

/** One nearby start: its flag, its name in the reader's language, the chevron. */
function NearRow({ town, lang, onPick }) {
  const name = useTownName(town.name, town.lat, town.lon, lang);
  return (
    <Pressable className="r2-near-row" haptic="tick" onClick={onPick}>
      <span className="r2-from-flag" aria-hidden="true">{town.iso2 ? <CountryFlag country={town.iso2} size={22} /> : <HouseIcon.pin size={18} />}</span>
      <span className="r2-near-name">{name}</span>
      <HouseIcon.next size={16} aria-hidden="true" />
    </Pressable>
  );
}

// ---- How they get there, and the airports in reach (T860) ----

const WAY_ROW_ICONS = { any: 'wayAny', plane: 'wayFly', train: 'wayTrain', car: 'wayCar' };

/** The way there the app holds, as one of the question's four answers (a coach is the train's row). */
function wayOfMode(mode) {
  if (mode === 'bus') return 'train';
  return WAYS.includes(mode) ? mode : 'any';
}

/** "How do you want to get there?": Any way, Fly, Train or Car. It is the
 *  app's own way of travel (choices.transport_mode), so Explore's prices
 *  follow; the trip keeps the answer to know whether to ask for airports. */
export function WayScreen({ settings, commit, doneLabel }) {
  const { t } = useI18n();
  const app = useSettings();
  const [picked, setPicked] = useState(() => settings.way || wayOfMode(app?.transportMode));
  const go = () => {
    // A coach said in the words stays a coach while the row is the train's.
    const keep = picked === 'train' && app?.transportMode === 'bus';
    // The way there of this trip holds the travel style (rule 1).
    if (!keep) { app?.travelStyles?.hold?.(); app?.setTransportMode?.(picked); }
    commit(answer(settings, 'way', { way: picked }));
  };
  return (
    <>
      {doneLabel ? (
        <ChoiceRows
          label={t('pf.q.way')}
          options={WAYS.map((w) => ({ value: w, icon: WAY_ROW_ICONS[w], label: t(`pf.way.${w}`) }))}
          value={[picked]}
          onPick={setPicked}
        />
      ) : (
        <R2Tiles
          label={t('pf.q.way')}
          options={WAYS.map((w) => ({ value: w, icon: WAY_ROW_ICONS[w], label: t(`pf.way.${w}`) }))}
          value={[picked]}
          onPick={setPicked}
        />
      )}
      <Foot onContinue={go} label={doneLabel} />
    </>
  );
}

/** "How far would you go to an airport?": a reach in hours or picked
 *  airports, from the town the traveller leaves from. Stored app-wide
 *  (choices.origins), shared with the settings line's From. */
export function AirportsScreen({ settings, commit, doneLabel }) {
  const { t } = useI18n();
  const app = useSettings();
  const point = settings.from ? { lat: settings.from.lat, lon: settings.from.lng } : fromPoint(app);
  const meta = app?.data?.meta;
  // The start the drives are measured from, the Where from answer (owner,
  // plan flow walk): the times below change with it.
  const fromLabel = settings.from?.name || fromName(app);
  // A country picked without a town stands for a town near its capital:
  // say which, so "0 min by car" to that town's airport reads right.
  const origins = meta?.origins || {};
  const isCountry = !!fromLabel && Object.values(origins).some((o) => o.country === fromLabel);
  const viaCode = isCountry ? nearestOrigin(app?.data, point) : null;
  const via = viaCode ? (origins[viaCode].city || origins[viaCode].name) : '';
  const covered = app?.sweptOrigins || null;
  const [hours, setHours] = useState(() => app?.airportHours || null);
  const [codes, setCodes] = useState(() => (app?.airportHours ? app.airports || [] : []));
  const go = () => {
    const h = hours || DEFAULT_REACH;
    const ticked = hours ? codes : originsWithin(airportsNear(meta, point, { covered }), h);
    app?.setAirports?.(ticked, h);
    commit(markAnswered(settings, 'airports'));
  };
  return (
    <>
      {fromLabel && (
        <p className="pf-reach-from">
          <AllIcons.MapPinIcon size={16} />
          <span>
            {t('pf.chip.from', { town: fromLabel })}
            {via && <span className="pf-reach-via">, {t('pf.reach.via', { town: via })}</span>}
          </span>
        </p>
      )}
      <AirportReach
        meta={meta}
        point={point}
        covered={covered}
        hours={hours}
        codes={codes}
        onChange={(c, h) => { setCodes(c); setHours(h); }}
        split
        // Decision 7: airports are the app's own, so no switch: a plain line.
        note={t('pf.airports.allNote')}
      />
      <Foot onContinue={go} label={doneLabel} />
    </>
  );
}

// ---- On a trip now (T675): where you are, until when ----

/** The town the traveller is in, by the same search as Where from. */
export function NowWhereScreen({ settings, commit, doneLabel }) {
  const app = useSettings();
  const [picked, setPicked] = useState(settings.now);
  const current = picked ? { name: picked.name, lat: picked.lat, lon: picked.lng } : null;
  return (
    <>
      <div className="pf-from">
        <FromPanel
          data={app?.data}
          current={current}
          autoFocus={false}
          onPick={(pt) => setPicked({ name: pt.name, lat: pt.lat, lng: pt.lon, countryCode: pt.iso2 || '' })}
        />
      </div>
      <Foot onContinue={() => commit(answer(settings, 'nowWhere', { now: picked }))} disabled={!picked} label={doneLabel} />
    </>
  );
}

/** The day the traveller goes home; the trip runs from today to it. */
export function NowUntilScreen({ settings, commit, doneLabel }) {
  const { t } = useI18n();
  const app = useSettings();
  const today = todayISO();
  const [end, setEnd] = useState(settings.when.end > today ? settings.when.end : '');
  const nights = nightsBetween(today, end);
  const go = () => {
    const when = { mode: 'exact', start: today, end, months: [], nights };
    syncWhen(app, when);
    commit(markAnswered(answer(settings, 'nowUntil', { when }), 'when'));
  };
  return (
    <>
      {/* The When step's calendar look (pf-when-cal); one day, so DateField stays. */}
      <div className="pf-group pf-when-cal pf-until">
        <DateField
          inline
          value={end}
          rangeStart={today}
          rangeEnd={end || null}
          min={addDaysISO(today, 1)}
          max={app?.dateBounds?.max}
          onChange={setEnd}
        />
      </div>
      {nights > 0 && (
        <div className="pf-group pf-line">
          <span className="pf-line-label">{t('pf.when.nights')}</span>
          <strong>{nights}</strong>
        </div>
      )}
      <Foot onContinue={go} disabled={!nights} label={doneLabel} />
    </>
  );
}

// ---- What you're up for: photo tiles (after GetYourGuide's rails) ----

/** Up to three kinds of trip, each a real catalogue photograph with its name
 *  under it (never on it). Selected is the brown edge and a tick. T764: the
 *  tiles are LikeTiles, shared with the taste profile's "What do you go for". */
export function LikeTiles({ picked, onToggle }) {
  const { t } = useI18n();
  const ctx = useFirstRun();
  const q = QUESTIONS['g:likes'];
  const keys = q.options.map((o) => o.value);
  const photos = useMemo(() => likePhotos(ctx?.data?.destinations, keys), [ctx?.data?.destinations]); // eslint-disable-line react-hooks/exhaustive-deps -- keys are the fixed option list
  // The layer photographs carry an author and a licence; they are credited
  // in one line under the grid (carta-design: a credit is text, under the photo).
  const credits = Object.values(photos).filter((p) => p.by).map((p) => `${p.city}, ${p.by}, ${p.lic}`).join('; ');
  // Owner, plan flow walk: the line folds behind one small "Photo credits"
  // text button (the licences still need the credit where the photo shows).
  const [showCredits, setShowCredits] = useState(false);
  return (
    <>
      <div className="pf-likes" role="group" aria-label={t(q.titleKey)}>
        {q.options.map((o) => {
          const on = picked.includes(o.value);
          const ph = photos[o.value];
          return (
            <Button
              key={o.value}
              variant="quiet"
              className={`pf-like${on ? ' is-on' : ''}`}
              aria-pressed={on}
              data-like={o.value}
              onClick={() => onToggle(o.value)}
            >
              <span className="pf-like-media">
                <HeroImage url={ph?.url} city={ph?.city || t(o.labelKey)} iso2={ph?.iso2} className="pf-like-img" ratio={[1, 1]} maxWidth={320} />
                <span className={`pf-like-tick${on ? '' : ' is-ring'}`} aria-hidden="true">{on && <CheckIcon size={14} />}</span>
              </span>
              <span className="pf-like-name">{t(o.labelKey)}</span>
            </Button>
          );
        })}
      </div>
      {credits && (
        <div className="pf-credits">
          <Button variant="quiet" size="sm" className="pf-credits-btn" aria-expanded={showCredits} aria-controls="pf-credit-list"
            onClick={() => setShowCredits((v) => !v)}>
            {t('pf.likes.creditsBtn')}
          </Button>
          {showCredits && <p className="pf-credit" id="pf-credit-list">{t('pf.likes.credit', { list: credits })}</p>}
        </div>
      )}
    </>
  );
}

export function LikesScreen({ settings, commit, doneLabel }) {
  const q = QUESTIONS['g:likes'];
  const ctx = useFirstRun();
  // T766: a trip with no likes yet starts from the traveller's travel style.
  const [picked, setPicked] = useState(() => (settings.guide.likes.length
    ? settings.guide.likes : normalizeTaste(ctx?.choices?.taste).likes));
  return (
    <>
      <LikeTiles picked={picked} onToggle={(v) => setPicked((cur) => toggleValue(q, cur, v))} />
      <Foot
        disabled={!picked.length}
        label={doneLabel}
        onContinue={() => commit(answer(settings, 'g:likes', { guide: { ...settings.guide, likes: picked } }))}
      />
    </>
  );
}

// ---- Budget ----

// The quick amounts under the field (T753: the whole trip only).
// eslint-disable-next-line react-refresh/only-export-components -- shared with Plan home's typed sheet (K1)
export const TRIP_STEPS = [500, 800, 1200, 1800, 2500, 4000];
const BUDGET_MAX = 100000;

/**
 * The budget (T753): one figure for the whole trip, typed or taken from six
 * quick amounts. Owner, plan flow walk 2026-10-30 ("a family wants the
 * total, students per person"): with more than one traveller a Segmented
 * asks per person or the group's total first (a family starts on the total),
 * the quick amounts follow it, and one quiet line under the field gives the
 * other reading ("About {price} per person"). The settings keep both
 * (tripSettings budgetOfRaw).
 */
export function BudgetScreen({ settings, commit, doneLabel }) {
  const { t } = useI18n();
  const bcp47 = useBcp47();
  const start = settings.guide.budget;
  const people = Math.max(1, settings.party.adults + settings.party.kids);
  const answered = start.kind === 'total' && start.eur > 0;
  const [per, setPer] = useState(() => {
    if (people < 2) return 'person';
    if (answered) return start.per === 'group' ? 'group' : 'person';
    return settings.party.kids > 0 || settings.party.kind === 'family' ? 'group' : 'person';
  });
  const [eur, setEur] = useState(() => {
    if (!answered) return 0;
    if (per === 'group') return start.per === 'group' && start.groupEur ? start.groupEur : start.eur * people;
    return start.eur;
  });
  const group = per === 'group';
  // K1 (control audit P8): a ceiling or a guide, asked here now that Plan
  // home's budget pill is gone, so the ceiling is never out of reach.
  const [cap, setCap] = useState(start.mode === 'cap');
  const grouped = (n) => n.toLocaleString(bcp47);
  // The currency sign as the one money formatter writes it, not a literal.
  const sign = formatMoney(0).replace(/[\d\s.,]/g, '');
  // The quick amounts: a person's, or the same times the party (to 100).
  const steps = group ? TRIP_STEPS.map((n) => Math.round((n * people) / 100) * 100) : TRIP_STEPS;
  const max = group ? BUDGET_MAX * people : BUDGET_MAX;
  const switchPer = (next) => {
    if (next === per) return;
    // The figure carries over in the other reading, so nothing is lost.
    if (eur) setEur(next === 'group' ? eur * people : Math.round(eur / people));
    setPer(next);
  };
  const save = (n) => {
    const mode = cap ? 'cap' : 'soft';
    const budget = n && group
      ? { kind: 'total', per: 'group', mode, groupEur: n, eur: Math.round(n / people) }
      : { kind: 'total', per: 'person', mode, eur: n };
    commit(answer(settings, 'g:budget', { guide: { ...settings.guide, budget } }));
  };
  const onType = (e) => {
    const n = Number(String(e.target.value).replace(/\D/g, '')) || 0;
    setEur(Math.min(max, n));
  };
  const other = eur > 0 && people > 1
    ? (group ? t('pf.budget.isPerson', { eur: formatMoney(Math.round(eur / people)) }) : t('pf.budget.isGroup', { eur: formatMoney(eur * people), n: people }))
    : '';
  return (
    <>
      <div className="pf-budget">
        <label className="sr-only" htmlFor="pf-budget-eur">{t('pf.budget.trip')}</label>
        <div className="pf-budget-field">
          <span className="pf-budget-cur" aria-hidden="true">{sign}</span>
          <input
            id="pf-budget-eur"
            className="pf-budget-input"
            inputMode="numeric"
            autoComplete="off"
            placeholder={grouped(group ? Math.round((1500 * people) / 100) * 100 : 1500)}
            value={eur ? grouped(eur) : ''}
            aria-describedby="pf-budget-other"
            onChange={onType}
            onKeyDown={(e) => { if (e.key === 'Enter' && eur) save(eur); }}
          />
        </div>
        <p className="pf-budget-other" id="pf-budget-other" aria-live="polite">{other}</p>
        {people > 1 && (
          <Segmented
            block
            label={t('pf.budget.trip')}
            className="pf-fill-seg pf-budget-per"
            value={per}
            onChange={switchPer}
            options={[
              { value: 'person', label: t('pf.budget.perPerson') },
              { value: 'group', label: t('pf.budget.perGroup', { n: people }) },
            ]}
          />
        )}
        <p className="pf-label pf-budget-quick" aria-hidden="true">{t('pf.budget.quick')}</p>
        <ChipGroup label={t('pf.budget.quick')} className="pf-budget-steps">
          {/* "No set budget" leads the quick amounts (the comp); the same save(0) as the old quiet button. */}
          {!doneLabel && <Chip kind="choice" selected={false} onClick={() => save(0)}>{t('pf.budget.none')}</Chip>}
          {steps.map((n) => (
            <Chip key={n} kind="choice" selected={eur === n} onClick={() => setEur(n)}>
              {formatMoney(n)}
            </Chip>
          ))}
        </ChipGroup>
        <div className="pf-group pf-budget-capbox">
          <Switch className="pf-budget-cap" label={t('pf.budget.cap')} hint={t('pf.budget.capHint')} checked={cap} onChange={setCap} />
        </div>
      </div>
      <StepFoot onGo={() => save(eur)} disabled={!eur} label={doneLabel} />
    </>
  );
}

// ---- What should Viantra pick (question 7, T796) ----

/** A row the traveller cannot change: where to go (always Viantra's) or a
 *  price line that is not measured yet. Drawn as a ChoiceRows row. */
function FixedPickRow({ icon, label, sub, tag, on }) {
  const Glyph = icon ? HouseIcon[icon] || AllIcons[icon] : null;
  return (
    <div className={`ui-crow pf-pick-fixed${on ? ' is-on' : ''}${sub ? ' has-sub' : ''}`} role="checkbox" aria-checked={on} aria-disabled="true">
      <span className="ui-crow-mark is-box" aria-hidden="true" />
      {Glyph && <span className="ui-crow-icon" aria-hidden="true"><Glyph size={22} /></span>}
      <span className="ui-crow-text">
        <span className="ui-crow-label">{label}</span>
        {sub && <span className="ui-crow-sub">{sub}</span>}
      </span>
      <Chip kind="status" className="pf-pick-tag">{tag}</Chip>
    </div>
  );
}

/**
 * Which price lines Viantra picks (T796). Every trip is priced in full either
 * way: a line left to the traveller still counts at its typical price. The
 * rows are config/slots.json's pickable slots; a slot not measured yet shows
 * "Not yet" and cannot be ticked, and where to go is always Viantra's.
 */
// The house glyph of each price line, by slot id (config/slots.json keeps
// its stock names for the screens that still draw them).
const PICK_ICONS = { where: 'pin', flight: 'wayFly', stay: 'bed', food: 'food', local: 'aroundTransit', activities: 'pickActivities' };

export function PickScreen({ settings, commit, doneLabel }) {
  const { t } = useI18n();
  // No flying (the train or the car): the flight row is not offered.
  const ground = noFlying(settings);
  const rows = SLOTS.slots.filter((r) => r.pickable && !(ground && r.id === 'flight')).sort((a, b) => a.order - b.order);
  const live = rows.filter((r) => r.status === 'live');
  const [pick, setPick] = useState(settings.guide.pick);
  const toggle = (id) => setPick((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const save = () => commit(answer(settings, 'g:pick', { guide: { ...settings.guide, pick: ground ? pick.filter((x) => x !== 'flight') : pick } }));
  return (
    <>
      <div className="pf-pick">
        <FixedPickRow icon={PICK_ICONS.where} label={t('tf.slot.where')} sub={t('tf.slot.whereSub')} tag={t('tf.pick.always')} on />
        <ChoiceRows
          label={t('pf.q.pick')}
          multi
          // Owner, plan flow walk: the price lines stand on their names
          // alone; only Where to go keeps its line.
          options={live.map((r) => ({ value: r.id, icon: PICK_ICONS[r.id] || r.icon, label: t(r.labelKey) }))}
          value={pick}
          onPick={toggle}
        />
        {rows.filter((r) => r.status === 'notYet').map((r) => (
          <FixedPickRow key={r.id} icon={PICK_ICONS[r.id] || r.icon} label={t(r.labelKey)} tag={t('tf.pick.notYet')} on={false} />
        ))}
      </div>
      <Foot onContinue={save} label={doneLabel} />
    </>
  );
}

// ---- Create trip (after the Polarsteps "new trip" screen) ----

/** The cover choices: the trip's own places first (where you are now, the
 *  places picked), then well rated places with a photograph, twelve in all.
 *  A Lisbon trip was offered a harbour, the Eiffel Tower and a castle
 *  (the Fable judge's shell item 14). */
function useCoverChoices(data, settings) {
  const ownKey = [settings?.now?.name || '', ...(settings?.places || []).map((p) => p?.id || '')].join('|');
  return useMemo(() => {
    const seen = new Set();
    const all = data?.destinations || {};
    const [nowName, ...ids] = ownKey.split('|');
    const here = nowName ? Object.values(all).find((d) => d?.image?.url && d.city && d.city.toLowerCase() === nowName.toLowerCase()) : null;
    const own = [here, ...ids.map((id) => all[id])].filter((d) => d?.image?.url && d.city);
    const rows = Object.values(data?.destinations || {})
      .filter((d) => d?.image?.url && d.city && (d.rating?.score || 0) >= 8.5)
      .sort((a, b) => (b.rating?.fame || 0) - (a.rating?.fame || 0));
    const out = [];
    for (const d of [...own, ...rows]) {
      if (seen.has(d.image.url) || seen.has(d.city)) continue;
      seen.add(d.image.url);
      seen.add(d.city);
      out.push({ url: d.image.url, city: d.city, iso2: d.iso2 });
      if (out.length >= 12) break;
    }
    return out;
  }, [data?.destinations, ownKey]);
}

/**
 * Create trip (K1, checkpoint D1, "On a trip: create"): the body of the last
 * question step. PlanFlow draws the step around it (the head with the back
 * disc and the cross, the count, the title "Give your trip a name.");
 * this draws the name field, the cover photos as a row of tiles, one cream
 * card with the dates and the travel buddies, who can see it, and the loud
 * pill "Create trip".
 *
 * Every control of the older "New trip" page is kept: the name (blank stays
 * blank), a cover from up to twelve (now in view, no button to open them),
 * the dates (one row, "Change" opens When, as each date cell did), the
 * buddies editor (the row opens it: names, Remove, a first-name field, Add),
 * who can see it, and Create trip.
 *
 * The pill's states are the save's own: a circle while it runs, the tick
 * once it is stored (the trip then opens), ink "Try again" with a line if
 * storing threw. Nothing waits for show.
 */
export function CreateScreen({ settings, save, onDone, onEditWhen }) {
  const { t } = useI18n();
  const app = useSettings();
  const months = useMonths();
  const bcp47 = useBcp47();
  const covers = useCoverChoices(app?.data, settings);
  const [name, setName] = useState(settings.trip.name);
  const [cover, setCover] = useState(settings.trip.cover);
  const [visibility, setVisibility] = useState(settings.trip.visibility);
  const [buddies, setBuddies] = useState(settings.trip.buddies);
  const [buddiesOpen, setBuddiesOpen] = useState(false);
  const [buddy, setBuddy] = useState('');
  // 'idle' | 'working' | 'done' | 'failed'
  const [state, setState] = useState('idle');
  const when = whenText(t, settings.when, months, bcp47);
  const datesLine = when.start && when.end
    ? t('pf.create.datesLine', { a: when.start, b: when.end })
    : when.start || t('pf.when.set');

  const create = () => {
    if (state === 'working') return;
    setState('working');
    // One frame so the circle is drawn before the store is written; the
    // result decides what the pill shows next.
    requestAnimationFrame(() => {
      try {
        const trip = {
          ...settings.trip,
          // Blank stays blank: the trip then goes by its route (the Plan home,
          // the summary) and only reads "My trip" where nothing else names it.
          name: name.trim(),
          cover,
          visibility,
          buddies,
          created: settings.trip.created || Date.now(),
        };
        save(normalizeSettings({ ...settings, trip }));
        setState('done');
        onDone();
      } catch {
        setState('failed');
      }
    });
  };
  const addBuddy = () => {
    const n = buddy.trim();
    if (!n) return;
    setBuddies((cur) => [...cur, n].slice(0, 19));
    setBuddy('');
  };

  return (
    <>
      <Field
        id="pf-trip-name"
        className="pf-create-name"
        label={t('pf.create.name')}
        hideLabel
        value={name}
        maxLength={80}
        placeholder={t('pf.create.name')}
        onChange={(e) => setName(e.target.value)}
      />

      {covers.length > 0 && (
        <>
          <p className="pf-label" id="pf-cover-label">{t('pf.create.cover')}</p>
          <div className="pf-covers" role="radiogroup" aria-labelledby="pf-cover-label">
            {covers.map((c) => (
              <Button
                key={c.url}
                variant="quiet"
                className={`pf-cover${cover === c.url ? ' is-on' : ''}`}
                role="radio"
                aria-checked={cover === c.url}
                aria-label={c.city}
                haptic="tick"
                onClick={() => setCover(c.url)}
              >
                <HeroImage url={c.url} city={c.city} iso2={c.iso2} className="pf-cover-img" ratio={[16, 10]} maxWidth={240} />
              </Button>
            ))}
          </div>
        </>
      )}

      <div className="pf-group pf-create-card">
        <Button variant="quiet" className="pf-create-line pf-dates-line" onClick={onEditWhen}>
          <span className="pf-create-text">
            <span className="pf-create-k">{t('pf.create.dates')}</span>
            <span className="pf-create-v">{datesLine}</span>
          </span>
          <span className="pf-create-end">{t('pf.create.change')}</span>
        </Button>
        <Button variant="quiet" className="pf-create-line pf-buddies-line" aria-expanded={buddiesOpen} onClick={() => setBuddiesOpen((v) => !v)}>
          <span className="pf-create-text">
            <span className="pf-create-k">{t('pf.create.buddies')}</span>
            {buddies.length > 0 && <span className="pf-create-v">{buddies.join(', ')}</span>}
          </span>
          <span className="pf-create-end"><PlusIcon size={16} />{t('pf.create.addBuddy')}</span>
        </Button>
        {buddiesOpen && (
          <div className="pf-buddies">
            {buddies.length > 0 && (
              <ul className="pf-buddy-list">
                {buddies.map((b, i) => (
                  <li key={`${b}-${i}`}>
                    <span>{b}</span>
                    <IconButton label={t('pf.create.removeBuddy', { name: b })} onClick={() => setBuddies((cur) => cur.filter((_, k) => k !== i))}>
                      <CloseIcon size={16} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
            <div className="pf-buddy-add">
              <Field
                label={t('pf.create.buddyName')}
                hideLabel
                value={buddy}
                maxLength={40}
                onChange={(e) => setBuddy(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addBuddy(); } }}
              />
              <Button variant="secondary" iconStart={<PlusIcon size={16} />} onClick={addBuddy} disabled={!buddy.trim()}>{t('pf.create.addBuddy')}</Button>
            </div>
          </div>
        )}
      </div>

      <p className="pf-label">{t('pf.create.visibility')}</p>
      <VisibilityChoice seg value={visibility} onChange={setVisibility} />

      {state === 'failed' && <p className="pf-create-fail" role="alert">{t('pf.create.failed')}</p>}
      {/* The flow's own foot (StepFoot): the loud pill, "Create trip". */}
      <StepFoot
        onGo={create}
        label={state === 'failed' ? t('pf.go.retry') : t('pf.create.go')}
        loading={state === 'working'}
        state={state === 'done' || state === 'failed' ? state : null}
      />
    </>
  );
}

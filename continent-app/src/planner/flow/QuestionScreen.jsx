import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { IMPORT_ACCEPT } from '../bookingImport.js';
import { Button, Chip, ChoiceRows } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { PlusIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { QUESTIONS, toggleValue } from './questions.js';
import { answer, markAnswered, normalizeSettings, fromImports } from './tripSettings.js';
import { parseTrip, placeCountries } from '../../lib/plan/parseTrip.js';
import { formatMoney } from '../../lib/money.js';
import { tokenMs } from '../../lib/motion.js';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { tellChips, tellSettings } from './tellChips.js';
import { useBcp47, useBookingRead, useMonths, useTripVocab } from './flowHooks.js';
import { syncParty, syncWhen, sameWhen } from './appSync.js';
import { useSettings } from '../../components/SettingsLine.jsx';
import { plannerStore } from '../plannerStore.js';
import { StepFoot } from './PlanStage.jsx';
import { StepNextContext, TellLiveContext } from './stepNext.js';
import { R2Tiles } from './R2Tiles.jsx';
import { saidPieces, saidRanges } from './ticket/saidMarks.js';
import { countryName } from '../../lib/countryName.js';
import { recQuery, toPick, usePlaceRecs } from './placeRecs.js';
import '../../styles/96-plan-r1-flow.css';
import {
  WhoScreen, AgesScreen, SleepScreen, StayScreen, WhenScreen, FromScreen, WayScreen, AirportsScreen, LikesScreen, BudgetScreen, PickScreen,
  NowWhereScreen, NowUntilScreen,
} from './setupScreens.jsx';

/** How long after the last key the words are read again. */
const PARSE_DELAY_MS = 250;

/** The questions with their own controls (setupScreens.jsx). */
const CUSTOM = {
  who: WhoScreen, ages: AgesScreen, sleep: SleepScreen, stay: StayScreen, when: WhenScreen, from: FromScreen, way: WayScreen, airports: AirportsScreen,
  'g:likes': LikesScreen, 'g:budget': BudgetScreen,
  'g:pick': PickScreen,
  nowWhere: NowWhereScreen, nowUntil: NowUntilScreen,
};

/**
 * The body of one question: its help line, its answers (rows, or the
 * question's own controls from setupScreens.jsx) and its footer. The same
 * body runs in the flow and in the settings sheet; `doneLabel` names the
 * footer's button ("Continue" in the flow, "Save" in the sheet).
 *
 *   commit(s)   store the answer and move on
 *   store(s)    store without moving (a booking read on "What have you
 *               booked already?"); the flow passes it, a sheet does not
 */
export function QuestionBody({ id, settings, commit, doneLabel, showHelp = true, store = null }) {
  const { t } = useI18n();
  const q = QUESTIONS[id];
  const [picked, setPicked] = useState(() => (q?.read ? q.read(settings) : []));
  // A new question starts from its stored answer.
  useEffect(() => { setPicked(q?.read ? q.read(settings) : []); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- reset on a new question only, not on every save
  const next = useContext(StepNextContext);
  if (!q) return null;
  const Custom = CUSTOM[id] || (id === 'tell' ? TellBody : null);
  const offered = Custom ? [] : q.options.filter((o) => !q.offered || q.offered(settings, o.value));
  // K1 Plan round 2 (comp v4): in the flow the answers stand as tiles and
  // the tile is the picture, so the separate answer picture is gone.
  const inFlow = !doneLabel;
  const body = (
    <>
      {/* K1 (checkpoint D1, approved 2026-12-01): a question that takes
          several answers, sets every price or needs a word says so in one
          line under its title (helpKey); the others carry none (T900). */}
      {showHelp && q.helpKey && <p className="pf-help">{t(q.helpKey)}</p>}
      {Custom ? (
        <Custom id={id} settings={settings} commit={commit} doneLabel={doneLabel} store={store} />
      ) : (
        <>
          {inFlow ? (
            // Round 2 (final-01): two columns of tiles; "nothing" spans the
            // row; answers that carry a line each take the whole row.
            <R2Tiles
              label={t(q.titleKey)}
              multi={!!q.multi}
              options={offered.map((o) => ({ value: o.value, icon: o.icon, label: t(o.labelKey), sub: o.subKey ? t(o.subKey) : '' }))}
              value={picked}
              wide={offered.some((o) => o.subKey) ? offered.map((o) => o.value) : (q.none ? [q.none] : [])}
              onPick={(v) => setPicked((cur) => toggleValue(q, cur, v))}
              end={id === 'booked' && store ? (
                <BookedRead settings={settings} onStored={(next) => { store(next); setPicked(q.read(next)); }} />
              ) : null}
            />
          ) : (
          <ChoiceRows
            label={t(q.titleKey)}
            multi={!!q.multi}
            tiles
            options={offered.map((o) => ({ value: o.value, icon: o.icon, label: t(o.labelKey), sub: o.subKey ? t(o.subKey) : '' }))}
            value={picked}
            onPick={(v) => setPicked((cur) => toggleValue(q, cur, v))}
            // "What have you booked already?": a confirmation read here ticks
            // what it booked and stores its dates, so When or From may drop out.
            end={id === 'booked' && store ? (
              <BookedRead settings={settings} onStored={(next) => { store(next); setPicked(q.read(next)); }} />
            ) : null}
          />
          )}
          {/* K1 (checkpoint D1): no Skip beside the button; a skippable
              rows question carries its own "nothing" answer (g:avoid's
              "Nothing in particular" writes the same empty list). */}
          <StepFoot
            onGo={() => commit(answer(settings, id, q.write(settings, picked)))}
            disabled={!picked.length}
            label={doneLabel || (id === 'g:how' && picked[0] === 'flight' && next?.flightsLabel) || ''}
          />
        </>
      )}
    </>
  );
  // In a sheet (Save, not Continue) the foot names no next step.
  return doneLabel ? <StepNextContext.Provider value={null}>{body}</StepNextContext.Provider> : body;
}

/** The booking row on "What have you booked already?": what is read is stored at once. */
function BookedRead({ settings, onStored }) {
  const reader = useBookingRead((bookings) => {
    const s = fromImports(settings, bookings);
    onStored(bookings.length ? markAnswered(s, 'booked') : s);
  });
  return <BookingRow reader={reader} />;
}

/**
 * "Add a booking" (K1, reel tabs v2, checkpoint D1): one row that opens a
 * sheet with "Choose a file"; the row then says what happened: reading,
 * read (how many bookings), or could not read, with "Try again" in the
 * sheet. The reading itself is flowHooks useBookingRead (the pass first,
 * then parse-booking), the same on Tell and on Booked.
 *
 *   reader   useBookingRead()'s result, held by the screen that stores the read
 */
export function BookingRow({ reader }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rowRef = useRef(null);
  const fileRef = useRef(null);
  const { state, onFiles, error } = reader;
  const busy = state.phase === 'busy';
  const done = state.phase === 'done';
  const failed = state.phase === 'error';
  // A finished read shows the pill's tick for --dur-save, then closes the
  // sheet: the row says what was read.
  useEffect(() => {
    if (!done) return undefined;
    const ms = tokenMs('--dur-save', 240);
    const id = setTimeout(() => setOpen(false), ms);
    return () => clearTimeout(id);
  }, [done]);
  const label = failed ? t('pf.book.failed') : done && state.n ? t('pf.book.read', { n: state.n }) : t('pf.tell.attach');
  const sub = busy ? t('pf.tell.reading')
    : failed ? error || t('pf.book.failedSub')
      : done ? (state.n ? t('pf.book.readSub') : t('extras.importNothing'))
        : t('pf.book.sub');
  return (
    <>
      <Pressable ref={rowRef} className={`pf-book-row is-${state.phase}`} haptic="tick" aria-haspopup="dialog" aria-busy={busy || undefined} onClick={() => setOpen(true)}>
        <span className="pf-book-disc" aria-hidden="true">{done && state.n ? <HouseIcon.check size={22} /> : <HouseIcon.upload size={22} />}</span>
        <span className="pf-book-text">
          <span className="pf-book-label">{label}</span>
          <span className="pf-book-sub">{sub}</span>
        </span>
        <HouseIcon.next size={16} className="pf-book-chev" aria-hidden="true" />
      </Pressable>
      <span className="sr-only" role="status">{state.phase === 'idle' ? '' : `${label}. ${sub}`}</span>
      <input
        ref={fileRef}
        type="file"
        accept={IMPORT_ACCEPT}
        multiple
        hidden
        onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }}
      />
      {open && (
        <SheetShell title={t('pf.tell.attach')} onClose={() => setOpen(false)} anchorRef={rowRef} width={440} className="pf-settings pf-book-sheet">
          <div className="pf-set-edit pf-q">
            <p className="pf-help">{t('pf.book.help')}</p>
            {(busy || failed) && (
              <p className="pf-note pf-book-state">
                <b>{busy ? t('pf.tell.reading') : t('pf.book.failed')}</b>
                {failed && <span>{error || t('pf.book.failedSub')}</span>}
              </p>
            )}
            <div className="pf-foot">
              {/* The loud pill's real states: a circle while the file is read,
                  the tick when it was, ink "Try again" when it could not be. */}
              <Button variant="primary" go block loading={busy} state={failed ? 'failed' : done ? 'done' : null} haptic="tick"
                iconEnd={failed || done ? null : <HouseIcon.upload size={22} />} onClick={() => fileRef.current?.click()}>
                {failed ? t('pf.go.retry') : t('pf.book.choose')}
              </Button>
            </div>
          </div>
        </SheetShell>
      )}
    </>
  );
}

/**
 * "Tell Viantra about your trip": one free field and a way to add a booking
 * (after Layla's prompt box). T858: the words are read as they are typed
 * (lib/plan/parseTrip.js, a beat after the last key) and shown under the
 * field as chips, every answer a selected chip and every setup question
 * still open a dashed one; a tap opens that answer in a popover to change
 * it. A booking is read by parse-booking and fills what it booked and its
 * dates. Continue asks only the questions still open.
 *
 * K1 Plan round 1 (owner notes 73 b and 75 b, comp v5): this is "Zeg het in
 * een zin", the flow's first question, opened by Plan home's Naar. The
 * ticket stands on top and fills as the words are read; the words are read
 * here only (Plan home's typed sheet, which read them first, is gone, and
 * its month and budget chips with it: When and the budget are questions of
 * the flow). The button says "Verder"; with nothing typed it goes on to the
 * first question still open.
 */
function TellBody({ settings, commit, store = null }) {
  const { t, lang } = useI18n();
  const ctx = useFirstRun();
  const app = useSettings();
  const months = useMonths();
  const bcp47 = useBcp47();
  const [text, setText] = useState(settings.note || '');
  const mirrorRef = useRef(null);
  // K1 Plan round 2 (bug 16): the sentence is kept with the draft as it is
  // typed, so a reload or a pause brings it back; Verder still reads it.
  useEffect(() => {
    if (!store || text === (settings.note || '')) return undefined;
    const id = setTimeout(() => store(normalizeSettings({ ...settings, note: text })), 400);
    return () => clearTimeout(id);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps -- keep each change of the words only
  const [read, setRead] = useState(settings);
  // A booking read fills what it booked and its dates (flowHooks useBookingRead).
  const reader = useBookingRead((bookings) => setRead((cur) => {
    const s = fromImports(cur, bookings);
    return bookings.length ? markAnswered(s, 'booked') : s;
  }));
  // What a popover saved, by question id: the traveller's own, kept over the words.
  const [overrides, setOverrides] = useState({});
  const [open, setOpen] = useState('');
  // The questions still open, shown on "Meer vertellen".
  const [more, setMore] = useState(false);
  // The body the popover shows: the question itself, or (T862, row T858-b)
  // the stay types alone for the stay chip, which still answers Where to sleep.
  const [popBody, setPopBody] = useState('');
  // The chip a popover hangs from on a pointer screen.
  const anchorRef = useRef(null);

  // The catalogue's vocabulary (flowHooks useTripVocab).
  const parseCtx = useTripVocab();
  const [parsed, setParsed] = useState(() => parseTrip(settings.note || '', parseCtx));
  // Read again a beat after the last key, and when the vocabulary grows.
  useEffect(() => {
    const id = setTimeout(() => setParsed(parseTrip(text, parseCtx)), PARSE_DELAY_MS);
    return () => clearTimeout(id);
  }, [text, parseCtx]);

  const now = useMemo(() => tellSettings(read, parsed, overrides), [read, parsed, overrides]);
  // K1 Plan round 2 (c02): the flow's ticket on top fills as the words are read.
  const setLive = useContext(TellLiveContext);
  useEffect(() => { setLive?.(now.settings); }, [now.settings, setLive]);
  useEffect(() => () => setLive?.(null), [setLive]);
  const dayFmt = useMemo(() => new Intl.DateTimeFormat(bcp47, { day: 'numeric', month: 'short' }), [bcp47]);
  const stayTier = ctx?.choices?.stay_tier || 'home';
  const chips = useMemo(() => tellChips(now.settings, parsed, {
    t,
    monthName: (m) => months.find((x) => x.m === m)?.label || '',
    day: (iso) => dayFmt.format(new Date(`${iso}T12:00:00`)),
    money: (eur) => formatMoney(eur),
    stayTier,
    choices: now.choices,
    airports: app?.airportHours ? app.airports : null,
    startKnown: Boolean(app?.fromPlace?.name || app?.origin),
  }), [now, parsed, t, months, dayFmt, stayTier, app?.airportHours, app?.airports, app?.fromPlace?.name, app?.origin]);

  /** The words' stay and way, written app-wide (they are the app's own choices). */
  const writeChoices = (choices) => {
    if (!ctx?.setChoices || !Object.keys(choices).length) return;
    // The words' bed and way are this trip's: the travel style is held.
    app?.travelStyles?.hold?.();
    ctx.setChoices((prev) => ({ ...prev, ...choices }));
  };

  const openChip = (screen, el, key = '') => {
    anchorRef.current = el;
    // The Lifestyle and the way read the app's choices: let them show what the words said.
    if (screen === 'sleep' || screen === 'way') writeChoices(now.choices);
    setPopBody(key === 'stay' ? 'stay' : screen);
    setOpen(screen);
  };
  const savePopover = (screen, next) => {
    const s = normalizeSettings(next);
    setOverrides((cur) => ({ ...cur, [screen]: s }));
    if (screen === 'who') syncParty(app, s.party);
    if (screen === 'when') syncWhen(app, s.when);
    setOpen('');
  };

  const go = () => {
    const words = text.trim();
    // Tell's own answer is the words (T857): the sources then tell a later
    // visit which answers the words gave.
    const s = markAnswered(normalizeSettings({ ...now.settings, note: words }), 'tell', words ? 'words' : 'screen');
    writeChoices(now.choices);
    // T676, T859: the countries the words name are the ones picked on Where
    // (up to three, the compare limit); words typed again replace them.
    const names = placeCountries(s.places);
    if (names.length && (s.sources?.places === 'words' || overrides.places)) plannerStore.setWizard({ countries: names.slice(0, 3) });
    else if (!names.length && settings.sources?.places === 'words') plannerStore.setWizard({ countries: [] });
    // What the words (or a booking) answered moves Explore's prices too, as
    // the Who and When screens do when they are asked.
    if (now.words.includes('who')) syncParty(app, s.party);
    // K-3: only a When the words named or a booking changed; an untouched
    // default (7 nights) must not overwrite the app's own dates.
    if (now.words.includes('when') || !sameWhen(read.when, settings.when)) syncWhen(app, s.when);
    commit(s);
  };

  const anchor = open ? anchorRef : null;
  const q = open && open !== 'places' ? QUESTIONS[popBody || open] : null;

  const said = chips.filter((c) => !c.missing);
  // In the flow (a store to keep the words) the open answers stand in view.
  const inFlowTell = Boolean(store) && settings.kind !== 'now';
  const asks = chips.filter((c) => c.missing);
  const chip = (c) => (
    <li key={c.key}>
      <Chip
        kind="filter"
        selected={!c.missing}
        aria-pressed={undefined}
        aria-haspopup="dialog"
        aria-expanded={open === c.screen}
        className={c.missing ? 'pf-read-chip is-missing' : 'pf-read-chip'}
        icon={c.missing ? <PlusIcon size={14} /> : null}
        onClick={(e) => openChip(c.screen, e.currentTarget, c.key)}
      >
        {c.text}
        {/* Understood: an arrow says a tap changes it; open: the plus. */}
        {!c.missing && <HouseIcon.next size={12} className="pf-read-arrow" aria-hidden="true" />}
      </Chip>
    </li>
  );

  // K1 Plan round 1: the places Viantra knows while a name is typed (they
  // came with Plan home's typed sheet); a pick is the trip's place, kept
  // over the words like a popover's answer.
  const recs = usePlaceRecs(overrides.places ? '' : recQuery(text, parsed?.fields?.places?.value), { data: ctx?.data || null, lang });
  const pickRec = (item) => {
    const place = toPick(item, recs.places);
    if (!place) return;
    setOverrides((cur) => ({ ...cur, places: normalizeSettings({ ...now.settings, places: [place] }) }));
    // The letters typed were the search for this place: the field shows its name now.
    setText(place.name);
  };

  return (
    <>
      <div className="pf-prompt r2-tellbox">
        {/* Round 2 (comp final-00): the words Viantra understood, underlined in
            terracotta, drawn on a mirror of the field under the typed text. */}
        <div className="r2-tell-mirror" aria-hidden="true" ref={mirrorRef}>
          {saidPieces(text, saidRanges(text, parsed?.fields)).map((p, i) => (p.said ? <span key={i} className="r2-said">{p.text}</span> : <React.Fragment key={i}>{p.text}</React.Fragment>))}
          {'\n'}
        </div>
        <label className="sr-only" htmlFor="pf-tell">{t('pf.tell.label')}</label>
        <textarea
          onScroll={(e) => { if (mirrorRef.current) mirrorRef.current.scrollTop = e.currentTarget.scrollTop; }}
          id="pf-tell"
          className="pf-prompt-field"
          rows={3}
          value={text}
          maxLength={600}
          placeholder={t('pf.tell.placeholder')}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {recs.items.length > 0 && (
        <ul className="pf-recs" aria-label={t('pf.type.places')}>
          {recs.items.map((item) => (
            <li key={item.key}>
              <Pressable className="pf-rec" haptic="tick" onClick={() => pickRec(item)}>
                <span className="pf-rec-pin" aria-hidden="true"><HouseIcon.pinSolid size={20} /></span>
                <span className="pf-rec-txt">
                  <span className="pf-rec-name">{item.name}</span>
                  <span className="pf-rec-sub">{[t(`pf.type.kind.${item.type}`), item.cc && item.type !== 'country' ? countryName(item.cc) : ''].filter(Boolean).join(', ')}</span>
                </span>
                <HouseIcon.plus size={20} className="pf-rec-add" aria-hidden="true" />
              </Pressable>
            </li>
          ))}
        </ul>
      )}
      {/* K1 Plan round 1 (integration review, owner notes 61, 69, 74): what was
          understood as calm sand pills, no helper line; the questions still open
          wait behind one "Meer vertellen" pill (the flow asks them after Verder anyway). */}
      <div className="pf-read">
        {said.length > 0 && (
          <ul className="pf-read-chips" aria-label={t('pf.type.understood')}>{said.map(chip)}</ul>
        )}
        {/* Round 2 (comp v4 final-00): what is still open shows at once, under "Nog open". */}
        {asks.length > 0 && (inFlowTell ? (
          <>
            <p className="r2-lbl" id="pf-read-asks-l">{t('pf.r2.stillOpen')}</p>
            <ul className="pf-read-chips is-asks r2-asks" id="pf-read-asks" aria-labelledby="pf-read-asks-l">{asks.map(chip)}</ul>
          </>
        ) : (
          <>
            <Pressable className="pf-more" haptic="tick" aria-expanded={more} aria-controls="pf-read-asks" onClick={() => setMore((v) => !v)}>
              {t('pf.tell.more')}
              <HouseIcon.next size={14} className="pf-more-chev" aria-hidden="true" />
            </Pressable>
            {more && <ul className="pf-read-chips is-asks" id="pf-read-asks" aria-label={t('pf.tell.more')}>{asks.map(chip)}</ul>}
          </>
        ))}
      </div>
      {/* The booking row closes the step, under what was understood (the approved picture). */}
      <BookingRow reader={reader} />
      {/* K1 Plan round 1 (owner note 73): one word, "Verder"; with nothing
          typed it goes on to the first question still open. */}
      <StepFoot onGo={go} label={t('pf.tell.go')} />
      {open && (
        <SheetShell
          title={open === 'places' ? t('pf.places.title') : t(q?.titleKey || 'pf.q.tell')}
          onClose={() => setOpen('')}
          anchorRef={anchor}
          width={440}
          className="pf-settings pf-read-pop"
        >
          <div className="pf-set-edit pf-q">
            {open === 'places' ? (
              <PlacesBody places={now.settings.places} onSave={(places) => savePopover('places', { ...now.settings, places })} />
            ) : (
              <QuestionBody
                id={popBody || open}
                settings={now.settings}
                doneLabel={t('pf.set.save')}
                commit={(next) => savePopover(open, next)}
              />
            )}
          </div>
        </SheetShell>
      )}
    </>
  );
}

/**
 * The places the words named (T858): each one a filter chip, on while it
 * stays in the trip; Save keeps the ones left on. With none left, Help me
 * choose asks where again.
 */
function PlacesBody({ places, onSave }) {
  const { t } = useI18n();
  const key = (p) => `${p.kind}:${p.id}`;
  const [on, setOn] = useState(() => new Set(places.map(key)));
  const toggle = (k) => setOn((cur) => {
    const next = new Set(cur);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });
  return (
    <>
      <div className="pf-chips" role="group" aria-label={t('pf.places.title')}>
        {places.map((p) => (
          <Chip key={key(p)} kind="filter" selected={on.has(key(p))} onClick={() => toggle(key(p))}>{p.name}</Chip>
        ))}
      </div>
      <div className="pf-foot">
        <Button variant="primary" block onClick={() => onSave(places.filter((p) => on.has(key(p))))}>{t('pf.set.save')}</Button>
      </div>
    </>
  );
}

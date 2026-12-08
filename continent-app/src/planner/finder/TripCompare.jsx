import React, { useId, useMemo, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CheckIcon, ChevronDownIcon, ChevronRightIcon } from '../../components/Icons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { formatMoney } from '../../lib/money.js';
import { monthName } from '../../lib/dates.js';
import { CROWD_KEYS } from '../../lib/recommend/compare.js';
import { compareSays, joinedName, pluralKey } from './compareWords.js';
import { dateSpan } from './cardModel.js';
import { countWord, firstPlace, joinList, likeLabel, shortDuration, stopsText, tripName } from './finderText.js';

const LABEL = {
  total: 'tf.cmp.total',
  flight: 'tf.card.flight',
  stay: 'tf.card.stay',
  days: 'tf.card.days',
  match: 'tf.cmp.match',
  door: 'tf.cmp.door',
  weather: 'tf.cmp.weather',
  crowds: 'cmp.crowds',
  budget: 'tf.cmp.budget',
};

/** The mark each sentence carries (flightDay and votes: a circle's side by side). */
const ICON = {
  price: 'coin', there: 'wayFly', warmer: 'weatherWarm', weatherAsked: 'weatherWarm', crowds: 'avoidCrowds',
  likes: 'prioBalance', match: 'prioBalance', budget: 'prioPrice', nights: 'whenDates',
  flightDay: 'flight', day: 'bed', votes: 'people',
};

/**
 * One postcard of Compare, shared with a circle's "See them side by side"
 * (K1, checkpoint E): the photo (a tap leans to it when `lean` is given),
 * the tick on the one leaned to, the name (opens it when `open` is given)
 * and its total. Children go under the caption (Remove).
 */
export function ComparePostcard({ on, photo, name, total, lean = null, open = null, children = null }) {
  const img = (
    <>
      <HeroImage url={photo.url} city={photo.city} iso2={photo.iso2}
        className="tff-cmp-img" maxWidth={480} sizes="(min-width: 769px) 260px, 45vw" ratio={[4, 3]} />
      {on && <span className="tff-cmp-tick" aria-hidden="true"><CheckIcon size={14} /></span>}
    </>
  );
  return (
    <div className={`tff-cmp-pc${on ? ' is-on' : ''}`}>
      {lean
        ? <Pressable className="tff-cmp-photo" aria-pressed={on} haptic={on ? null : 'tick'} aria-label={lean.label} onClick={lean.onClick}>{img}</Pressable>
        : <span className="tff-cmp-photo is-static">{img}</span>}
      <span className="tff-cmp-cap">
        <span className="tff-cmp-id">
          {open
            ? <Pressable className="tff-cmp-name" haptic="tick" aria-label={open.label} onClick={open.onClick}><span>{name}</span><ChevronRightIcon size={14} /></Pressable>
            : <span className="tff-cmp-name is-static"><span>{name}</span></span>}
        </span>
        <b className="tff-cmp-total money">{total}</b>
      </span>
      {children}
    </div>
  );
}

/** One sentence row's body: its mark on a disc, the words with the names in bold, the winner's photo. */
export function CompareSay({ sayKey, text, small = '', names, winPhoto = null, chevron = false }) {
  const Icon = HouseIcon[ICON[sayKey]] || HouseIcon.like;
  return (
    <>
      <span className="tff-cmp-disc" aria-hidden="true"><Icon size={20} /></span>
      <span className="tff-cmp-say"><span><Named text={text} names={names} /></span>{small && <small>{small}</small>}</span>
      {winPhoto && <HeroImage url={winPhoto.url} city={winPhoto.city} iso2={winPhoto.iso2} className="tff-cmp-wf" maxWidth={96} sizes="40px" ratio={[1, 1]} />}
      {chevron && <ChevronDownIcon size={16} className="tff-cmp-chev" />}
    </>
  );
}

/** One figure's words: every figure comes from compare.js, nothing is added up here. */
function CellText({ row, c, t, lang, ui }) {
  const { NotYet } = ui;
  if (c.value == null) return <NotYet />;
  const money = (v) => formatMoney(v, { locale: lang });
  switch (row) {
    case 'total':
      return <>{money(c.value)}{c.partial && <small>{t('tf.cmp.partial')}</small>}</>;
    case 'match':
      return t('tf.why.pct', { pct: c.value });
    case 'door':
      return t('tf.pick.duration', { h: Math.floor(c.value / 60), m: String(c.value % 60).padStart(2, '0') });
    case 'weather':
      return t(c.value.lo === c.value.hi ? 'tf.cmp.high' : 'tf.cmp.highs', c.value);
    case 'crowds':
      return t(CROWD_KEYS[c.value]);
    case 'budget':
      return t(c.value > 0 ? 'tf.cmp.over' : 'tf.cmp.under', { eur: money(Math.abs(c.value)) });
    default:
      return money(c.value);
  }
}

/** The figures behind a sentence: a label, then a column a trip (no table: rows on the cream, a hairline under each). */
const hasFigure = (r) => r.cells.some((c) => c.value != null);

// every: "All the figures" keeps each row of the old table, a missing one as Not yet.
function Figures({ keys, rows, names, t, lang, ui, head = null, lead = null, every = false }) {
  const shown = rows.filter((r) => keys.includes(r.key) && (every || hasFigure(r)));
  if (!shown.length && !lead) return null;
  return (
    <div className={`tff-cmp-figs is-${names.length}`}>
      <div className="tff-cmp-fig is-head" aria-hidden="true"><span />{head || names.map((n) => <b key={n}>{n}</b>)}</div>
      {lead}
      {shown.map((r) => (
        <div className="tff-cmp-fig" key={r.key}>
          <span>{t(LABEL[r.key])}</span>
          {r.cells.map((c, i) => (
            <span key={names[i]} className={c.best ? 'is-best' : undefined}>
              <span className="sr-only">{names[i]}: </span><CellText row={r.key} c={c} t={t} lang={lang} ui={ui} />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The flight a found trip is priced with: its airline and the way out, or null. */
function flightOf(trip) {
  const pick = trip.slots?.find((s) => s.id === 'flight')?.pick;
  if (!pick || pick.id === 'drive') return null;
  const facts = pick.facts || {};
  const out = facts.out || {};
  const airline = out.airline || facts.airline || '';
  const minutes = Number.isFinite(out.minutes) ? out.minutes : null;
  const stops = Number.isFinite(out.stops) ? out.stops : (Number.isFinite(facts.stops) ? facts.stops : null);
  const times = out.dep && out.arr ? { dep: out.dep, arr: out.arr } : null;
  return airline || times || minutes != null ? { airline, minutes, stops, times } : null;
}

/**
 * The flights behind "gets you there sooner": each trip's airline with its
 * own mark as the column head, the times of the way out and the time in the
 * air. Only what the priced flight carries; a trip without one says Not yet.
 */
function flightFigures(trips, names, { t, ui, airlines }) {
  const flights = trips.map(flightOf);
  if (!flights.some(Boolean)) return {};
  const { AirlineMark, NotYet, airlineName } = ui;
  const head = flights.some((f) => f?.airline) ? flights.map((f, i) => (
    <b key={names[i]} className="tff-cmp-air">
      {f?.airline ? <><AirlineMark code={f.airline} size="sm" /><span>{airlineName(airlines, f.airline) || f.airline}</span></> : <span>{names[i]}</span>}
    </b>
  )) : null;
  const row = (key, label, cell) => (flights.some((f) => f && cell(f)) ? (
    <div className="tff-cmp-fig" key={key}>
      <span>{label}</span>
      {flights.map((f, i) => <span key={names[i]}><span className="sr-only">{names[i]}: </span>{(f && cell(f)) || <NotYet />}</span>)}
    </div>
  ) : null);
  const lead = [
    row('out', t('tf.cmp.fl.out'), (f) => (f.times ? t('flight.times', f.times) : '')),
    row('air', t('tf.cmp.fl.air'), (f) => [f.minutes != null ? shortDuration(t, f.minutes) : '', stopsText(t, f.stops).toLocaleLowerCase()].filter(Boolean).join(', ')),
  ].filter(Boolean);
  return { head, lead: lead.length ? lead : null };
}

/** A sentence with the trips' names in bold, as the picture writes them. */
function Named({ text, names }) {
  const found = names.filter((n) => n && text.includes(n)).sort((a, b) => b.length - a.length);
  if (!found.length) return text;
  const parts = [];
  let rest = text;
  while (rest) {
    let at = -1;
    let hit = '';
    for (const n of found) {
      const i = rest.indexOf(n);
      if (i >= 0 && (at < 0 || i < at)) { at = i; hit = n; }
    }
    if (at < 0) { parts.push(rest); break; }
    if (at > 0) parts.push(rest.slice(0, at));
    parts.push(<b key={parts.length}>{hit}</b>);
    rest = rest.slice(at + hit.length);
  }
  return <>{parts}</>;
}

/** A like's label inside a sentence: lower case where the language writes it so (German keeps its nouns). */
const likeWord = (t, key, lang) => (lang === 'de' ? likeLabel(t, key) : likeLabel(t, key).toLocaleLowerCase(lang));

/**
 * One sentence of Compare in the reader's words; the others' figures in
 * small type when three or four trips are set side by side.
 */
export function sentence(s, { t, lang, names, many = [] }) {
  // Judgement trips 4: a joined name takes the plural forms (compareWords.js pluralKey).
  const pk = (key, i) => pluralKey(key, many[i]);
  const name = s.win != null ? names[s.win] : '';
  const money = (v) => formatMoney(v, { locale: lang, precision: 'whole' });
  const month = monthName(s.month, lang);
  const two = names.length === 2;
  const other = s.win != null ? (two ? 1 - s.win : null) : null;
  const rest = (fn) => names.map((n, i) => (i === s.win ? null : fn(n, i))).filter(Boolean).join(', ');
  switch (s.key) {
    case 'price': {
      const head = s.head || 1;
      const n = countWord(t, head);
      // Judgement trips 5: trips of different lengths, the nights in the same breath.
      if (two && s.nights) {
        const who = head > 1 ? t('tf.cmp.whoN', { n }) : t('tf.cmp.who1');
        return { text: t(pk('tf.cmp.s.cheaperNights', s.win), { name, eur: money(s.diffs[other]), who, a: s.nights[s.win], b: s.nights[other] }) };
      }
      if (two) return { text: t(pk(head > 1 ? 'tf.cmp.s.cheaperN' : 'tf.cmp.s.cheaper', s.win), { name, eur: money(s.diffs[other]), n }) };
      return { text: t(pk(head > 1 ? 'tf.cmp.s.cheapestN' : 'tf.cmp.s.cheapest', s.win), { name, n }), small: rest((nm, i) => t('tf.cmp.o.more', { name: nm, eur: money(s.diffs[i]) })) };
    }
    case 'there':
      if (two) return { text: t(pk('tf.cmp.s.there', s.win), { name, time: shortDuration(t, s.diffs[other]) }) };
      return { text: t(pk('tf.cmp.s.thereMost', s.win), { name }), small: rest((n, i) => t('tf.cmp.o.longer', { name: n, time: shortDuration(t, s.diffs[i]) })) };
    case 'warmer':
      if (two) return { text: t(pk('tf.cmp.s.warmer', s.win), { name, month, a: s.each[s.win], b: s.each[other] }) };
      return { text: t(pk('tf.cmp.s.warmest', s.win), { name, month, a: s.each[s.win] }), small: rest((n, i) => t('tf.cmp.o.deg', { name: n, c: s.each[i] })) };
    case 'weatherAsked':
      if (two) return { text: t(pk('tf.cmp.s.asked', s.win), { name, month, a: s.each[s.win], b: s.each[other] }) };
      return { text: t(pk('tf.cmp.s.askedMost', s.win), { name, month, a: s.each[s.win] }), small: rest((n, i) => t('tf.cmp.o.deg', { name: n, c: s.each[i] })) };
    case 'crowds':
      return { text: t(pk(two ? 'tf.cmp.s.quieter' : 'tf.cmp.s.quietest', s.win), { name, month }) };
    case 'likes':
      return { text: s.each.map((l, i) => (l.length ? t(pk('tf.cmp.s.for', i), { name: names[i], likes: joinList(l.map((k) => likeWord(t, k, lang)), lang) }) : '')).filter(Boolean).join(' ') };
    case 'match':
      if (two) return { text: t(pk('tf.cmp.s.fit', s.win), { name, a: s.each[s.win], b: s.each[other] }) };
      return { text: t(pk('tf.cmp.s.fitMost', s.win), { name, a: s.each[s.win] }), small: rest((n, i) => (s.each[i] != null ? t('tf.cmp.o.pct', { name: n, pct: s.each[i] }) : null)) };
    case 'budget':
      return {
        text: s.each.map((d, i) => {
          if (d == null) return '';
          if (d === 0) return t(pk('tf.cmp.s.onBudget', i), { name: names[i] });
          return t(pk(d < 0 ? 'tf.cmp.s.under' : 'tf.cmp.s.over', i), { name: names[i], eur: money(Math.abs(d)) });
        }).filter(Boolean).join(' '),
      };
    case 'nights':
      // Two trips: one sentence for the longer one; three or four: each its own.
      if (two && s.win != null) return { text: t(pk(s.more === 1 ? 'tf.cmp.s.longerOne' : 'tf.cmp.s.longer', s.win), { name, d: s.more, a: s.each[s.win], b: s.each[other] }) };
      return { text: s.each.map((n, i) => t(pk(n === 1 ? 'tf.cmp.s.night' : 'tf.cmp.s.nights', i), { name: names[i], n })).join(' ') };
    default:
      return { text: '' };
  }
}

/** What every trip shares, as one list. */
export function sameItems(same, { t, lang }) {
  return same.map((x) => {
    switch (x.key) {
      case 'price': return t(x.about ? 'tf.cmp.same.aboutPrice' : 'tf.cmp.same.price');
      case 'direct': return t('tf.cmp.same.direct');
      case 'high': return t('tf.cmp.same.high', { c: x.c, month: monthName(x.month, lang) });
      case 'crowd': return t('tf.cmp.same.crowd', { word: t(CROWD_KEYS[x.tier]).toLocaleLowerCase(lang) });
      case 'likes': return t('tf.cmp.same.likes', { likes: joinList(x.likes.map((k) => likeWord(t, k, lang)), lang) });
      case 'nights': return t(x.n === 1 ? 'tf.cmp.same.night' : 'tf.cmp.same.nights', { n: x.n });
      default: return '';
    }
  }).filter(Boolean);
}

/**
 * Compare trips (T802; K1 reel tabs v2, round 5 of the comp): said the way a
 * friend would. One line sums it up and decides nothing; the trips as
 * postcards (a tap on the photo leans to one, the tick, and the pill takes
 * its name; the name opens the trip); then one plain sentence for each thing
 * that differs, the figures behind it one tap away; what is the same is said
 * once; what is not priced yet is said apart. "All the figures" keeps every
 * figure of the old table in reach. No table, and no green or red: cheaper
 * or dearer is said in words.
 *
 *   trips              the ticked trips, as the cards show them (2 to 4)
 *   onRemove(id)       untick one (offered while more than two are left)
 *   onOpen(trip, el)   its preview (T811), over this sheet
 *   onPlan(trip)       plan the trip leaned to (T801)
 */
export function TripCompare({ trips, settings, destinations, ui, onClose, onRemove, onOpen, onPlan }) {
  const { t, lang } = useI18n();
  const titleId = useId();
  const [lean, setLean] = useState(0);
  const [open, setOpen] = useState(null);
  const airlines = ui.useAirlines();
  const said = useMemo(() => compareSays(trips, { settings, destinations }), [trips, settings, destinations]);
  const names = trips.map((trip) => tripName(trip, destinations, lang));
  const many = trips.map(joinedName);
  const at = Math.min(lean, trips.length - 1);
  const { views } = said;
  const money = (v) => formatMoney(v, { locale: lang, precision: 'whole' });

  const sumText = said.sum.map(({ i, words }) => {
    const w = words.map((k) => t(pluralKey(`tf.cmp.w.${k}`, many[i])));
    return t(pluralKey(w.length > 1 ? 'tf.cmp.sumTwo' : 'tf.cmp.sumOne', many[i]), { name: names[i], a: w[0], b: w[1] });
  }).join(' ');
  const v0 = views[0];
  const sameDates = v0?.dates && views.every((v) => v.dates?.out === v0.dates.out && v.dates?.back === v0.dates.back && v.nights === v0.nights);
  const line = sameDates ? [
    dateSpan(t, v0.dates.out, v0.dates.back, lang),
    Number.isFinite(v0.nights) ? t(v0.nights === 1 ? 'tf.cmp.same.night' : 'tf.cmp.same.nights', { n: v0.nights }) : '',
    t(v0.head > 1 ? 'tf.cmp.forN' : 'tf.cmp.forYou', { n: countWord(t, v0.head) }),
  ].filter(Boolean).join(', ') : null;
  const nightsText = (n) => (Number.isFinite(n) ? t(n === 1 ? 'tf.cmp.same.night' : 'tf.cmp.same.nights', { n }) : '');
  const when = (v) => [v.dates ? dateSpan(t, v.dates.out, v.dates.back, lang) : '', nightsText(v.nights)].filter(Boolean).join(', ');
  const flightFigs = useMemo(() => flightFigures(trips, names, { t, ui, airlines }), [trips, names.join('|'), t, ui, airlines]); // eslint-disable-line react-hooks/exhaustive-deps -- names by value
  const same = sameItems(said.same, { t, lang });
  const npNames = (list) => joinList(list.map((i) => names[i]), lang);
  const toggle = (k) => () => setOpen((o) => (o === k ? null : k));

  return (
    <SheetShell title={sumText || t('tf.cmp.title')} onClose={onClose} className="tff-cmp-sheet" labelId={titleId} width={560} closeLabel={t('tf.cmp.close')}>
      {/* Owner, checkpoint F note 1: one line when the trips share their dates; else a
          quiet line a trip, the name, the dates and the nights each in its own column
          (it was one run-on sentence). */}
      {line ? <p className="tff-cmp-line">{line}</p> : views.some(when) && (
        <ul className="tff-cmp-line tff-cmp-whens">
          {views.map((v, i) => (when(v) ? (
            <li key={trips[i].id}><b>{names[i]}</b><span>{v.dates ? dateSpan(t, v.dates.out, v.dates.back, lang) : ''}</span><span>{nightsText(v.nights)}</span></li>
          ) : null))}
        </ul>
      )}
      <div className={`tff-cmp-cards is-${trips.length}`}>
        {trips.map((trip, i) => {
          const place = firstPlace(trip, destinations);
          const v = views[i];
          return (
            <ComparePostcard key={trip.id} on={i === at} name={names[i]}
              photo={{ url: place?.image?.url, city: place?.city || trip.country, iso2: place?.iso2 || trip.iso2 }}
              lean={{ label: t(i === at ? 'tf.cmp.leaning' : 'tf.cmp.lean', { name: names[i] }), onClick: () => setLean(i) }}
              open={{ label: t('tf.cmp.openOne', { name: names[i] }), onClick: (e) => onOpen(trip, e.currentTarget) }}
              /* The same word the trip's own page puts beside this total. */
              total={Number.isFinite(v.total) ? <>{money(v.total)}{said.units[i] && <small>{t(said.units[i] === 'partial' ? 'tf.pc.partial' : 'tf.pc.soFar')}</small>}</> : <ui.NotYet />}>
              {trips.length > 2 && (
                <Button variant="quiet" size="sm" className="tff-cmp-remove" haptic="tick"
                  aria-label={t('tf.cmp.removeOne', { name: names[i] })} onClick={() => onRemove(trip.id)}>
                  {t('cmp.remove')}
                </Button>
              )}
            </ComparePostcard>
          );
        })}
      </div>
      <ul className="tff-cmp-says" aria-label={t('tf.cmp.saysLabel')}>
        {said.says.map((s) => {
          const { text, small } = sentence(s, { t, lang, names, many });
          if (!text) return null;
          const extra = s.key === 'there' ? flightFigs : {};
          const folds = Boolean(extra.lead) || (s.rows.length > 0 && said.rows.some((r) => s.rows.includes(r.key) && hasFigure(r)));
          const win = s.win != null ? firstPlace(trips[s.win], destinations) : null;
          const body = (
            <CompareSay sayKey={s.key} text={text} small={small} names={names} chevron={folds}
              winPhoto={win ? { url: win.image?.url, city: win.city || trips[s.win].country, iso2: win.iso2 || trips[s.win].iso2 } : null} />
          );
          return (
            <li key={s.key} data-say={s.key} className={open === s.key ? 'is-open' : undefined}>
              {folds
                ? <Pressable className="tff-cmp-row" haptic="tick" aria-expanded={open === s.key} onClick={toggle(s.key)}>{body}</Pressable>
                : <div className="tff-cmp-row is-static">{body}</div>}
              {folds && open === s.key && <Figures keys={s.rows} rows={said.rows} names={names} t={t} lang={lang} ui={ui} head={extra.head} lead={extra.lead} />}
            </li>
          );
        })}
      </ul>
      {/* Owner, checkpoint F note 1: All the figures is the list's last row, its chevron
          where the sentences have theirs; what the trips share and what is not priced
          yet follow as two quiet lines, the second with the dashed mark of a figure
          that is not there yet. */}
      <div className={`tff-cmp-all${open === 'all' ? ' is-open' : ''}`}>
        <Pressable className="tff-cmp-row is-all" haptic="tick" aria-expanded={open === 'all'} onClick={toggle('all')}>
          <span className="tff-cmp-say">{t('tf.cmp.allFigures')}</span><ChevronDownIcon size={16} className="tff-cmp-chev" />
        </Pressable>
        {open === 'all' && <Figures every keys={said.rows.map((r) => r.key)} rows={said.rows} names={names} t={t} lang={lang} ui={ui} />}
      </div>
      {same.length > 0 && (
        <p className="tff-cmp-same"><b>{t(trips.length === 2 ? 'tf.cmp.sameBoth' : 'tf.cmp.sameAll')}</b> {joinList(same, lang)}.</p>
      )}
      {said.heldBack && (
        <p className="tff-cmp-note">
          <i aria-hidden="true" />
          <span>
            {said.notPriced.flight.length > 0 && <>{t('tf.cmp.np.flight', { names: npNames(said.notPriced.flight) })} </>}
            {said.notPriced.around.length > 0 && <>{t('tf.cmp.np.around', { names: npNames(said.notPriced.around) })} </>}
            {said.notPriced.other.length > 0 && <>{t('tf.cmp.np.other', { names: npNames(said.notPriced.other) })} </>}
            {/* Judgement trips 5: a "so far" total is never set against another; say why in words. */}
            {!said.notPriced.flight.length && t('tf.cmp.np.price')}
          </span>
        </p>
      )}
      <div className="tff-cmp-foot">
        <Button variant="primary" go data-foot="main" haptic="confirm" className="tff-cmp-plan"
          onClick={() => onPlan(trips[at])}>
          {t('tf.cmp.planName', { name: names[at] })}
        </Button>
      </div>
    </SheetShell>
  );
}

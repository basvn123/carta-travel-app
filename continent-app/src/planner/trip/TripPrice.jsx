import React, { useId, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Figure, Segmented } from '../../components/ui/index.js';
import { NotYet } from '../../components/ui/StateBlock.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { useAirlines, airlineName } from '../../lib/flights/useAirlines.js';
import { formatMoney } from '../../lib/money.js';
import { stayIsGuess } from '../../lib/price/display.js';
import { cityLabel } from '../../lib/placeName.js';
import { bookedSplit } from '../../lib/plan/bookedReceipt.js';
import { countWord } from '../finder/finderText.js';
import { BookedSplit } from './CostCard.jsx';
import { tripHasDay, tripPriceView } from './tripPrice.js';

// K1 round 4: 'extras' is the travel style's own souvenirs and margin (lib/price/tiles.js).
const ICON = { travel: HouseIcon.wayFly, around: HouseIcon.aroundTransit, stay: HouseIcon.bookedSleep, food: HouseIcon.goalFood, extras: HouseIcon.edit };
const NAME = { travel: 'tf.pc.getThere', around: 'tp.tile.around', stay: 'tf.pc.theBed', food: 'tp.tile.food', extras: 'tp.tile.extras' };

/** A day or the whole trip, kept on the device with the found trip's own choice. */
const VIEW_KEY = 'viantra.foundPrice.v1';
function readSpan() {
  try { return JSON.parse(window.localStorage.getItem(VIEW_KEY) || 'null')?.span === 'day' ? 'day' : 'trip'; } catch { return 'trip'; }
}
function keepSpan(span) {
  try {
    const raw = JSON.parse(window.localStorage.getItem(VIEW_KEY) || 'null') || {};
    window.localStorage.setItem(VIEW_KEY, JSON.stringify({ ...raw, span }));
  } catch { /* storage off */ }
}

/**
 * The trip page's price column from 1024 px (K1, reel tabs v2, judgement
 * plan B2): the approved picture's column, the found trip's price. Two small
 * switches (a day or the whole trip, a person or the group), the figure
 * under the words that say what it is, its parts on one bracket ("=" then
 * "+"), what is paid once and what is not priced yet apart, then the page's
 * main action. No card ground.
 *
 * Every door of the cost card it replaces is still here or in the Costs tab:
 *   Group / Per person    the second switch (the same onPer)
 *   Flights' pencil       the "Getting there" row (onChangeFlight)
 *   Stay, Food pencils    "The bed" and "Food" rows (onStyleSpend)
 *   Getting around        its row (onOpen: the part's lines in the Costs tab)
 *   Paid, Still to plan   the chips under the figure (BookedSplit)
 *   Budget, fly home from the last stop, the price notes, Add what you paid,
 *   Costs                 the Costs tab ("The estimate, line by line")
 *
 *   priced, people, nights   quoteTrip()'s result, the party, the trip's nights
 *   per, onPer               'group' | 'person', the page's own unit
 *   onOpen(k)                a part's lines in the Costs tab
 *   onStyleSpend             opens the Lifestyle panel (the bed, the food)
 *   onChangeFlight(dir)      opens the flight sheet
 *   aroundNote               what an empty Getting around says instead of Not needed
 *   lifestyle                { bed, vibe }: the picks, read out with their rows
 *   mine                     the traveller changed something: the figure rolls once
 *   paidCents                the one Paid so far, for its chip
 *   slim                     the Costs tab is open beside it: the tab holds the
 *                            rows and the unit, so the column shows them once
 *   cta                      Plan your days
 */
export function TripPrice({
  priced, people = 1, nights = 0, per = 'group', onPer, onOpen = null, onStyleSpend = null, onChangeFlight = null,
  aroundNote = '', lifestyle = null, mine = false, paidCents = null, slim = false, cta = null,
}) {
  const { t, lang } = useI18n();
  const headId = useId();
  const airlines = useAirlines();
  const [span, setSpan] = useState(readSpan);
  const dayOk = tripHasDay(priced, nights);
  const group = per !== 'person' || people <= 1;
  const v = tripPriceView(priced, { span: dayOk && !slim ? span : 'trip', group, people, nights });
  const day = v.span === 'day';
  const money = (eur) => formatMoney(eur, { precision: 'whole', locale: lang });
  const who = people <= 1 ? t('tf.pc.forYou') : group ? t('tf.pc.forN', { n: countWord(t, people) }) : t('tf.pc.aPerson');
  const label = day
    ? t('tf.pc.labelDay', { who, what: t(v.fares ? 'tf.pc.whatFares' : 'tf.pc.whatFood') })
    : [t('tf.pc.labelTrip', { who }), v.soFar ? t('tf.pc.soFar') : ''].filter(Boolean).join(', ');
  const cf = priced?.cartaFlight || {};
  const carriers = [...new Set(['out', 'back'].map((d) => cf[d]?.airline).filter(Boolean))];
  const marks = bookedSplit(priced)?.marks || [];
  const guess = (priced?.stayCosts || []).some(stayIsGuess);

  const row = (key, eur, part, i) => {
    const drive = key === 'travel' && v.driving;
    const Icon = drive ? HouseIcon.wayCar : ICON[key];
    const name = drive ? t('tp.tile.driving') : key === 'food' && day && v.fares ? t('tf.pc.daysFares') : t(NAME[key]);
    const apart = part === 'apart';
    const none = part === 'none';
    let sub = '';
    if (!apart && !none) {
      sub = day
        ? ({ stay: t('tf.pc.aNight'), food: t('tf.pc.aDay'), travel: drive ? '' : t('tf.pc.thereBack'), around: t('tf.pc.aroundOnce') }[key] || '')
        : key === 'travel' ? (drive ? '' : t('tf.pc.thereBack'))
          : key === 'stay' ? (v.noBed?.length ? t('plan.lineBedsMissing', { city: v.noBed.map((c) => cityLabel(c)).join(', ') }) : t('tf.keep.nights', { n: nights }))
            : key === 'food' ? t('tf.pc.days', { n: nights }) : '';
      // Beside a town without a bed the word would read as if that town were estimated; the stop's own row says it.
      if (key === 'stay' && guess && !v.noBed?.length) sub = t('price.bedGuessSub', { bed: sub });
      if (marks.includes(key)) sub = [sub, t('tp.booked.paidMark')].filter(Boolean).join(', ');
    }
    // The pick behind the row (the airline, the bed, how you eat) is one tap
    // away and stays in the row's spoken name.
    const pick = key === 'travel' ? carriers.map((c) => airlineName(airlines, c) || c).join(', ')
      : key === 'stay' ? lifestyle?.bed || '' : key === 'food' ? lifestyle?.vibe || '' : '';
    let act = null;
    if (key === 'travel' && onChangeFlight && !drive && carriers.length) act = () => onChangeFlight('out');
    else if ((key === 'stay' || key === 'food') && onStyleSpend) act = onStyleSpend;
    else if (onOpen) act = () => onOpen(key);
    const figText = apart ? t('price.notMeasured') : none ? (key === 'around' && aroundNote) || t('tp.tile.notNeeded') : money(eur);
    const body = (
      <>
        <span className="tpc-ic" aria-hidden="true"><Icon size={20} /></span>
        {/* The spaces keep the row's text in words ("Bed 5 nights EUR 887"), as its spoken name says it (WCAG 2.5.3). */}
        <span className="tpc-name"><b>{name}</b>{sub && <small>{` ${sub}`}</small>}</span>
        <span className="tpc-fig">
          {' '}
          {apart ? <NotYet /> : none ? <span className="tpc-none">{figText}</span> : <span className="money" data-eur={eur}>{figText}</span>}
        </span>
      </>
    );
    return (
      <li key={key} className={`tpc-line is-${key}`} data-tile={key}>
        {part === 'sum' && <span className={`tpc-op${i ? '' : ' is-eq'}`} aria-hidden="true">{i ? '+' : '='}</span>}
        {act ? (
          <Button variant="quiet" className="tpc-row" haptic="tick" iconEnd={<ChevronRightIcon size={16} />} onClick={act}
            // The row's own words first and unbroken, as they stand on it (WCAG 2.5.3); then the pick.
            aria-label={[t('tf.rc.openLine', { line: [name, sub].filter(Boolean).join(', '), price: figText }), pick].filter(Boolean).join(', ')}>
            {body}
          </Button>
        ) : <div className="tpc-row is-static">{body}</div>}
      </li>
    );
  };

  // A part with nothing to price has no row, unless there is advice to give in it.
  const none = aroundNote ? [...v.none, ...v.absent] : v.none;
  const rest = [...v.apart.map((k) => [k, 'apart']), ...none.map((k) => [k, 'none'])];
  return (
    <section className={`tpc${slim ? ' is-slim' : ''}`} aria-labelledby={headId} data-testid="ts-total">
      <h2 className="sr-only" id={headId}>{t('tf.tp.price')}</h2>
      {!slim && (dayOk || people > 1) && (
        <div className="tpc-ctl">
          {dayOk && (
            <Segmented size="sm" className="tpc-seg is-span" label={t('tf.pc.spanLabel')} value={v.span}
              onChange={(s) => { setSpan(s); keepSpan(s); }}
              options={[{ value: 'day', label: t('tf.pc.aDayOpt') }, { value: 'trip', label: t('tf.pc.wholeOpt') }]} />
          )}
          {people > 1 && (
            <Segmented size="sm" className="tpc-seg is-who" label={t('tf.pc.whoLabel')} value={group ? 'group' : 'person'} onChange={onPer}
              options={[{ value: 'person', label: t('tf.pc.personOpt') }, { value: 'group', label: t('tf.pc.groupOpt', { n: countWord(t, people) }) }]} />
          )}
        </div>
      )}
      <p className="tpc-lbl">{label}</p>
      <p className="tpc-total">
        <span className="tpc-n" data-total={Number.isFinite(priced?.grandTotal) ? String(priced.grandTotal) : ''}>
          {v.total != null
            ? (day ? money(v.total) : <Figure value={v.total} precision="whole" mine={mine} still={!mine} delta={mine} label={label} />)
            : <NotYet />}
        </span>
      </p>
      <BookedSplit priced={priced} paidCents={paidCents} div={group ? 1 : Math.max(1, people)} />
      {!slim && (
        <>
          {v.sum.length > 0 && (
            <ul className="tpc-lines is-sum" aria-label={t('tf.cost.lines')}>{v.sum.map((l, i) => row(l.key, l.eur, 'sum', i))}</ul>
          )}
          {v.once.length > 0 && (
            <>
              <p className="tpc-h">{t('tf.pc.once')}</p>
              <ul className="tpc-lines is-once" aria-label={t('tf.pc.once')}>{v.once.map((l) => row(l.key, l.eur, 'once'))}</ul>
            </>
          )}
          {rest.length > 0 && (
            <>
              {v.apart.length > 0 && <p className="tpc-h">{t('budget.notPriced')}</p>}
              <ul className="tpc-lines is-apart" aria-label={v.apart.length > 0 ? t('budget.notPriced') : t('tp.tile.around')}>{rest.map(([k, part]) => row(k, null, part))}</ul>
            </>
          )}
        </>
      )}
      {cta && <div className="tpc-cta">{cta}</div>}
    </section>
  );
}

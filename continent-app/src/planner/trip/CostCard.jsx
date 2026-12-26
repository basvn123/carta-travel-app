import React, { useEffect, useId, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Figure, Money, Segmented } from '../../components/ui/index.js';
// A missing price is the kit's "Not yet" (price.notMeasured), the same word as the wagon beside it.
import { NotYet } from '../../components/ui/StateBlock.jsx';
import { PriceNotes } from '../../components/PriceNotes.jsx';
import { BedIcon, CarIcon, CheckIcon, ChevronRightIcon, DiningIcon, FerryIcon, PencilIcon, RouteIcon } from '../../components/Icons.jsx';
import { PlaneIcon } from '../../components/TransportIcons.jsx';
import { AirlineMark } from '../../components/flights/Flights.jsx';
import { useAirlines, airlineName } from '../../lib/flights/useAirlines.js';
import { costTiles, tileNotYet } from '../../lib/price/tiles.js';
import { formatMoney } from '../../lib/money.js';
import { bookedSplit } from '../../lib/plan/bookedReceipt.js';
import { OpenJawToggle } from './OpenJawToggle.jsx';
import { CostRow } from '../../components/CostCardKit.jsx';
import { barSegments, costCardVariant, SHARE_MIN } from './costCardVariant.js';
import { costLines } from '../../lib/costs/costsView.js';

// K1 round 4: 'extras' is the travel style's own souvenirs and margin (lib/price/tiles.js).
const LABEL = { travel: 'tp.tile.flights', around: 'tp.tile.around', stay: 'tp.tile.stay', food: 'tp.tile.food', extras: 'tp.tile.extras', ferry: 'tf.slot.ferry' };

// T1122: the umber variant's flag, behind ?cc=umber until the owner approves (costCardVariant.js).
export function readVariant() {
  if (typeof window === 'undefined') return costCardVariant('', null);
  let store = null;
  try { store = window.sessionStorage; } catch { store = null; }
  return costCardVariant(window.location.search, store);
}

/**
 * The cost bar of the umber card (T1122): one bar on a cream track, a
 * segment per priced group in order, sized by its share of the sum, its
 * share printed inside when wide enough. A group with no figure yet is drawn
 * as a dashed track at the end, so the missing part is seen, not hidden; its
 * width is a mark, not a figure. Segments grow from the left once, about
 * 140 ms apart; after that they move to their new widths. Decorative: every
 * figure is in the rows under it (aria-hidden).
 */
export function CostBar({ tiles, lang = 'en' }) {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const id = window.requestAnimationFrame(() => setDrawn(true));
    return () => window.cancelAnimationFrame(id);
  }, []);
  const segs = barSegments(tiles);
  const pct = (n) => new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(n / 100);
  return (
    <div className={`ccu-bar${drawn ? ' is-drawn' : ''}`} aria-hidden="true" data-cc-bar="">
      {segs.map((x, i) => (x.missing ? (
        <i key={x.key} className="ccu-seg is-missing" style={{ '--i': i }} data-seg={x.key} />
      ) : (
        <i key={x.key} className={`ccu-seg ccu-k-${x.key}`} style={{ flexGrow: x.share, '--i': i }} data-seg={x.key}>
          {x.share >= SHARE_MIN && <span>{pct(x.share)}</span>}
        </i>
      )))}
    </div>
  );
}

/**
 * What is paid and what is still to plan (G12 B2, lane L4): a trip with
 * booked parts says both as two chips, paid in ink with a tick; a part with
 * no price yet is named, never counted. A cost added in the Costs tab shows
 * here too, booked parts or not: the chip is the one Paid so far. Drawn on
 * the cost card and, below 1024 px where the card is not drawn on the Costs
 * tab, in the tab's estimate (TripSummary).
 *
 *   priced      the priced plan
 *   paidCents   the Costs tab's Paid so far, in cents (null: the booked parts' own sum)
 *   div         the divisor of the unit shown (the party for "a person", else 1)
 */
export function BookedSplit({ priced, paidCents = null, div = 1 }) {
  const { t, lang } = useI18n();
  const money = (v) => formatMoney(v, { precision: 'whole', locale: lang });
  const split = bookedSplit(priced);
  const splitMiss = split ? [...new Set([...split.unpriced, ...split.notYet])].map((k) => t(LABEL[k])).join(', ') : '';
  const paidChip = paidCents != null ? paidCents > 0 : Boolean(split && split.paid > 0);
  if (!split && !paidChip) return null;
  return (
    <div className="ccard-booked" data-booked-split={split ? '' : undefined}>
      <p className="ccard-chips">
        {/* The one Paid so far (paidSoFar), the same figure as the Costs tab. */}
        {paidChip && <span className="ccard-chip is-paid" data-paid-cents={paidCents ?? ''}><CheckIcon size={13} aria-hidden="true" />{t('tp.booked.paidChip', { eur: paidCents != null ? formatMoney(paidCents / 100, { precision: 'cents', locale: lang }) : money(split.paid / div) })}</span>}
        {split && <span className="ccard-chip">{t('tp.booked.restChip', { eur: money(split.toPlan / div) })}</span>}
      </p>
      {splitMiss && <p className="ccard-booked-miss">{t('tp.booked.notYet', { lines: splitMiss })}</p>}
    </div>
  );
}

/**
 * What the trip costs (T1003, owner 2026-11-02: "fully redesign it: too busy,
 * no white card, another visual than the two line bars, Viantra colours,
 * modern; the breakdown's icons are generic; Stay and Food reach the
 * Lifestyle and show the figure change; Flights shows the airline and can
 * be changed"). Replaces T886's white card.
 *
 * One umber card, the Viantra door's ground. The total stands inside a half
 * arc, and the arc is the breakdown: Flights, Getting around, Stay and Food
 * as four lengths in the card's own four colours, drawn in once and moving
 * to their new lengths whenever a figure changes, so a Lifestyle change is
 * seen as it happens. The budget line (BudgetCard compact) sits under the
 * total. Under the arc, the four groups as rows, always open, each a key to
 * its arc colour and a door to what sets it:
 *
 *   Flights         the airline's own mark; opens the flight sheet
 *   Getting around  opens its group in the Costs tab
 *   Stay, Food      the Lifestyle's bed and its way of travelling; open the
 *                   Lifestyle panel, whose changes reprice this card live
 *
 *   priced         quoteTrip() output
 *   people         head count the person figure divides by
 *   per, onPer     'group' | 'person'
 *   budget         the BudgetCard (compact), or null
 *   onOpen(k)      a group's rows in the Costs tab (k: travel | around | stay | food)
 *   onAll()        the Costs tab
 *   onAddPaid      put in what was paid; absent hides it
 *   aroundNote     what an empty Getting around says instead of Not needed (T887)
 *   lifestyle      { bed, vibe } from useLifestyleParts()
 *   onStyleSpend    opens the Lifestyle panel
 *   onChangeFlight(dir)  opens the flight sheet
 *   cta            K1 step D, stage 5: the page's primary at the card's foot
 *   paidCents      the trip's one Paid so far in the card's unit (useTripCosts), for the paid chip
 *                  (Plan your days from 1024 px), or null
 *   mine           the traveller changed something a moment ago (house
 *                  style): the total rolls with its delta note; otherwise
 *                  a new total swaps in place without motion
 *   slim           the Costs tab is open beside the card (from 1024 px): the
 *                  tab holds the rows and the Group / Per person switch, so
 *                  the card shows each of them nowhere else (judgement costs 1)
 */
export function CostCard({
  priced, people = 1, per = 'group', onPer, budget = null, onOpen = null, onAll = null, onAddPaid = null, aroundNote = '',
  lifestyle = null, onStyleSpend = null, onChangeFlight = null, mine = false, openJaw = null, cta = null, paidCents = null, slim = false,
}) {
  const { t, lang } = useI18n();
  const [variant] = useState(readVariant);
  const umber = variant === 'umber';
  const airlines = useAirlines();
  const headId = useId();
  const total = priced?.grandTotal;
  const shown = per === 'person' ? priced?.perPerson : total;
  const div = per === 'person' ? Math.max(1, people) : 1;
  // A part with nothing to price has no row, unless there is advice to give in it (T887).
  const tiles = costTiles(priced).filter((x) => !x.absent || aroundNote);
  const money = (v) => formatMoney(v, { precision: 'whole', locale: lang });
  // The rows in cents from the Costs tab's own costLines, so a line reads the
  // same on the card and in the tab: they add up to the total, the leftover
  // cent on the largest row, no Rounding line (owner, 2026-12-02).
  const estOf = new Map(costLines(priced, null, { div }).map((l) => [l.key, l.estCents]));
  const fitOf = (k) => (estOf.get(k) != null ? estOf.get(k) / 100 : null);

  // G12 B2 (lane L4): a trip with booked parts says what is paid and what
  // is still to plan; a part with no price yet is named, never counted.
  const split = bookedSplit(priced);
  const splitLine = <BookedSplit priced={priced} paidCents={paidCents} div={div} />;

  // G12 L11: fly home from the last stop, both totals in the card's unit.
  const jawLine = openJaw ? <OpenJawToggle jaw={openJaw} names={openJaw.names} div={div} onPick={openJaw.onPick} /> : null;

  const cf = priced?.cartaFlight || {};
  const carriers = [...new Set(['out', 'back'].map((d) => cf[d]?.airline).filter(Boolean))];

  const rowOf = (tile) => {
    const k = tile.key;
    const label = k === 'travel' && tile.driving ? t('tp.tile.driving') : t(LABEL[k]);
    let lead;
    let sub = '';
    let act = null;
    let actLabel = '';
    if (k === 'travel') {
      if (!tile.driving && carriers.length) {
        lead = (
          <span className="ccard-ico is-marks">
            {carriers.slice(0, 2).map((c) => <AirlineMark key={c} code={c} size="sm" />)}
          </span>
        );
        sub = carriers.map((c) => airlineName(airlines, c) || c).join(', ');
      } else {
        lead = <span className="ccard-ico">{tile.driving ? <CarIcon size={18} /> : <PlaneIcon size={18} />}</span>;
      }
      if (onChangeFlight && !tile.driving && carriers.length) { act = () => onChangeFlight('out'); actLabel = t('tp.fl.change'); }
    } else if (k === 'around') {
      lead = <span className="ccard-ico"><RouteIcon size={18} /></span>;
    } else if (k === 'ferry') {
      lead = <span className="ccard-ico"><FerryIcon size={18} /></span>;
    } else if (k === 'extras') {
      // The traveller's own figures, set in the travel style (K1 round 4).
      lead = <span className="ccard-ico"><PencilIcon size={18} /></span>;
      sub = t('plan.yours');
    } else {
      lead = <span className="ccard-ico">{k === 'stay' ? <BedIcon size={18} /> : <DiningIcon size={18} />}</span>;
      sub = lifestyle ? (k === 'stay' ? lifestyle.bed : lifestyle.vibe) : '';
      // E1: a stay that leaves a stop's bed out says so, in the row's own words.
      if (k === 'stay' && tile.leftOut?.length) sub = t('plan.lineBedsMissing', { city: tile.leftOut.join(', ') });
      if (onStyleSpend) { act = onStyleSpend; actLabel = t('studio.changeSpend'); }
    }
    if (!act && onOpen) { act = () => onOpen(k); actLabel = t('tp.breakdown'); }
    // A leading space inside the figure's own box, so the row's visible
    // words read "Flights Not yet", not "FlightsNot yet" (WCAG 2.5.3).
    // The car advice still names an empty Getting around (T887); else an
    // empty one on a flying trip is Not yet, as on the found trip.
    const note = k === 'around' && tile.empty && aroundNote;
    const notYet = !note && tileNotYet(tile);
    const fig = notYet ? <>{' '}<NotYet /></> : tile.empty
      ? <span className="ccard-none">{` ${note || t('tp.tile.notNeeded')}`}</span>
      : <>{' '}<Money value={fitOf(k) ?? tile.eur / div} est precision="cents" /></>;
    const figText = notYet ? t('price.notMeasured') : tile.empty ? '' : formatMoney(fitOf(k) ?? tile.eur / div, { precision: 'cents', locale: lang });
    const edits = act && (k === 'stay' || k === 'food' || (k === 'travel' && onChangeFlight && carriers.length));
    return (
      <CostRow key={k} k={k} className={tile.empty ? ' is-empty' : ''} data-tile={k} data-eur={tile.eur}
        lead={lead} label={label} sub={sub} edits={!!edits} fig={fig} figText={figText} onAct={act} actLabel={actLabel}
        mark={!umber && split?.marks?.includes(k) ? t('tp.booked.paidMark') : ''} />
    );
  };

  const unitAll = per === 'person' ? t('tp.totalAPerson') : t('receipt.total', { people: people === 1 ? t('receipt.onePerson') : t('receipt.nPeople', { n: people }) });
  // While a line is Not yet the total is what is known so far, never "all in".
  const unit = t(tiles.some(tileNotYet) ? 'tp.unitEstSoFar' : 'tp.unitEst', { unit: unitAll });

  if (umber) {
    // The direction's bands: the total and its per person line, the bar,
    // the rows on a lighter umber band, the foot strip with one action.
    const perLine = per === 'group' && people > 1 && Number.isFinite(priced?.perPerson)
      ? t('plan.aPerson', { price: formatMoney(priced.perPerson, { precision: 'whole', locale: lang }) }) : '';
    return (
      <section className="ccard is-umber" aria-labelledby={headId} data-testid="ts-total" data-cc="umber">
        <div className="ccu-head">
          <div className="ccard-top">
            <h2 className="ccard-h" id={headId}>{t('tf.tp.price')}</h2>
            {people > 1 && !slim && (
              <Segmented size="sm" className="ccard-per" label={t('tp.showFor')} value={per} onChange={onPer}
                options={[{ value: 'group', label: t('tp.forGroup') }, { value: 'person', label: t('tp.forPerson') }]} />
            )}
          </div>
          <p className="ccu-sum">
            {/* Keyed on the figure, so a change settles in place (no count-up in Operate). */}
            <span key={Number.isFinite(shown) ? String(shown) : 'none'} className="ccu-n"
              data-total={Number.isFinite(total) ? String(total) : ''}>
              {Number.isFinite(shown) ? <Money value={shown} est precision="cents" /> : <NotYet />}
            </span>
            <span className="ccard-unit">{unit}</span>
            {perLine && <span className="ccu-per">{perLine}</span>}
          </p>
          {budget && !slim && <div className="ccard-budget">{budget}</div>}
          {splitLine}
          {!slim && jawLine}
          {tiles.length > 0 && <CostBar tiles={tiles} lang={lang} />}
        </div>

        <div className="ccu-band">
          {!slim && <ul className="ccard-rows">{tiles.map(rowOf)}</ul>}
          {!slim && <PriceNotes row={(priced?.stayCosts || []).map((s) => s?.day)} className="ccard-notes" />}
        </div>

        {!slim && (onAll || onAddPaid) && (
          <div className="ccard-foot ccu-foot">
            {onAddPaid && (
              <Button variant="quiet" size="sm" className="ccard-paid" iconStart={<PencilIcon size={16} />} onClick={onAddPaid}>
                {t('tp.addPaid')}
              </Button>
            )}
            {onAll && (
              <Button variant="primary" className="ccu-go" iconEnd={<ChevronRightIcon size={16} />} onClick={onAll}>
                {t('tp.tab.costs')}
              </Button>
            )}
          </div>
        )}
      </section>
    );
  }

  // K1 step D, stage 5 (the approved flow comp; owner round 2: the figure
  // first): the same card as the trip you open. A small ink label with who
  // the total is for, the total huge in whole euros (it rolls only after the
  // traveller's own act), a person's share, the paid and still to plan
  // chips, then every part as a row with its icon, its words and its amount
  // (Paid on the traveller's own parts, Not yet outside every sum; the
  // rounded rows add up to the total, no Rounding line), the budget as a
  // ring and one line, and the page's primary when the card carries it. The
  // icon-only train is gone: the rows carry the same parts in words.
  const perLine = per === 'group' && people > 1 && Number.isFinite(priced?.perPerson)
    ? t('plan.aPerson', { price: money(priced.perPerson) }) : '';
  return (
    <section className="ccard" aria-labelledby={headId} data-testid="ts-total">
      <h2 className="sr-only" id={headId}>{t('tf.tp.price')}</h2>
      <div className="ccard-top">
        <p className="ccard-plbl ccard-unit">{unit}</p>
        {people > 1 && !slim && (
          <Segmented size="sm" className="ccard-per" label={t('tp.showFor')} value={per} onChange={onPer}
            options={[{ value: 'group', label: t('tp.forGroup') }, { value: 'person', label: t('tp.forPerson') }]} />
        )}
      </div>
      <p className="ccard-total">
        <span className="ccard-n" data-total={Number.isFinite(total) ? String(total) : ''}>
          {Number.isFinite(shown)
            ? <Figure value={shown} precision="whole" mine={mine} still={!mine} delta={mine} label={unit} />
            : <NotYet />}
        </span>
      </p>
      {perLine && <p className="ccard-pp">{perLine}</p>}
      {splitLine}

      {/* Beside the open Costs tab the rows, budget, open jaw and notes are the tab's. */}
      {!slim && (
        <>
          <ul className="ccard-rows">
            {tiles.map(rowOf)}
          </ul>
          {budget && <div className="ccard-budget">{budget}</div>}
          {jawLine}
          <PriceNotes row={(priced?.stayCosts || []).map((s) => s?.day)} className="ccard-notes" icon />
        </>
      )}
      {cta && <div className="ccard-cta">{cta}</div>}

      {!slim && (onAll || onAddPaid) && (
        <div className="ccard-foot">
          {onAll && (
            <Button variant="quiet" size="sm" className="ccard-all" iconEnd={<ChevronRightIcon size={16} />} onClick={onAll}>
              {t('tp.tab.costs')}
            </Button>
          )}
          {onAddPaid && (
            <Button variant="quiet" size="sm" className="ccard-paid" iconStart={<PencilIcon size={16} />} onClick={onAddPaid}>
              {t('tp.addPaid')}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

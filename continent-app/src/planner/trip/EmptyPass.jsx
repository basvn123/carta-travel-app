import { useI18n } from '../../i18n/index.jsx';
import { Button, Money } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ExternalIcon } from '../../components/Icons.jsx';
import { fmtDate } from '../../lib/dates.js';
import { formatMoney } from '../../lib/money.js';
import { MoreMenu } from './MoreMenu.jsx';
import { PAID_OPEN_EVENT } from '../PlanTotal.jsx';
import { RouteArc } from '../flow/ticket/FlowTicket.jsx';
import './PassFlight.css';

/**
 * A way there or home with no flight on it yet, as the ticket of the approved
 * comp (K1 all-tabs polish, owner notes 86 and 87, frame 06): the way and its
 * day in the head, the two codes large with the town under each and the
 * dotted arc between them, then "Add flight" and, on the way there, "Another
 * airport". The flight sheet behind Add flight holds the other doors (Google
 * Flights, the traveller's own ticket). A way with no flight sheet (their own
 * fare is typed, the flights are booked) shows that fare, Book and a More
 * with the same doors.
 *
 * No price is made up: the traveller's own fare shows when typed; the state
 * of the flight search (checking, none that day, no price yet) is read out.
 *
 *   dir          'out' | 'back'
 *   from, to     IATA codes
 *   cityOf       { IATA: town } for the towns under the codes
 *   airport      the way there's "Another airport" button, or null
 *   date         the way's day, ISO
 *   paid         the traveller's own fare for this way (0 when none)
 *   state        'loading' | 'none' | 'unknown' | null (FlightRow's states)
 *   booked       the traveller marked the flights booked
 *   airline      the airline of their own flight, when they named it
 *   onAdd()      opens the flight sheet (Change flight); absent: Book leads
 *   bookHref     Google Flights for these airports and this day
 *   fareId       the fare field's id (PaidField), when the field is on the page
 *   fromPrice    a real fare a seat for this way and day, or null (never a guess)
 *
 * K1 Reizen round 2 (L6, comp v6 PassMenu): More is three rows on one cream
 * card, each with a 48 px disc, its name and a line: Choose your flight (the
 * flight sheet, a terracotta disc, "From EUR n a person" only with a real
 * fare), Search on Google Flights (opens outside Viantra) and Add your ticket.
 */
export function EmptyPass({ dir, from, to, cityOf = null, airport = null, date = '', paid = 0, state = null, booked = false, airline = '', onAdd = null, bookHref = '', fareId = '', fromPrice = null }) {
  const { t, lang } = useI18n();
  const name = t(dir === 'back' ? 'itin.flightHome' : 'itin.flightOut');
  const end = (code, isTo = false) => (
    <span className={`ftk-end${isTo ? ' is-to' : ''}`}>
      <b>{code}</b>
      {cityOf?.[code] && <small>{cityOf[code]}</small>}
    </span>
  );
  const stateText = state === 'loading' ? t('flight.loading') : state === 'none' ? t('flight.none') : t('rp5.noPrice');
  // The ask waits a frame for the menu's sheet to close and hand focus back,
  // so the field opens after that and keeps the focus (and the keyboard).
  const openFare = () => {
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent(PAID_OPEN_EVENT, { detail: { id: fareId } }));
      window.requestAnimationFrame(() => document.getElementById(fareId)?.scrollIntoView({ block: 'center' }));
    });
  };
  const book = bookHref ? (
    <Button href={bookHref} external variant="primary" className="ftk-add jr-book"
      aria-label={`${t('tp.book')}: ${t('plan.findOn', { provider: 'Google Flights' })}`} iconAfter={<ExternalIcon size={13} />}>
      {t('tp.book')}
    </Button>
  ) : null;
  const items = [
    onAdd && {
      key: 'choose', label: t('tp.pm.choose'), Icon: HouseIcon.flight, onClick: onAdd, className: 'is-lead itin-pass-choose',
      sub: Number.isFinite(fromPrice) && fromPrice > 0 ? t('tp.pm.from', { price: formatMoney(fromPrice, { precision: 'whole', locale: lang }) }) : '',
    },
    bookHref && { key: 'book', label: t('plan.findOn', { provider: 'Google Flights' }), sub: t('tp.pm.outside'), Icon: HouseIcon.search, href: bookHref, className: 'itin-pass-google' },
    fareId && { key: 'fare', label: t('plan.addYourFare'), sub: t('tp.pm.fareSub'), Icon: HouseIcon.ticket, onClick: openFare, className: 'itin-pass-fare' },
  ];
  return (
    <div className="itin-flight ftk" data-dir={dir}>
      <div className="ftk-head">
        <b>{name}</b>
        {date && <span className="ftk-when">{fmtDate(date, true)}</span>}
      </div>
      <div className="ftk-leg">
        {end(from)}
        <span className="ftk-mid">
          <RouteArc className="ftk-arc" />
          {booked && <small>{[t('rp5.booked'), airline].filter(Boolean).join(', ')}</small>}
        </span>
        {end(to, true)}
      </div>
      {paid > 0 ? (
        <p className="ftk-fare">
          <span>{[t('rp5.yourFare'), booked ? '' : airline].filter(Boolean).join(', ')}</span>
          <Money value={paid} precision="cents" />
        </p>
      ) : <span className="sr-only">{booked ? '' : `${t('rp5.notBooked')}, ${stateText}`}</span>}
      <div className="ftk-acts">
        {onAdd ? (
          <>
            <Button variant="primary" className="ftk-add itin-add-flight" haptic="tick" iconStart={<HouseIcon.plus size={18} />} onClick={onAdd}>
              {t('rp5.addFlight')}
            </Button>
            {airport}
          </>
        ) : (
          <>
            {book}
            <MoreMenu items={items} label={t('rp5.passMore', { flight: name })} title={name} btnClass="itin-pass-more tpg-disc" sheetClass="pass-menu" anchored={false} />
          </>
        )}
      </div>
    </div>
  );
}

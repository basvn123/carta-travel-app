import { useI18n } from '../../i18n/index.jsx';
import { Button, Money } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ExternalIcon, PlusIcon } from '../../components/Icons.jsx';
import { fmtDate } from '../../lib/dates.js';
import { MoreMenu } from './MoreMenu.jsx';
import { PAID_OPEN_EVENT } from '../PlanTotal.jsx';

/**
 * A way there or home with no flight on it yet, drawn as the same boarding
 * pass as a booked one (K1 trip overview 5b, comp v4 section 2, checkpoint
 * F's pass): "Outbound flight" and the day in the head, the two codes large
 * with "--:--" where the times go and the town under each, "not booked yet"
 * on the dashed line, the tear, then what is known of the price and one
 * terracotta "Add flight". The old row's other doors stay one tap away in
 * the pass's More: Book on Google Flights and Add your ticket (the fare
 * field opens under the pass, where the old row had it).
 *
 * No price is made up: the foot shows the traveller's own fare when typed,
 * else the state of the flight search (checking, none that day, no price yet).
 *
 *   dir          'out' | 'back'
 *   from, to     IATA codes
 *   cityOf       { IATA: town } for the towns under the codes
 *   date         the way's day, ISO
 *   paid         the traveller's own fare for this way (0 when none)
 *   state        'loading' | 'none' | 'unknown' | null (FlightRow's states)
 *   booked       the traveller marked the flights booked
 *   onAdd()      opens the flight sheet (Change flight); absent: Book leads
 *   bookHref     Google Flights for these airports and this day
 *   fareId       the fare field's id (PaidField), when the field is on the page
 */
export function EmptyPass({ dir, from, to, cityOf = null, date = '', paid = 0, state = null, booked = false, onAdd = null, bookHref = '', fareId = '' }) {
  const { t } = useI18n();
  const name = t(dir === 'back' ? 'itin.flightHome' : 'itin.flightOut');
  const end = (code, isTo = false) => (
    <span className={`tpass-end${isTo ? ' is-to' : ''}`}>
      <b>{code}</b>
      <span className="tpass-blank" aria-hidden="true">--:--</span>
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
    <Button href={bookHref} external variant={onAdd ? 'quiet' : 'primary'} size="sm" className="jr-book"
      aria-label={`${t('tp.book')}: ${t('plan.findOn', { provider: 'Google Flights' })}`} iconAfter={<ExternalIcon size={13} />}>
      {t('tp.book')}
    </Button>
  ) : null;
  const items = [
    onAdd && bookHref && { key: 'book', label: t('tp.book'), sub: t('plan.findOn', { provider: 'Google Flights' }), Icon: HouseIcon.flight, href: bookHref },
    fareId && { key: 'fare', label: t('plan.addYourFare'), Icon: HouseIcon.ticket, onClick: openFare, className: 'itin-pass-fare' },
  ];
  return (
    <div className="itin-flight is-plan" data-dir={dir}>
      <div className="tpass-head">
        <span className="tpass-mark" aria-hidden="true"><HouseIcon.wayFly size={16} /></span>
        <b>{name}</b>
        {date && <span className="tpass-when">{fmtDate(date, true)}</span>}
      </div>
      <div className="tpass-leg">
        {end(from)}
        <span className="tpass-mid">
          <i aria-hidden="true"><HouseIcon.wayFly size={18} /></i>
          <small>{t(booked ? 'rp5.booked' : 'rp5.notBooked')}</small>
        </span>
        {end(to, true)}
      </div>
      <div className="itin-pass-foot">
        <span className="itin-pass-fig">
          {paid > 0 ? (
            <>
              <small className="itin-pass-for">{t('rp5.yourFare')}</small>
              <Money value={paid} precision="cents" />
            </>
          ) : <small className="itin-pass-state">{stateText}</small>}
        </span>
        <span className="itin-pass-acts">
          <MoreMenu items={items} label={t('rp5.passMore', { flight: name })} title={name} btnClass="itin-pass-more tpg-disc" />
          {onAdd ? (
            <Button variant="primary" size="sm" className="itin-add-flight" haptic="tick" iconStart={<PlusIcon size={16} />} onClick={onAdd}>
              {t('rp5.addFlight')}
            </Button>
          ) : book}
        </span>
      </div>
    </div>
  );
}

import React, { forwardRef, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { formatMoney } from '../../lib/money.js';
import { CROWD_KEYS } from '../../lib/recommend/compare.js';
import { fmtDate, monthName } from '../../lib/dates.js';
import { flightOffDays } from '../../lib/recommend/adapters/flight.js';
import { budgetBadge, countryLabel, factText, likeLabel, shortDuration, stopsText, tripName, tripPhotos } from './finderText.js';
import { totalUnit } from './priceCard.js';
import { cardView, dateSpan, reasonHead, reasonSub } from './cardModel.js';
import { haptic } from '../../lib/haptics.js';
import { usePlaceNamesOf } from './usePlaceNames.js';

/**
 * The trip's photo on a card (T810, one photo since T869): the first
 * place's own photo, else its country's best known one (tripPhotos); only
 * a country with none at all shows the flag-and-name placeholder, never an
 * empty box.
 */
export function TripPhotos({ trip, destinations, className = '', sizes = '(max-width: 599px) 92vw, (max-width: 1023px) 46vw, 380px' }) {
  const lead = tripPhotos(trip, destinations)[0] || { url: null, city: trip.country, iso2: trip.iso2 };
  return (
    <div className={`tff-photos ${className}`.trim()}>
      <HeroImage url={lead.url} city={lead.city} iso2={lead.iso2} className="tff-photo" maxWidth={640} sizes={sizes} ratio={[3, 2]} />
    </div>
  );
}

/**
 * The card's menu (K1, reel tabs v2, checkpoint D2+D3, P20): a sheet with two
 * rows, "More like this" and "Not for me". "Not for me" hides the trip and
 * moves trips like it down, in one step with one Undo (the list's own
 * lessLike); Compare is the visible tick on the card now.
 */
export function CardMenu({ name, onMore = null, onNot = null, tone = 'photo', className = '' }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const label = t('tf.card.more', { name });
  const pick = (fn) => { setOpen(false); fn(); };
  return (
    <>
      <IconButton ref={btnRef} tone={tone} className={`tff-card-dots${className ? ` ${className}` : ''}`} label={label} aria-haspopup="dialog" aria-expanded={open} haptic="tick"
        onClick={() => setOpen(true)}>
        <HouseIcon.moreSolid size={18} />
      </IconButton>
      {open && (
        <SheetShell title={name} onClose={() => setOpen(false)} anchorRef={btnRef} width={400} className="tff-card-sheet">
          <ul className="tff-menu-rows" aria-label={label}>
            {onMore && (
              <li>
                <Button variant="quiet" className="tff-card-item" haptic="tick" onClick={() => pick(onMore)}>
                  <span className="tff-menu-disc" aria-hidden="true"><HouseIcon.dockPlus size={20} /></span>
                  <span className="tff-menu-t">{t('tf.ml.more')}<small>{t('tf.menu.moreSub')}</small></span>
                </Button>
              </li>
            )}
            {onNot && (
              <li>
                <Button variant="quiet" className="tff-card-item" haptic="confirm" onClick={() => pick(onNot)}>
                  <span className="tff-menu-disc" aria-hidden="true"><HouseIcon.hide size={20} /></span>
                  <span className="tff-menu-t">{t('tf.menu.notForMe')}<small>{t('tf.menu.notForMeSub')}</small></span>
                </Button>
              </li>
            )}
          </ul>
        </SheetShell>
      )}
    </>
  );
}

/**
 * The match as a ring (T879): an umber arc to the score on a white disc,
 * deep from 85, lighter below 70; the figure inside, the whole read as
 * "89% match" by a screen reader. The found trip's head (FoundTripPage).
 */
export function MatchRing({ pct, label, className = '' }) {
  const band = pct >= 85 ? 'hi' : pct >= 70 ? 'mid' : 'lo';
  return (
    <span className={`tff-ring is-${band} ${className}`.trim()} role="img" aria-label={label}>
      <svg className="tff-ring-arc" viewBox="0 0 42 42" aria-hidden="true">
        <circle className="is-track" cx="21" cy="21" r="19" />
        <circle className="is-arc" cx="21" cy="21" r="19" pathLength="100" strokeDasharray={`${pct} 100`} />
      </svg>
      <b className="tff-ring-txt" aria-hidden="true">{label}</b>
    </span>
  );
}

/** The fit as a small gauge and its words, "92% match" (K1, checkpoint D2+D3). */
export function FitGauge({ pct }) {
  const { t } = useI18n();
  return (
    <span className="tff-fit">
      <svg className="tff-fit-ring" viewBox="0 0 18 18" aria-hidden="true">
        <circle className="is-track" cx="9" cy="9" r="6.5" />
        <circle className="is-arc" cx="9" cy="9" r="6.5" pathLength="100" strokeDasharray={`${pct} 100`} />
      </svg>
      {t('tf.card.match', { pct })}
    </span>
  );
}

/**
 * A trip card in the list (T879; K1, reel tabs v2, checkpoint D2+D3,
 * approved 2026-12-02, owner notes 4 and 5: "bigger photos, the full width,
 * the facts people use to choose"). A full-width photo carries the place
 * and its country, the heart and the dots; under it the way there, the
 * month's highs and the fit, what the trip is good for, and the whole
 * trip's total, loud, for the group, with the day figure under it
 * (decision 1, PRODUCT.md). The compare tick and "See trip" are its foot.
 * The best fit (`feat`) says why it fits in three reasons tied to the
 * answers and has the one loud pill, "See this trip".
 *
 * `compact` is the small row for the map's picked trip and the themed rows:
 * a thumb, the name, one line on why, the figure.
 *
 * The whole card opens the trip: a click anywhere that is not one of its
 * own controls, and the name's link for a keyboard and a screen reader
 * (one accessible name). The heart, the tick and the menu do their own thing.
 *
 *   onOpen(trip, el)   the trip; `el` (the name's link) gets focus back
 *   compare            { ticked, refused, full, onToggle(id) }: the Compare tick (T802)
 *   keep               { kept, onKeep(trip), onMore(trip), onLess(trip) }: the heart (T806)
 *                      and the menu (G12 R4; "Not for me" is onLess)
 *   settings           the answers, so a reason names the one it answers
 *   feat               the best fit
 *   best               the cheapest whole total in the list
 *   why                G12 R2: a row's own reason, said instead of the trip's first
 */
export const TripCard = forwardRef(function TripCard({ trip, destinations, settings = null, marked = false, onOpen, compare = null, keep = null, feat = false, best = false, why = '', compact = false }, ref) {
  const { t, lang } = useI18n();
  const openRef = useRef(null);
  const name = tripName(trip, destinations, lang, usePlaceNamesOf());
  const v = cardView(trip, destinations, settings);
  const total = v.total != null ? formatMoney(v.total, { locale: lang }) : null;
  // Judgement trips 5: "so far" when a line is Not yet, as the trip's own page says; never "all in".
  const unit = t(`tf.card.${v.head === 1 ? 'forYou' : 'forN'}${totalUnit(trip)}`, { n: v.head });
  const day = v.day != null ? `${formatMoney(v.day, { locale: lang })} ${t('mt.figDayShort')}` : '';
  const bases = trip.places.length;
  const country = countryLabel(trip, lang);
  const where = bases > 1 ? `${country}, ${t('tf.card.bases', { n: bases })}` : country;
  const month = monthName(v.month, lang);
  const time = shortDuration(t, v.minutes);
  const nights = v.nights ? t('tf.keep.nights', { n: v.nights }) : '';
  const span = v.dates
    ? [dateSpan(t, v.dates.out, v.dates.back, lang), nights].filter(Boolean).join(', ')
    : v.nights && month ? t('tf.chip.nightsIn', { n: v.nights, month }) : nights;
  // T855: dates the traveller fixed keep a flight on a nearby day; the card says which day it flies.
  const off = flightOffDays(trip);
  const offDays = [off.out, off.back].filter(Boolean).map((d) => fmtDate(d, true)).join(', ');
  const badge = budgetBadge(trip, { locale: lang });
  const reason = why || (compact ? factText((trip.reasons || [])[0], { t, lang }) : '');

  const setRefs = (el) => {
    openRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  };
  const open = () => {
    const el = openRef.current;
    // Focus first, so closing the trip returns here (useFocusTrap).
    el?.focus({ preventScroll: true });
    onOpen(trip, el);
  };
  // A click on the card opens it, unless it landed on a control (the
  // name's own link opens it through its onClick).
  const onCardClick = (e) => {
    if (e.target.closest('button, a, input, label, [role="menu"], [role="dialog"]')) return;
    haptic('tick');
    open();
  };
  const ticked = Boolean(compare?.ticked);
  const heart = keep && (
    <IconButton
      tone="photo"
      className={`tff-card-heart${keep.kept ? ' is-kept' : ''}`}
      pressed={keep.kept}
      label={t('tf.keep.one', { name })}
      haptic="confirm"
      onClick={(e) => {
        // House style: the save pops (the kit's .hs-pop) at the traveller's own tap, never at first paint.
        const el = e.currentTarget;
        el.classList.remove('hs-pop'); void el.offsetWidth; el.classList.add('hs-pop');
        keep.onKeep(trip);
      }}
    >
      <HouseIcon.heartSolid size={18} />
    </IconButton>
  );
  const menu = keep && (keep.onMore || keep.onLess) && (
    <CardMenu name={name} onMore={keep.onMore ? () => keep.onMore(trip) : null} onNot={keep.onLess ? () => keep.onLess(trip) : null} />
  );
  const tick = compare && (
    <Button variant="quiet" className={`tff-card-cmp${ticked ? ' is-on' : ''}`} role="checkbox" aria-checked={ticked} haptic="tick"
      aria-label={t('tf.card.compareOne', { name })} onClick={() => compare.onToggle(trip.id)}>
      <span className="tff-tick" aria-hidden="true">{ticked && <HouseIcon.check size={14} />}</span>
      {!compact && t('tf.card.compare')}
    </Button>
  );
  const link = (
    // T870: the trip's page has its own address, so the name is a link to it
    // (a new tab opens the page from the address).
    <a
      className="tff-card-open"
      href={`#tf=${encodeURIComponent(trip.id)}`}
      ref={setRefs}
      aria-label={t('tf.card.openTrip', { name, price: total || t('money.onRequest'), unit })}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
        e.preventDefault();
        open();
      }}
    >
      {name}
    </a>
  );
  const figure = (
    <p className="tff-card-fig">
      {total ? <b className="money">{total}</b> : <b className="is-none">{t('price.notMeasured')}</b>}
      {total && <small>{unit}</small>}
      {total && day && !compact && !feat && <small className="tff-card-day">{day}</small>}
    </p>
  );
  const marks = (best || marked || ticked) && (
    <span className="tff-card-tags">
      {best && <span className="tff-card-tag">{t('tf.card.best')}</span>}
      {marked && <span className="tff-card-tag">{t('tf.card.planned')}</span>}
      {ticked && !compact && <span className="tff-card-tag">{t('tf.card.comparing')}</span>}
    </span>
  );
  const full = compare && compare.refused && <p className="tff-card-full" role="status">{t('tf.cmp.full', { n: 4 })}</p>;

  if (compact) {
    return (
      <article className={`tff-card is-compact${marked ? ' is-marked' : ''}${ticked ? ' is-ticked' : ''}`} onClick={onCardClick}>
        <div className="tff-card-media">
          <TripPhotos trip={trip} destinations={destinations} sizes="96px" />
          {heart}
        </div>
        <div className="tff-card-body">
          <h3 className="tff-card-name">{link}</h3>
          {span && <p className="tff-card-line">{span}</p>}
          {reason && <p className="tff-card-why">{reason}</p>}
          {marks}
        </div>
        <div className="tff-card-end">
          {figure}
          <span className="tff-card-acts">{tick}{menu}</span>
        </div>
        {full}
      </article>
    );
  }

  const facts = [
    time && { key: 'way', Icon: v.way === 'car' ? HouseIcon.wayCar : HouseIcon.wayFly, text: v.stops != null && v.way !== 'car' ? `${time}, ${stopsText(t, v.stops).toLocaleLowerCase(lang)}` : time, aria: t('tf.card.way', { time }) },
    v.high != null && month && { key: 'high', Icon: HouseIcon.weatherWarm, text: t('tf.fit.weather', { c: v.high, month }), aria: t('tf.card.highs', { c: v.high, month }) },
    v.crowd != null && CROWD_KEYS[v.crowd] && month && { key: 'crowd', Icon: HouseIcon.avoidCrowds, text: t(CROWD_KEYS[v.crowd]), aria: t('tf.card.crowd', { month, level: t(CROWD_KEYS[v.crowd]) }) },
  ].filter(Boolean);

  return (
    // The click is the pointer's way in; the name's link is the keyboard's
    // and the screen reader's, so the article is no control.
    <article className={`tff-card${feat ? ' is-feat' : ''}${marked ? ' is-marked' : ''}${ticked ? ' is-ticked' : ''}`} onClick={onCardClick}>
      <div className="tff-card-media">
        <TripPhotos trip={trip} destinations={destinations} sizes="(max-width: 768px) 92vw, (max-width: 1023px) 46vw, 560px" />
        {feat && <span className="tff-card-tab">{t('tf.card.bestFit')}</span>}
        {!feat && marks}
        <span className="tff-card-onph">{heart}{menu}</span>
        <span className="tff-card-nm">
          <h3 className="tff-card-name">{link}</h3>
          <span className="tff-card-nmrow">
            <small>{where}</small>
            {!feat && span && <span className="tff-card-dp">{span}</span>}
          </span>
        </span>
      </div>
      <div className="tff-card-body">
        {feat ? (
          <>
            <div className="tff-card-two">
              <p className="tff-card-span">{span}{day && <small>{day}</small>}</p>
              {figure}
            </div>
            {offDays && <p className="tff-card-warn">{t('tf.card.flightOn', { date: offDays })}</p>}
            {badge && <p className={`tff-card-budl${badge.over ? ' is-over' : ''}`}>{t(badge.key, badge.vars)}</p>}
            {marks}
            {(v.fitReasons.length > 0 || v.pct != null) && (
              <p className="tff-card-whyh">
                {v.fitReasons.length > 0 && <span>{t('tf.card.whyFits')}</span>}
                {v.pct != null && <FitGauge pct={v.pct} />}
              </p>
            )}
            {v.fitReasons.length > 0 && (
              <ul className="tff-card-reasons">
                {v.fitReasons.map((r) => {
                  const Icon = HouseIcon[r.icon] || HouseIcon.like;
                  const sub = reasonSub(r, settings, { t, lang });
                  return (
                    <li key={r.item.key + (r.item.facts?.like || '')}>
                      <span className="tff-card-rdisc" aria-hidden="true"><Icon size={20} /></span>
                      <b>{reasonHead(r.item, { t, lang })}</b>
                      {sub && <small>{sub}</small>}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="tff-card-act">
              {tick}
              <span className="btn btn-primary btn-go tff-card-see" aria-hidden="true"><span className="btn-label">{t('tf.card.seeBest')}</span><span className="btn-icon"><HouseIcon.arrow size={22} /></span></span>
            </div>
          </>
        ) : (
          <>
            {(facts.length > 0 || v.pct != null) && (
              <ul className="tff-card-facts" aria-label={t('tf.card.facts')}>
                {facts.map((f) => (
                  <li key={f.key} aria-label={f.aria}><f.Icon size={16} /><span aria-hidden="true">{f.text}</span></li>
                ))}
                {v.pct != null && <li><FitGauge pct={v.pct} /></li>}
              </ul>
            )}
            {offDays && <p className="tff-card-warn">{t('tf.card.flightOn', { date: offDays })}</p>}
            <div className="tff-card-two">
              {v.goodFor.length > 0 ? (
                <div className="tff-card-good">
                  <small>{t('tf.card.goodFor')}</small>
                  <ul>{v.goodFor.map((k) => <li key={k}>{likeLabel(t, k)}</li>)}</ul>
                </div>
              ) : <span />}
              {figure}
            </div>
            {why && <p className="tff-card-why">{why}</p>}
            {badge && <p className={`tff-card-budl${badge.over ? ' is-over' : ''}`}>{t(badge.key, badge.vars)}</p>}
            <div className="tff-card-act">
              {tick}
              <span className="tff-card-see is-quiet" aria-hidden="true">{t('tf.card.see')}<span className="tff-card-see-disc"><HouseIcon.arrow size={18} /></span></span>
            </div>
          </>
        )}
        {full}
      </div>
    </article>
  );
});

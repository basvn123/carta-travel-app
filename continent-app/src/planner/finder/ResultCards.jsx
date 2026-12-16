import React, { useRef } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { IconButton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { formatMoney } from '../../lib/money.js';
import { fmtDate } from '../../lib/dates.js';
import { flightOffDays } from '../../lib/recommend/adapters/flight.js';
import { haptic } from '../../lib/haptics.js';
import { countryLabel, tripName, tripPhotos } from './finderText.js';
import { dateSpan } from './cardModel.js';
import { cardFigures } from './listModel.js';
import { CardMenu } from './TripCard.jsx';
import { usePlaceNamesOf } from './usePlaceNames.js';
import '../../styles/99-plan-r2-list.css';

/**
 * K1 Plan round 2 (owner notes 81 to 84, comp v4 final-06 and final-07):
 * the trips list's two cards, in the Reizen card language.
 *
 *   ListCard    the Bewaard card: the photo left (name, flag, heart, "Past
 *               het best"), right the total with its unit tight under it,
 *               bed and food with their icons, the flight's own slot, and
 *               Vergelijk with the arrow at the foot. No rank, no chart, no
 *               "goedkoopste per dag" (note 83).
 *   SwipeCard   one trip of the swipe deck: the photo carries dates, name
 *               and flag; a cream stub with the terracotta stitched edge
 *               carries the total, its unit, a perforation and the per day,
 *               per person figure; under the photo bed + food + the flight,
 *               then Vergelijk and "Bekijk de reis".
 *   FlightSlot  the flight beside bed and food in its three states
 *               (flightSlot.js): "Zoek vlucht" opens the flight door, "Geen
 *               vlucht" with "Trein of auto" opens the way there, a priced
 *               flight shows its figure ("schatting" when it is one).
 *
 * Every figure is the engine's (listModel cardFigures), through formatMoney;
 * a missing one is left out, never 0.
 *
 * Shared props:
 *   onOpen(trip, el)    open the trip; `el` (the name's link) gets focus back
 *   compare             { ticked, onToggle(id) }
 *   keep                { kept, onKeep(trip), onMore(trip), onLess(trip) }
 *   feat, marked        "Past het best" / "De reis die je plande" on the photo
 *   onFlight(trip)      the flight door (open or priced)
 *   onGround(trip)      the way there by train or car (none)
 */

const money = (v, lang) => formatMoney(v, { locale: lang });

// The Reizen card's own line icons (auth/mytrips/ListCard.jsx LINE, owner
// 2026-12-09: "better icons for bed and food"), so the trips read as Bewaard;
// and the outline heart of the comp's glass disc.
const LINE = {
  bed: <><path d="M3.5 5v14M3.5 15.5h17V19M20.5 15.5v-3A2.5 2.5 0 0 0 18 10h-7v5.5" /><circle cx="7.2" cy="12" r="1.7" /></>,
  food: <><path d="M6 3v5a2.5 2.5 0 0 0 5 0V3M8.5 3v18" /><path d="M18 21V3c-2.3 1.3-3.6 3.9-3.6 7.6V13H18" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
};
function Line({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{LINE[name]}</svg>
  );
}

/** The flight's own slot. */
export function FlightSlot({ trip, fs, eur, name, onFlight = null, onGround = null, small = false }) {
  const { t, lang } = useI18n();
  const size = small ? 16 : 18;
  if (fs.state === 'none') {
    return (
      <Pressable className="r2l-fs is-none" haptic="tick" disabled={!onGround}
        aria-label={t('tf.r2.groundAria', { name })} onClick={() => onGround?.(trip)}>
        <i aria-hidden="true"><HouseIcon.reachNoFly size={size} /></i>
        <b>{t('tf.r2.noFlight')}<small>{t('tf.r2.ground')}<HouseIcon.next size={12} /></small></b>
      </Pressable>
    );
  }
  if (fs.state === 'open' || eur == null) {
    return (
      <Pressable className="r2l-fs is-open" haptic="tick" disabled={!onFlight}
        aria-label={t('tf.r2.searchAria', { name })} onClick={() => onFlight?.(trip)}>
        <i aria-hidden="true"><HouseIcon.flight size={size} /></i>
        <b>{t('tf.r2.search')}<HouseIcon.next size={12} /></b>
      </Pressable>
    );
  }
  // A flight that flies on another day than the trip's says which (T855).
  const off = flightOffDays(trip);
  const offDays = [off.out, off.back].filter(Boolean).map((d) => fmtDate(d, true)).join(', ');
  const Icon = fs.kind === 'car' ? HouseIcon.car : HouseIcon.flight;
  return (
    <Pressable className="r2l-fs is-priced" haptic="tick" disabled={!onFlight}
      aria-label={t(fs.estimate ? 'tf.r2.flightEstAria' : 'tf.r2.flightAria', { eur: money(eur, lang) })} onClick={() => onFlight?.(trip)}>
      <i aria-hidden="true"><Icon size={size} /></i>
      <b aria-hidden="true"><span className="money">{money(eur, lang)}</span>
        {(fs.estimate || offDays) && <small>{[fs.estimate ? t('tf.r2.estimate') : '', offDays ? t('tf.card.flightOn', { date: offDays }) : ''].filter(Boolean).join(', ')}</small>}
      </b>
    </Pressable>
  );
}

/** Bed or food: its icon on a tint, its figure; nothing when not priced. */
function Part({ kind, eur, small = false }) {
  const { t, lang } = useI18n();
  if (eur == null) return null;
  return (
    <span className="r2l-part" aria-label={t(`tf.r2.${kind}Aria`, { eur: money(eur, lang) })} role="img">
      <i aria-hidden="true"><Line name={kind} size={small ? 16 : 18} /></i>
      <b className="money" aria-hidden="true">{money(eur, lang)}</b>
    </span>
  );
}

/** What both cards share: the name, its link, the heart, the menu, the tick. */
function useCard({ trip, destinations, onOpen, compare, keep }) {
  const { t, lang } = useI18n();
  const linkRef = useRef(null);
  const name = tripName(trip, destinations, lang, usePlaceNamesOf());
  const open = () => {
    const el = linkRef.current;
    // Focus first, so closing the trip returns here (useFocusTrap).
    el?.focus({ preventScroll: true });
    onOpen(trip, el);
  };
  const onCardClick = (e) => {
    if (e.target.closest('button, a, input, label, [role="menu"], [role="dialog"]')) return;
    haptic('tick');
    open();
  };
  const heart = keep && (
    <IconButton tone="photo" className={`r2l-heart r2l-glass${keep.kept ? ' is-kept' : ''}`} pressed={keep.kept}
      label={t('tf.keep.one', { name })} haptic="confirm"
      onClick={(e) => {
        // The save pops (the kit's .hs-pop) at the traveller's own tap, never at first paint.
        const el = e.currentTarget;
        el.classList.remove('hs-pop'); void el.offsetWidth; el.classList.add('hs-pop');
        keep.onKeep(trip);
      }}>
      {keep.kept ? <HouseIcon.heartSolid size={18} /> : <Line name="heart" size={18} />}
    </IconButton>
  );
  const menu = (tone) => keep && (keep.onMore || keep.onLess) && (
    <CardMenu name={name} tone={tone} className="r2l-dots"
      onMore={keep.onMore ? () => keep.onMore(trip) : null} onNot={keep.onLess ? () => keep.onLess(trip) : null} />
  );
  const ticked = Boolean(compare?.ticked);
  const tick = compare && (
    <Pressable className={`r2l-cmp${ticked ? ' is-on' : ''}`} role="checkbox" aria-checked={ticked} haptic="tick"
      aria-label={t('tf.card.compareOne', { name })} onClick={() => compare.onToggle(trip.id)}>
      <span className="r2l-cmp-box" aria-hidden="true">{ticked && <HouseIcon.check size={13} />}</span>
      <span aria-hidden="true">{t('tf.card.compare')}</span>
    </Pressable>
  );
  return { name, linkRef, open, onCardClick, heart, menu, tick, ticked };
}

/** The name as the card's link (T870: the trip page has its own address). */
function NameLink({ trip, name, refCb, open, label, className }) {
  return (
    <a className={className} href={`#tf=${encodeURIComponent(trip.id)}`} ref={refCb} aria-label={label}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
        e.preventDefault();
        open();
      }}>
      {name}
    </a>
  );
}

const leadPhoto = (trip, destinations) => tripPhotos(trip, destinations)[0] || { url: null, city: trip.country, iso2: trip.iso2 };

/** A card's tag on the photo: "De reis die je plande" wins over "Past het best". */
/** A name's size class on a photo: long names shrink, never cut (owner-eye 2). */
const longestWord = (name) => Math.max(0, ...String(name).split(/[\s,-]+/).map((w) => w.length));
const nameFit = (name) => {
  // The longest word decides first: a word is never split (owner-eye 2).
  const word = longestWord(name);
  if (word >= 13) return ' is-xs';
  if (word >= 10 || name.length > 24) return ' is-long';
  return name.length > 12 ? ' is-mid' : '';
};
// The swipe card's name stands left of the stub, in a narrower column.
const deckFit = (name) => {
  const word = longestWord(name);
  if (word >= 12) return ' is-xs';
  if (word >= 8 || name.length > 24) return ' is-long';
  return name.length > 12 || word >= 7 ? ' is-mid' : '';
};

function PhotoTag({ feat, marked }) {
  const { t } = useI18n();
  if (!feat && !marked) return null;
  return <span className="r2l-tag">{t(marked ? 'tf.card.planned' : 'tf.card.bestFit')}</span>;
}

export const ListCard = React.forwardRef(function ListCard({ trip, destinations, settings = null, feat = false, marked = false, onOpen, compare = null, keep = null, onFlight = null, onGround = null }, ref) {
  const { t, lang } = useI18n();
  const c = useCard({ trip, destinations, onOpen, compare, keep });
  const f = cardFigures(trip, settings);
  const total = f.total != null ? money(f.total, lang) : null;
  const unit = t(f.unitKey, { n: f.head });
  const photo = leadPhoto(trip, destinations);
  const setRefs = (el) => { c.linkRef.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el; };
  return (
    <article className={`r2l-card${c.ticked ? ' is-ticked' : ''}${marked ? ' is-marked' : ''}`} onClick={c.onCardClick}>
      <div className="r2l-ph">
        <HeroImage url={photo.url} city={photo.city} iso2={photo.iso2} className="r2l-img" maxWidth={480} ratio={[3, 4]} sizes="(min-width: 768px) 180px, 136px" />
        {c.heart}
        {/* The owner's crop: on a 136 px photo the tag ran under the heart, so it
            stands in the bottom stack, over the name; the top holds only the heart. */}
        <span className="r2l-nm">
          <PhotoTag feat={feat} marked={marked} />
          <h3 className={`r2l-name${nameFit(c.name)}`}><NameLink trip={trip} name={c.name} refCb={setRefs} open={c.open}
            label={t('tf.card.openTrip', { name: c.name, price: total || t('money.onRequest'), unit })} className="r2l-open" /></h3>
          <span className="r2l-ctry"><span className="r2l-flag"><CountryFlag country={trip.iso2} size={14} /></span>{countryLabel(trip, lang)}</span>
        </span>
      </div>
      <div className="r2l-col">
        <div className="r2l-top">
          <p className="r2l-fig">
            {total ? <b className="money">{total}</b> : <b className="is-none">{t('price.notMeasured')}</b>}
            {total && <small>{unit}</small>}
          </p>
          {c.menu('surface')}
        </div>
        <div className="r2l-parts">
          <Part kind="bed" eur={f.bed} small />
          <Part kind="food" eur={f.food} small />
        </div>
        <FlightSlot trip={trip} fs={f.fs} eur={f.flight} name={c.name} onFlight={onFlight} onGround={onGround} small />
        <div className="r2l-foot">
          {c.tick}
          <span className="r2l-go" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
        </div>
      </div>
    </article>
  );
});

export const SwipeCard = React.forwardRef(function SwipeCard({ trip, destinations, settings = null, feat = false, marked = false, onOpen, compare = null, keep = null, onFlight = null, onGround = null, current = false }, ref) {
  const { t, lang } = useI18n();
  const c = useCard({ trip, destinations, onOpen, compare, keep });
  const f = cardFigures(trip, settings);
  const total = f.total != null ? money(f.total, lang) : null;
  const unit = t(f.unitKey, { n: f.head });
  const photo = leadPhoto(trip, destinations);
  const nights = Number.isFinite(trip.nights) ? t('tf.keep.nights', { n: trip.nights }) : '';
  const span = [trip.dates ? dateSpan(t, trip.dates.out, trip.dates.back, lang) : '', nights].filter(Boolean).join(', ');
  const setRefs = (el) => { c.linkRef.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el; };
  return (
    <article className={`r2s-card${c.ticked ? ' is-ticked' : ''}${current ? ' is-current' : ''}`} onClick={c.onCardClick}>
      <div className="r2s-ph">
        <HeroImage url={photo.url} city={photo.city} iso2={photo.iso2} className="r2s-img" maxWidth={720} ratio={[4, 5]} sizes="(min-width: 768px) 420px, 82vw" />
        <PhotoTag feat={feat} marked={marked} />
        <span className="r2s-acts">{c.heart}{c.menu('photo')}</span>
        <span className="r2s-nm">
          {span && <small>{span}</small>}
          <h3 className={`r2s-name${deckFit(c.name)}`}><NameLink trip={trip} name={c.name} refCb={setRefs} open={c.open}
            label={t('tf.card.openTrip', { name: c.name, price: total || t('money.onRequest'), unit })} className="r2l-open" /></h3>
          <span className="r2l-ctry"><span className="r2l-flag"><CountryFlag country={trip.iso2} size={14} /></span>{countryLabel(trip, lang)}</span>
        </span>
        {total && (
          <span className="r2s-stub">
            <b className="money">{total}</b>
            <small>{unit}</small>
            {f.day != null && (
              <>
                <span className="r2s-perf" aria-hidden="true" />
                <b className="money r2s-day">{money(f.day, lang)}</b>
                <small className="r2s-dayu">{t(f.head === 1 ? 'tf.r2.perDay' : 'tf.r2.perDayPP')}</small>
              </>
            )}
          </span>
        )}
      </div>
      <div className="r2s-parts">
        <Part kind="bed" eur={f.bed} />
        <Part kind="food" eur={f.food} />
        <FlightSlot trip={trip} fs={f.fs} eur={f.flight} name={c.name} onFlight={onFlight} onGround={onGround} />
      </div>
      <div className="r2s-foot">
        {c.tick}
        <span className="r2s-see" aria-hidden="true">{t('tf.r2.see')}<i><HouseIcon.arrow size={18} /></i></span>
      </div>
    </article>
  );
});

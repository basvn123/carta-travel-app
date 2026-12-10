import React, { useRef, useState } from 'react';
import { MiniRoute } from './atlas/MiniRoute.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { ChevronRightIcon, ChevronDownIcon, ArrowDownIcon, ArrowUpIcon } from '../../components/Icons.jsx';
import { BadgesSheet } from './BadgesSheet.jsx';
import { formatMoney } from '../../lib/money.js';
import { RateTrip } from './TripParts.jsx';
import { activeLocale } from '../../lib/localeState.js';
import { EuropeMap } from './atlas/AtlasPlate.jsx';
import { CardMenu } from './parts.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { SectHead, Silhouette } from './atlas/Ink.jsx';
import { ListCard, Notch, Fig, LineIcon } from './ListCard.jsx';
import { Button } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';

/**
 * The parts of Your Europe with a record (G12 Phase E), drawn as the
 * approved reference: the year bars, the months, what the trips cost, the
 * four extremes, the trip log, the milestone badges, the year card preview
 * and the past trips. Charts are SVG at the column's real width (measured),
 * so text never scales; every colour comes from tokens in 72-atlas.css.
 * K1 round 2 redrew the two charts as paper cards in HTML and SVG at a
 * fixed size (73-mytrips-reel.css).
 */

export function Sect({ title, count = null, action = null, full = false, children, id, className = '' }) {
  return (
    <section className={`atlas-sect${full ? ' is-full' : ''}${className ? ` ${className}` : ''}`} aria-labelledby={id}>
      <SectHead id={id} title={title} count={count} action={action} />
      {children}
    </section>
  );
}

/**
 * The badges as one door row (K1, reel tabs v2, checkpoint E, P37): the
 * name, how many are earned, "See them"; the sheet holds every badge with
 * its fact line (before: round stamps, a tap showed the line under them).
 */
export function BadgesRow({ items }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  return (
    <>
      <Pressable ref={ref} className="mte-door" data-mte="badges" haptic="tick" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <i className="mte-door-ic" aria-hidden="true"><HouseIcon.medal size={20} /></i>
        <span className="mte-door-t">{t('mte.badges')}<small>{t('mt.nOf', { n: items.filter((b) => b.earned).length, total: items.length })}</small></span>
        <span className="mte-door-end">{t('mte.seeThem')}<ChevronRightIcon size={16} /></span>
      </Pressable>
      {open && <BadgesSheet items={items} anchorRef={ref} onClose={() => { setOpen(false); ref.current?.focus(); }} />}
    </>
  );
}

/** The year card as one row (K1, checkpoint E): "Your {year} card", Adjust
 *  opens the studio, Share shares it. The example card offers Download only
 *  (it is not the traveller's year). The preview lives in the studio. */
export function YearCardRow({ year = null, onEdit, onShare, busy = false, example = '' }) {
  const { t } = useI18n();
  return (
    <div className="mte-door is-yc" data-mte="year-card" role="group" aria-labelledby="mte-yc-t">
      <i className="mte-door-ic" aria-hidden="true"><HouseIcon.picture size={20} /></i>
      <span className="mte-door-t" id="mte-yc-t">{year != null ? t('mte.yearCardN', { year }) : t('mt.yearCard')}</span>
      <span className="mte-door-two">
        <Button variant="secondary" size="sm" className="mte-mini" haptic="tick" onClick={onEdit}>{t('mte.adjust')}</Button>
        <Button variant="secondary" size="sm" className="mte-mini" haptic="tick" onClick={onShare} aria-busy={busy}
          iconStart={example ? null : <HouseIcon.sharePlane size={16} />}>
          {example ? t('mt.download') : t('mt.share')}
        </Button>
      </span>
    </div>
  );
}

// Bed and food in the card's own line icons, so the split reads as the card does.
const LineBed = ({ size }) => <LineIcon name="bed" size={size} />;
const LineFood = ({ size }) => <LineIcon name="food" size={size} />;
const SPEND_ICON = {
  stay: LineBed, food: LineFood, flights: HouseIcon.flight, transport: HouseIcon.train,
  activities: HouseIcon.ticket, other: HouseIcon.coin,
};
const SPEND_ORDER = ['stay', 'food', 'flights', 'transport', 'activities', 'other'];

/** Whole parts that add up to the whole total exactly: the unit left over by
 *  rounding goes to the largest part (honest numbers: no rounding line). */
function spendParts(byCat, total) {
  const rows = SPEND_ORDER.filter((c) => Number(byCat?.[c]) > 0).map((c) => ({ cat: c, v: Math.round(byCat[c]), raw: byCat[c] }));
  if (!rows.length) return rows;
  const diff = Math.round(total) - rows.reduce((s, r) => s + r.v, 0);
  if (diff) rows.reduce((a, b) => (b.raw > a.raw ? b : a)).v += diff;
  return rows.sort((a, b) => b.v - a.v);
}

/** A trip's grade as a ring beside its figure (owner 2026-12-09: "the rating
 *  in the corner, with a circle, to save space"): the arc lit as far as the
 *  grade goes out of ten, the number inside; the best trip's ring carries a
 *  star. Without a grade, a dashed ring with a plus that opens the ten taps. */
function GradeRing({ grade, best = false, open = false, onOpen = null }) {
  const { t } = useI18n();
  const r = 16;
  const c = 2 * Math.PI * r;
  if (grade == null) {
    if (!onOpen) return null;
    return (
      <Pressable className="mte-pc-ring is-give" data-mte="give-grade" haptic="tick" aria-expanded={open} aria-label={t('mt.giveGrade')} onClick={onOpen}>
        <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r={r} className="is-bg" /></svg>
        <HouseIcon.plus size={16} />
      </Pressable>
    );
  }
  return (
    <span className="mte-pc-ring" data-mte="grade" role="img" aria-label={t('mt.gradeAria', { n: grade })}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={r} className="is-bg" />
        <circle cx="20" cy="20" r={r} className="is-fg" style={{ strokeDasharray: `${(c * Math.min(grade, 10)) / 10} ${c}` }} />
      </svg>
      <b className="num" aria-hidden="true">{grade}</b>
      {best && <i className="mte-pc-best" aria-hidden="true"><HouseIcon.star size={11} /></i>}
    </span>
  );
}

/**
 * One past trip as the list card (K1, owner 2026-12-09, round 8 on the round 7
 * skeleton): the photo with the trip, its flags and month, who came along in
 * its corner; beside it, never taller than the photo, what it cost a person
 * with the grade ring on the same row (or Not yet), the nights, then the cost
 * a night with the gap to the estimate on its right, and at the foot
 * "Verdeling" as a link with its icons, which opens the split as a plain list
 * under the card that adds up to the figure. A trip without its cost has one
 * button to add it.
 */
export function PastCard({
  x, top = false, withYear = false, rateOpen = false, onRateOpen, onRate, onLift = null, geo = null, trip = null,
}) {
  const { t } = useI18n();
  const [split, setSplit] = useState(false);
  const when = [monthLong(x.start), withYear && x.year ? x.year : ''].filter(Boolean).join(' ');
  const pp = Number.isFinite(x.spendPP) && x.spendPP > 0 ? x.spendPP : null;
  const night = pp != null && x.nights > 0 ? pp / x.nights : null;
  const parts = pp != null ? spendParts(x.spendByCat || {}, pp) : [];
  const lift = onLift ? {
    onMouseEnter: () => onLift(x.id), onMouseLeave: () => onLift(''), onFocus: () => onLift(x.id), onBlur: () => onLift(''),
  } : {};
  const media = !x.img && geo && trip?.stops?.length ? <MiniRoute geo={geo} trip={trip} /> : null;
  const moved = x.vs != null && Math.round(x.vs) !== 0;
  const splitId = `mte-pc-split-${String(x.id).replace(/[^\w-]/g, '_')}`;
  const graded = x.grade != null;
  const faces = x.crewFaces || [];
  return (
    <ListCard
      id={`pc-${String(x.id).replace(/[^\w-]/g, '_')}`}
      className={`mte-pc${top ? ' is-best' : ''}`}
      img={x.img}
      media={media}
      title={x.title}
      iso2={x.iso2}
      flags={(x.flags || []).slice(0, 3)}
      sub={when}
      onOpen={x.onOpen}
      wrap={lift}
      pill={pp != null ? <Notch><b className="num" data-mte="past-cost">{formatMoney(pp)}</b></Notch> : <Notch none>{t('mte.notYet')}</Notch>}
      badge={<GradeRing grade={graded ? x.grade : null} best={top} open={rateOpen} onOpen={onRate ? onRateOpen : null} />}
      corner={faces.length > 0 ? (
        <span className="mte-pc-who" role="img" aria-label={t('mt.pcWith', { names: x.crewText || faces.map((f) => f.name).join(', ') })}>
          {faces.map((f) => <i key={f.id || f.name} className="mt-face" aria-hidden="true">{f.initials}</i>)}
        </span>
      ) : null}
      head={<p className="mte-lc-unit">{t(pp != null ? 'mt.pcPerPerson' : 'mt.pcCostPP')}</p>}
      mid={(
        <div className="mte-pc-figs">
          {x.nights > 0 && <Fig icon="moon"><b>{t(x.nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: x.nights })}</b></Fig>}
          {/* Owner 2026-12-09: the gap to the estimate stands right of the cost a night, so the column stays within the photo. */}
          {night != null && (
            <div className="mte-pc-pair" data-mte="past-night">
              <p><b className="num">{formatMoney(night)}</b><small>{t('mt.pcNightL')}</small></p>
              {moved && (
                <p className={`mte-pc-vs${x.vs < 0 ? ' is-under' : ' is-over'}`}>
                  <b className="num" aria-hidden="true">{x.vs < 0 ? <ArrowDownIcon size={12} /> : <ArrowUpIcon size={12} />}{formatMoney(Math.abs(x.vs))}</b>
                  <small aria-hidden="true">{t(x.vs < 0 ? 'mt.vsUnderL' : 'mt.vsOverL')}</small>
                  <span className="sr-only">{t(x.vs < 0 ? 'mt.vsUnder' : 'mt.vsOver', { price: formatMoney(Math.abs(x.vs)) })}</span>
                </p>
              )}
            </div>
          )}
        </div>
      )}
      menuActions={x.menuActions || []}
      onRemove={x.onRemove}
      removeLabel={x.removeLabel}
      acts={pp == null ? (
        // As wide as the facts block above it, a little apart from it (owner 2026-12-09: "more aligned").
        x.onOpen ? <Button className="mte-pc-addcost" block size="sm" variant="primary" haptic="tick" iconStart={<HouseIcon.plus size={14} />} onClick={x.onOpen}>{t('mt.pcAddCost')}</Button> : null
      ) : parts.length > 0 ? (
        // "Verdeling" without the white pill (owner 2026-12-09): a link with the parts' icons and a chevron.
        <Pressable className="mte-pc-splitbtn" haptic="tick" aria-expanded={split} aria-controls={splitId} onClick={() => setSplit((v) => !v)}>
          <span className="mte-pc-splitic" aria-hidden="true">{parts.slice(0, 3).map((p) => { const I = SPEND_ICON[p.cat]; return <i key={p.cat}><I size={14} /></i>; })}</span>
          {t('mt.pcSplit')}
          <ChevronDownIcon size={16} />
        </Pressable>
      ) : null}
      after={(
        <>
          {split && parts.length > 0 && (
            <ul className="mte-pc-parts" id={splitId}>
              {parts.map((p) => {
                const I = SPEND_ICON[p.cat] || HouseIcon.coin;
                return (
                  <li key={p.cat}>
                    <I size={18} />
                    <span className="mte-pc-pl">{t(`saved.pastSpend_${p.cat}`)}</span>
                    <b className="num">{formatMoney(p.v)}</b>
                  </li>
                );
              })}
              <li className="is-total"><span aria-hidden="true" /><span className="mte-pc-pl">{t('saved.pastTotal')}</span><b className="num">{formatMoney(pp)}</b></li>
            </ul>
          )}
          {rateOpen && !graded && onRate && (
            <div className="mt-pgrid-open atlas-ratebox"><RateTrip title={x.title} onRate={onRate} /></div>
          )}
          {x.below && <div className="mt-pgrid-open">{x.below}</div>}
        </>
      )}
    />
  );
}

/**
 * One year of past trips (K1, owner 2026-12-09, comp round 5c, replacing the
 * swiped full-width photos of 2026-12-08): the year, then its trips as list
 * cards, the newest first; two a row from the tablet up.
 */
export function PastYear({
  year, rows, rateId = '', onRateOpen, onRate, onLift = null, geo = null, trips = [], bestGrade = -1,
}) {
  const cards = [...rows].sort((a, b) => String(b.start || '').localeCompare(String(a.start || '')));
  return (
    <div className="atlas-pyear mt-pyear mte-pyear" data-mte="past-year">
      <h4 className="mte-pyear-h">{year}</h4>
      <div className="mte-lcards" role="list">
        {cards.map((x) => (
          <div role="listitem" className="mte-lcards-li" key={x.id}>
            <PastCard
              x={x}
              top={x.grade != null && x.grade === bestGrade}
              rateOpen={rateId === x.id}
              onRateOpen={() => onRateOpen?.(x.id)}
              onRate={onRate}
              onLift={onLift}
              geo={geo}
              trip={trips.find((tr) => tr.id === x.id) || null}
            />
          </div>
        ))}
      </div>
    </div>
  );
}


/** "September": the open trip's month in full, as the picture writes it. */
const monthLong = (iso) => {
  if (!iso) return '';
  try { return new Intl.DateTimeFormat(activeLocale(), { month: 'long', timeZone: 'UTC' }).format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)); } catch { return ''; }
};

/**
 * The country sheet (K1 commit 9, `mytrips-country.png`; a tap on a country
 * on Your Europe's map, or its name in Countries as a list): the shape in
 * its year's tone, the flag, the name and the last year there; three
 * figures (trips, nights, saved places); a day as the traveller logged it
 * and as Viantra prices it now, each "Not yet" when unknown; Plan a trip
 * to it as the one pill, Show my saved places as the quiet line. A hand
 * mark is set or taken off here too, unless a trip put the country on the map.
 *   info { cc, name, years, trips, nights, hand, saved, dayYou, dayNow, canToggle, been, tone }
 */
export function CountrySheet({ info, geo = null, onClose, onToggle, onShowSaved, onPlan }) {
  const { t } = useI18n();
  const shape = geo?.countries?.find((c) => c.cc === info.cc)?.d || '';
  const last = info.years.length ? t('mte.lastThere', { year: info.years[info.years.length - 1] }) : info.hand ? t('mt.ctyByHand') : '';
  const perDay = (v) => (Number.isFinite(v) ? `${formatMoney(v)} ${t('mt.aPerson')}` : t('mt.ctyNotYet'));
  const fig = (v, one, many, key) => (
    <div className="mte-cty-f" data-mte={key}><b>{v}</b><small>{t(v === 1 ? one : many)}</small></div>
  );
  return (
    <SheetShell
      title={(
        <>
          {shape && <Silhouette d={shape} className={`mte-cty-shape${info.tone ? ` ${info.tone}` : ''}`} />}
          <CountryFlag country={info.cc} size={40} className="mte-cty-flag" />
          <span className="mte-cty-name">{info.name}</span>
          {last && <small className="mte-cty-last">{last}</small>}
        </>
      )}
      onClose={onClose}
      labelId="mt-cty-title"
      width={480}
      className="mte-menu-sheet mte-cty"
    >
      {/* Owner 2026-12-09: trips, nights and your day there as the three
          figures; the saved count moved to its button. */}
      <div className="mte-cty-f3">
        {fig(info.trips, 'mte.fTrip1', 'mte.fTripN', 'trips')}
        {fig(info.nights, 'mte.fNight1', 'mte.fNightN', 'nights')}
        <div className="mte-cty-f" data-mte="day">
          {Number.isFinite(info.dayYou) ? <b>{formatMoney(info.dayYou)}</b> : <b className="is-ny">{t('mt.ctyNotYet')}</b>}
          <small>{t('mte.fDayYou')}</small>
        </div>
      </div>
      <div className="mte-cty-now">
        <span>{t('mte.dayNow')}</span><b>{perDay(info.dayNow)}</b>
      </div>
      <Button variant="primary" go block haptic="confirm" className="mte-cty-plan" onClick={onPlan}>{t('mte.planTo', { country: info.name })}</Button>
      {/* Two real buttons that say what they do (owner 2026-12-09): the map
          mark (fixed when a trip put the country there), and the saved
          places here, shown only when there are some. */}
      {(info.canToggle || info.been || info.saved > 0) && (
        <div className="mte-cty-acts">
          {info.canToggle ? (
            <Pressable
              className={`mte-cty-act${info.been ? ' is-on' : ''}`}
              haptic="tick"
              aria-pressed={info.been}
              onClick={() => onToggle?.(info.cc)}
            >
              {info.been ? <HouseIcon.check size={18} /> : <HouseIcon.pin size={18} />}
              {t(info.been ? 'mte.onMap' : 'mte.beenHere')}
            </Pressable>
          ) : info.been ? (
            <span className="mte-cty-act is-fixed"><HouseIcon.check size={18} />{t('mte.onMapTrip')}</span>
          ) : null}
          {info.saved > 0 && (
            <Pressable className="mte-cty-act" haptic="tick" onClick={onShowSaved} aria-label={t(info.saved === 1 ? 'mte.showSaved1' : 'mte.showSavedN', { n: info.saved })}>
              <HouseIcon.bookmark size={18} />{t('mte.savedHere')} <em>{info.saved}</em>
            </Pressable>
          )}
        </div>
      )}
    </SheetShell>
  );
}

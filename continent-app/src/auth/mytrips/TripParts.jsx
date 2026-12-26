import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import {
  CalendarIcon, ChevronRightIcon, ChevronDownIcon, EyeIcon, CloseIcon,
  PersonIcon, FriendsIcon, PlusIcon, EuroIcon, MoonIcon, GlobeIcon, CameraIcon,
} from '../../components/Icons.jsx';
import { priceUnit, setSpan, setPeople, stepNights, MAX_PEOPLE } from '../../lib/price/priceView.js';
import { Frame2 } from './atlas/Ink.jsx';
import { tokenMs } from '../../lib/motion.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { LineIcon } from './ListCard.jsx';
import { LoopGlyph } from './cardGlyphs.jsx';

/* Reizen (G12, Phase C): the parts of the approved reference's Trips tab
   that the trip card, the rows and the panel share. */

/** A trip's figure in the traveller's chosen unit (the "Prijzen tonen"
 *  setting), from tripFigure(): a day or the whole trip, one person or the
 *  trip's own party. Whole trips use the engine's own totals, so the figure
 *  is never a day multiplied back up. Null without a figure. */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper the panel shares
export function tripInUnit(figure, choices) {
  if (!figure || figure.noBed) return null;
  const u = priceUnit(choices);
  const party = Math.max(1, figure.party || 1);
  if (u.span === 'trip') return u.group ? figure.total : figure.perPerson;
  const day = figure.perPersonDay;
  return Number.isFinite(day) ? day * (u.group ? party : 1) : null;
}

/** The unit in words: "Per dag, 1 persoon". */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper the panel shares
export function unitWords(t, choices, party = null) {
  const u = priceUnit(choices);
  const n = party || u.seats;
  if (u.span === 'trip') return u.group ? t('mt.unitTripGroup', { n }) : t('mt.unitTripPp');
  return u.group ? t('mt.unitDayGroup', { n }) : t('mt.unitDayPp');
}

/** The unit beside a figure on a photo or the stub, short: "for two",
 *  "a day, a person". The same setting unitWords says in full. */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper the panel shares
export function unitShort(t, choices, party = null) {
  const u = priceUnit(choices);
  const n = party || u.seats;
  if (u.span === 'trip') return !u.group ? t('mte.unitTripPp') : n === 2 ? t('mte.unitTripTwo') : t('mte.unitTripGroup', { n });
  return !u.group ? t('mte.unitDayPp') : n === 2 ? t('mte.unitDayTwo') : t('mte.unitDayGroup', { n });
}

/** Closes a small popover on an outside press or Escape. */
function useDismiss(open, setOpen, box) {
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', off, true);
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', key, true); };
  }, [open, setOpen, box]);
}

/**
 * "Voor 1 persoon" / "Voor N personen" (G12 polish): one button and a short
 * menu, 1 to 4 and a stepper for more. It writes the People setting and the
 * unit together (priceView.setPeople), the setting Explore reads, so 1 reads
 * per person and N reads the group of N everywhere.
 */
export function PeopleButton({ choices, setChoices }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useDismiss(open, setOpen, box);
  const n = priceUnit(choices).n;
  const set = (k, close = true) => { setChoices?.(setPeople(k)); if (close) setOpen(false); };
  const label = n === 1 ? t('mt.forOne') : t('mt.forN', { n });
  return (
    <span className="mt-who" ref={box}>
      <Pressable className="mt-whobtn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {n === 1 ? <PersonIcon size={16} /> : <FriendsIcon size={16} />}<b>{label}</b><ChevronDownIcon size={14} />
      </Pressable>
      {open && (
        <span className="mt-who-menu" role="group" aria-label={t('mt.pricesFor')}>
          <span className="mt-who-h" aria-hidden="true">{t('mt.pricesFor')}</span>
          {[1, 2, 3, 4].map((k) => (
            <Pressable key={k} aria-pressed={n === k} onClick={() => set(k)}>
              {k === 1 ? <PersonIcon size={16} /> : <FriendsIcon size={16} />}
              {k === 1 ? t('mt.onePerson') : t('mt.nPeople', { n: k })}
              <small>{t(k === 1 ? 'mt.unitEach' : 'mt.unitGroup')}</small>
            </Pressable>
          ))}
          <span className="mt-who-step">
            <span>{t('mt.morePeople')}</span>
            <Pressable aria-label={t('mt.oneLess')} disabled={n <= 1} onClick={() => set(n - 1, false)}><span className="atlas-minus" aria-hidden="true" /></Pressable>
            <b aria-live="polite">{n}</b>
            <Pressable aria-label={t('mt.oneMore')} disabled={n >= MAX_PEOPLE} onClick={() => set(n + 1, false)}><PlusIcon size={14} /></Pressable>
          </span>
        </span>
      )}
    </span>
  );
}

/**
 * The compact price control: [Per dag | Hele reis], the People button and,
 * for Hele reis, the nights stepper. It writes the one "Prijzen tonen"
 * setting Explore writes, through lib/price/priceView.
 */
export function PriceControl({ choices, setChoices, withNights = true }) {
  const { t } = useI18n();
  const u = priceUnit(choices);
  const set = (fn) => setChoices?.(fn);
  return (
    <div className="atlas-pricectl" role="group" aria-label={t('ac.showPrices')}>
      <Frame2
        label={t('mt.spanGroup')}
        options={[['day', t('mt.perDay')], ['trip', t('mt.wholeTrip')]]}
        value={u.span}
        onChange={(v) => set(setSpan(v))}
      />
      <PeopleButton choices={choices} setChoices={setChoices} />
      {withNights && u.span === 'trip' && (
        <span className="atlas-nights" role="group" aria-label={t('mt.nightsGroup')}>
          <span>{t('mt.nightsShort', { n: u.nights })}</span>
          <Pressable aria-label={t('mt.nightLess')} onClick={() => set(stepNights(-1))}><span className="atlas-minus" aria-hidden="true" /></Pressable>
          <Pressable aria-label={t('mt.nightMore')} onClick={() => set(stepNights(1))}><PlusIcon size={14} /></Pressable>
        </span>
      )}
    </div>
  );
}

/**
 * "Prijzen tonen" as a sheet, opened from the plate or a unit button. Owner
 * 2026-12-08 ("what is that white screen"): the menu sheet's sand ground and
 * its rows, one setting a row with its mark on a disc: the span as a track,
 * the party, then the nights while the span is the whole trip. The same
 * controls as PriceControl, so every setting does what it did.
 */
export function UnitSheet({ choices, setChoices, onClose }) {
  const { t } = useI18n();
  const u = priceUnit(choices);
  const set = (fn) => setChoices?.(fn);
  return (
    <SheetShell title={t('ac.showPrices')} onClose={onClose} labelId="mt-unit-title" width={420} className="mte-menu-sheet mt-unit-sheet">
      <div className="mt-unit-rows" role="group" aria-label={t('ac.showPrices')}>
        <div className="mt-unit-row">
          <i aria-hidden="true"><EuroIcon size={18} /></i>
          <Frame2 className="mt-unit-span" label={t('mt.spanGroup')}
            options={[['day', t('mt.perDay')], ['trip', t('mt.wholeTrip')]]} value={u.span} onChange={(v) => set(setSpan(v))} />
        </div>
        {/* The party (owner 2026-12-08: the dropdown left the screen and was
            white): one row in the card, minus and plus round the count, the
            same 1 to MAX_PEOPLE the dropdown offered. */}
        <div className="mt-unit-row">
          <i aria-hidden="true">{u.n === 1 ? <PersonIcon size={18} /> : <FriendsIcon size={18} />}</i>
          <span className="mt-unit-name" id="mt-unit-people" aria-live="polite">
            {u.n === 1 ? t('mt.forOne') : t('mt.forN', { n: u.n })}
            <small>{t(u.n === 1 ? 'mt.unitEach' : 'mt.unitGroup')}</small>
          </span>
          <span className="mt-unit-step" role="group" aria-labelledby="mt-unit-people">
            <Pressable aria-label={t('mt.oneLess')} haptic="tick" disabled={u.n <= 1} onClick={() => set(setPeople(u.n - 1))}><span className="atlas-minus" aria-hidden="true" /></Pressable>
            <b aria-hidden="true">{u.n}</b>
            <Pressable aria-label={t('mt.oneMore')} haptic="tick" disabled={u.n >= MAX_PEOPLE} onClick={() => set(setPeople(u.n + 1))}><PlusIcon size={16} /></Pressable>
          </span>
        </div>
        {u.span === 'trip' && (
          <div className="mt-unit-row">
            <i aria-hidden="true"><MoonIcon size={18} /></i>
            <span className="mt-unit-name" id="mt-unit-nights">{t('mt.nightsGroup')}</span>
            <span className="mt-unit-step" role="group" aria-labelledby="mt-unit-nights">
              <Pressable aria-label={t('mt.nightLess')} haptic="tick" onClick={() => set(stepNights(-1))}><span className="atlas-minus" aria-hidden="true" /></Pressable>
              <b aria-live="polite">{u.nights}</b>
              <Pressable aria-label={t('mt.nightMore')} haptic="tick" onClick={() => set(stepNights(1))}><PlusIcon size={16} /></Pressable>
            </span>
          </div>
        )}
      </div>
      <Button variant="primary" block haptic="confirm" className="mt-unit-done" onClick={onClose}>{t('saved.done')}</Button>
    </SheetShell>
  );
}

/**
 * The price view as two buttons (owner 2026-12-22, note 86 (16), comp phone
 * 05): what a figure covers and for how many people, each a pill with its
 * swap disc. Both open Show prices; a name is the words it shows plus that.
 */
export function UnitButton({ choices, onOpen }) {
  const { t } = useI18n();
  const u = priceUnit(choices);
  const span = t(u.span === 'trip' ? 'mt.wholeTrip' : 'mt.perDay');
  const people = u.n === 1 ? t('mt.onePerson') : t('mt.nPeople', { n: u.n });
  const pill = (key, icon, label) => (
    <Pressable className="rz-pv-b" data-mte={`unit-${key}`} haptic="tick" aria-haspopup="dialog" onClick={onOpen}>
      {icon}
      <span>{label}</span>
      <i aria-hidden="true"><LoopGlyph size={16} /></i>
      {/* The name is the words on the pill plus what it opens (axe label-content-name-mismatch). */}
      <span className="sr-only">{`. ${t('ac.showPrices')}`}</span>
    </Pressable>
  );
  return (
    // Long words (Tout le voyage, Ganze Reise) give up the lead icons on a phone, never a letter.
    <div className={`rz-pv${span.length + people.length > 20 ? ' is-long' : ''}`} data-mte="unit">
      {pill('span', <CalendarIcon size={18} />, span)}
      {pill('people', u.n === 1 ? <PersonIcon size={18} /> : <LineIcon name="people" size={18} />, people)}
    </div>
  );
}

/** "After {trip}", collapsed: what this trip will add to Your Europe. A
 *  door row under the steps (K1, reel tabs v2, checkpoint E). */
export function AfterTrip({ country = '', nights = 0, onEurope, title = '' }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rows = [
    country ? { k: 'c', icon: <GlobeIcon size={16} />, text: t('mt.afterCountry', { country }) } : null,
    { k: 'm', icon: <CameraIcon size={16} />, text: t('mt.afterMemory') },
    { k: 'y', icon: <CalendarIcon size={16} />, text: t('mt.afterCard') },
    nights > 0 ? { k: 'n', icon: <MoonIcon size={16} />, text: t('mt.afterNights', { n: nights }) } : null,
  ].filter(Boolean);
  return (
    <div className={`mt-disc${open ? ' is-open' : ''}`}>
      <Pressable aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {title ? t('mte.afterTrip', { trip: title }) : t('mt.after')}<ChevronRightIcon size={18} className="mt-disc-chev" />
      </Pressable>
      {open && (
        <ul>
          {rows.map((r) => (
            <li key={r.k}>
              <Pressable onClick={onEurope}><span aria-hidden="true">{r.icon}</span>{r.text}</Pressable>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Example mode, sticky under the tabs. K1, checkpoint E (mytrips-small-lines):
 *  one tinted line, the eye, what it means, and the cross that closes it. */
export function ExampleBar({ onClose }) {
  const { t } = useI18n();
  return (
    <div className="mte-exbar mt-exbar" role="status">
      <EyeIcon size={18} /><span className="mte-exbar-t">{t('mte.exampleLine')}</span>
      <Pressable className="mte-exbar-x" onClick={onClose} aria-label={t('mt.exampleCloseAria')}>
        <CloseIcon size={18} />
      </Pressable>
    </div>
  );
}

/**
 * "How was {trip}?" (decision 8; K1, reel tabs v2, checkpoint E round 4):
 * the question on the trip's own photo, when it ended in a word ("Last
 * month"), ten steps five a row and the two ends named. A tap fills the
 * steps up to it from the left, then saves the grade (the panel offers Undo).
 */
export function RateTrip({ title, onRate, img = '', when = '' }) {
  const { t } = useI18n();
  const [pre, setPre] = useState(0);
  const [on, setOn] = useState(0);
  const rate = (n) => {
    if (on) return;
    setOn(n);
    // The fill is seen before the card leaves; reduced motion saves at once.
    const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => onRate(n), still ? 0 : tokenMs('--dur-2', 200));
  };
  const lit = on || pre;
  return (
    <section className="mt-rate has-photo" aria-labelledby="mt-rate-h" data-mte="rate">
      {img && <span className="mt-rate-bg" aria-hidden="true"><HeroImage url={img} city={title} className="mt-rate-img" maxWidth={960} ratio={[16, 9]} sizes="(min-width: 1024px) 620px, 100vw" /></span>}
      <div className="mt-rate-h">
        {when && <span className="mt-rate-when">{when}</span>}
        <b id="mt-rate-h">{t('mt.rateQ', { trip: title })}</b>
      </div>
      <div className="mt-rate-scale" role="group" aria-labelledby="mt-rate-h" onMouseLeave={() => setPre(0)}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <Pressable
            key={n}
            haptic="confirm"
            className={n <= lit ? (on ? 'is-on' : 'is-pre') : undefined}
            aria-label={t('mt.rateN', { n })}
            onMouseEnter={() => setPre(n)}
            onFocus={() => setPre(n)}
            onBlur={() => setPre(0)}
            onClick={() => rate(n)}
          >{n}</Pressable>
        ))}
      </div>
      <p className="mte-rate-ends" aria-hidden="true"><span>{t('mte.rateLow')}</span><span>{t('mte.rateHigh')}</span></p>
    </section>
  );
}

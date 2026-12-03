import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { PersonIcon } from '../../components/Icons.jsx';
import { formatMoney } from '../../lib/money.js';
import { CardMenu, Faces, whenText } from './parts.jsx';
import { MenuSheet, MenuRow } from './MenuSheet.jsx';

/**
 * The next trip as its ticket (K1, reel tabs v2, checkpoint E round 4,
 * `mytrips-trips.png`): the photo edge to edge with "Next trip", Share and
 * More on it, the dates over the name and who is going on the dark fade, and
 * one stub cut over its foot: the days to go and, under the tear, the price
 * in the chosen unit. The price half is the Show prices button (it was the
 * plate on the photo). The photo and the name open the trip.
 *
 * Share is one sheet: the route as an image, invite or share, the receipt
 * image. More keeps Edit, Plan the days and Remove.
 */
export function TripTicket({
  id = '', title, img, iso2, countdown = null, when, dates, nights, figure,
  people = [], crewLine = '', party = null, tag = '',
  onOpen, menuActions = [], onRemove, removeLabel,
  plateValue = null, unitShort = '', onUnit = null,
  onImage = null, onShare = null, onReceipt = null, example = false,
  stubTop = null, capText = '', topExtra = null, today = false,
}) {
  const { t } = useI18n();
  const [share, setShare] = useState(false);
  const shareRef = useRef(null);
  const head = Math.max(party || 0, people.length + 1);
  // While the trip runs the photo says what it opens ("Tap to open today"), the stub "3, day of 8".
  const cap = capText || [dates, nights > 0 ? t(nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: nights }) : ''].filter(Boolean).join(', ');
  const big = stubTop || (countdown
    ? { n: countdown.n, word: t(countdown.n === 1 ? 'mte.dayToGo' : 'mte.daysToGo') }
    : null);
  const priced = figure && plateValue != null;
  return (
    <article className={`mte-hero${example ? ' is-example' : ''}${today ? ' is-today' : ''}`} aria-labelledby={`mte-hero-${id}`} data-mte="ticket">
      <div className="mte-hero-ph">
        <div className="mte-hero-media" onClick={onOpen} aria-hidden="true">
          <HeroImage url={img} city={title} iso2={iso2} className="mte-hero-img" maxWidth={960} ratio={[4, 3]}
            sizes="(min-width: 1024px) 720px, 100vw" eager />
        </div>
        <div className="mte-hero-top">
          <span className="mte-pill">{tag || t('mte.nextTrip')}</span>
          {topExtra}
          <span className="mte-sp" />
          {(onImage || onShare || onReceipt) && (
            <IconButton ref={shareRef} className="mte-disc" label={t('mte.shareTitle')} aria-haspopup="dialog" onClick={() => setShare(true)} data-mte="share">
              <HouseIcon.sharePlane size={20} />
            </IconButton>
          )}
          {!example && <CardMenu actions={menuActions} onRemove={onRemove} removeLabel={removeLabel} title={title} />}
        </div>
        <div className="mte-hero-on">
          {cap ? <p className="mte-cap">{cap}</p> : when ? <p className="mte-cap">{whenText(t, when)}</p> : null}
          <h3 className="mte-hero-name" id={`mte-hero-${id}`}>
            <Pressable onClick={onOpen}>{title}</Pressable>
          </h3>
          <p className="mte-who">
            {head > 1 && <Faces people={people} />}
            <span>{crewLine || (head > 1 ? t('saved.goingN', { n: head }) : t('saved.goingYou'))}</span>
          </p>
        </div>
      </div>
      <div className="mte-stub">
        {big && <p className="mte-stub-a"><b>{big.n}</b><small>{big.word}</small></p>}
        {priced ? (
          <Pressable className="mte-stub-b" haptic="tick" onClick={onUnit} data-mte="stub-price">
            <b>{figure.est ? '~' : ''}{formatMoney(plateValue)}</b>
            <small>{unitShort}<HouseIcon.edit size={12} /></small>
            {/* The name is the words on the stub plus what it opens (axe label-content-name-mismatch). */}
            <span className="sr-only">{`. ${t('ac.showPrices')}`}</span>
          </Pressable>
        ) : (
          <p className="mte-stub-b is-none">{t('mte.notYet')}</p>
        )}
      </div>
      {share && (
        <MenuSheet title={t('mte.shareTitle')} onClose={() => { setShare(false); shareRef.current?.focus(); }} labelId={`mte-share-${id}`}>
          {(close) => (
            <>
              {onImage && <MenuRow icon={<HouseIcon.route size={20} />} onClick={() => { close(); onImage(); }} data-share="route">{t('mte.shareRouteImage')}</MenuRow>}
              {onShare && <MenuRow icon={<HouseIcon.invite size={20} />} onClick={() => { close(); onShare(); }} data-share="invite">{t('saved.shareInvite')}</MenuRow>}
              {onReceipt && <MenuRow icon={<HouseIcon.ticket size={20} />} onClick={() => { close(); onReceipt(); }} data-share="receipt">{t('mte.receiptImage')}</MenuRow>}
            </>
          )}
        </MenuSheet>
      )}
    </article>
  );
}

const STEP_ICON = { dates: HouseIcon.whenDates, travel: HouseIcon.wayFly, beds: HouseIcon.bookedSleep, days: HouseIcon.fillDays };
const STEP_NAME = { dates: 'mt.tileDates', travel: 'mte.stepTravel', beds: 'mt.tileBeds', days: 'mt.tileDays' };

/**
 * Ready for the trip as four round steps on the ground (no card behind
 * them, owner round 1): a done step carries its tick, the next open one is
 * outlined in terracotta with what to do, the others wait on a dashed ring.
 * Each is the door ReadyTiles' tile was (`onStep`).
 */
export function TripSteps({ readiness, onStep }) {
  const { t } = useI18n();
  if (!readiness) return null;
  const sub = (s) => {
    if (s.key === 'dates') return t(s.done ? 'mte.stepSet' : 'mte.stepPickDates');
    if (s.key === 'travel') return t(s.done ? 'mte.stepBooked' : 'mte.stepBookTravel');
    if (!s.done && s.n > 0) return t('mt.tileOf', { n: s.n, of: s.of });
    if (s.key === 'beds') return t(s.done ? 'mte.stepBooked' : 'mte.stepBookBed');
    return t(s.done ? 'mte.stepPlanned' : 'mte.stepNotPlanned');
  };
  return (
    <section className="mte-steps" aria-label={t('mt.readyTitle')} data-mte="steps">
      {readiness.steps.map((s) => {
        const Icon = STEP_ICON[s.key] || HouseIcon.whenDates;
        const state = s.done ? 'ok' : s.key === readiness.next ? 'todo' : 'wait';
        return (
          <Pressable key={s.key} className={`mte-step is-${state}`} haptic="tick" onClick={() => onStep?.(s.key)} data-step={s.key}>
            <i aria-hidden="true"><Icon size={22} /></i>
            <span>
              {t(STEP_NAME[s.key] || 'mt.tileDays')}
              <small>{sub(s)}</small>
              <span className="sr-only">{`, ${t(s.done ? 'mt.stepIsDone' : 'mt.stepIsOpen')}`}</span>
            </span>
          </Pressable>
        );
      })}
    </section>
  );
}

/** The one loud pill of the next trip, pinned over the dock while its ticket shows. */
export function TripPin({ onPlanDays, onOpen }) {
  const { t } = useI18n();
  return (
    <div className="mte-pin" data-mte="pin">
      {onPlanDays
        ? <Button variant="primary" go haptic="tick" onClick={onPlanDays}>{t('mt.planTheDays')}</Button>
        : <Button variant="primary" go haptic="tick" onClick={onOpen}>{t('saved.openTrip')}</Button>}
    </div>
  );
}

/** A trip planned with someone else's account says whose it is. */
export function CoplanLine({ who }) {
  const { t } = useI18n();
  return who ? <p className="mte-coplan"><PersonIcon size={14} /> {t('coplan.ownedBy', { who })}</p> : null;
}

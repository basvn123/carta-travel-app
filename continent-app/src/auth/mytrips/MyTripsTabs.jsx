import React, { useMemo } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Chip, Blaze } from '../../components/ui/index.js';
import { CountryFlag, COUNTRY_ISO2 } from '../../components/CountryFlag.jsx';
import { ErrorBlock } from '../../components/StateBlocks.jsx';
import { Skeleton } from '../../components/ui/StateBlock.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { PlusIcon, ChevronRightIcon, EyeIcon } from '../../components/Icons.jsx';
import { countryName } from '../../lib/countryName.js';
import { tabHref } from '../../lib/urlState.js';
import { PhotoCard, PhotoCards } from './PhotoCard.jsx';
import { FriendsFan } from './FriendsFan.jsx';
import { TripTicket, TripSteps, TripPin, CoplanLine } from './TripTicket.jsx';
import { ExampleBar, AfterTrip } from './TripParts.jsx';
import { formatMoney } from '../../lib/money.js';
import { JoinsLine } from '../../together/signals.jsx';
import { SectHead } from './atlas/Ink.jsx';
import { StrokeTitle, GhostTrip, GhostCaption } from './Waiting.jsx';

/** A plain click stays in the app; a modified click opens the address. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function door(go) {
  return (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go();
  };
}

/** Does any row in a list print a day figure? The section head says the unit
 *  only then (an unpriced list has no unit to name). */
const priced = (rows) => rows.some((r) => r.fig);


/** A section of one tab: the shared head (title, a plain count, one action). */
export function Section({ title, count, action, children, id, className = '' }) {
  return (
    <section className={`mt-section ${className}`.trim()} aria-labelledby={id}>
      <SectHead id={id} title={title} count={count > 0 ? count : null} action={action} />
      {children}
    </section>
  );
}

/**
 * An empty tab: the space named, one way forward, no apology. House style
 * (2026-11): the waiting path, a dashed blaze with the space's icon beside
 * it, then the title and the action (DESIGN.md "States"; `icon` and `tone`
 * are kept for callers; the tone no longer paints a band).
 */
export function Empty({ title, line, action, icon = null, tone = 'umber' }) {
  return (
    <div className={`mt-empty is-${tone}`}>
      <div className="mt-empty-art" aria-hidden="true">
        <Blaze size="lg" state="blank" />
        {icon && <span className="mt-empty-icon">{icon}</span>}
      </div>
      <div className="mt-empty-body">
        <p className="mt-empty-title">{title}</p>
        {line && <p className="mt-empty-line">{line}</p>}
        {action && <div className="mt-empty-actions">{action}</div>}
      </div>
    </div>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export const MT_TABS = ['trips', 'saved', 'europe'];

/* ───────────────────────── Trips ───────────────────────── */

/**
 * Trips (T923): Today while a trip runs (T924), else the next trip as the
 * focal card; then Coming up and Being planned (drafts, with All in Plan),
 * day plans that belong to no trip, and friends' shared trips as one line.
 */
export function TripsTab({
  authed, configured, loading, error, onRetry, today = null, next, coming = [], planning = [], dayPlans = [],
  friendsShared, friendFaces = [], friendPhotos = [], onOpenFriends, onPlanTrip, onAllInPlan, onSignIn, signInLine = true,
  example = false, onExample = null, onExampleClose = null, rate = null, unit = null, hasPast = false, figures = null,
}) {
  const { t } = useI18n();
  const nothing = !example && !today && !next && !coming.length && !planning.length && !dayPlans.length;
  // T466: the friends line is the faces of the friends showing you a
  // trip, then the count; the whole line opens Friends.
  const friends = friendsShared > 0 && onOpenFriends
    ? <FriendsFan count={friendsShared} people={friendFaces} photos={friendPhotos} onOpen={onOpenFriends} />
    : null;
  return (
    <>
      {loading && authed ? (
        // K1: the page's own layout in grey placeholders, never a spinner.
        <div className="mt-skel" role="status" aria-busy="true">
          <span className="sr-only">{t('saved.loading')}</span>
          <div className="mt-skel-card">
            <Skeleton className="mt-skel-ph" h={300} />
            <div className="mt-skel-body">
              <Skeleton w="62%" h={22} />
              <Skeleton h={52} />
              <Skeleton h={52} />
            </div>
          </div>
          <div className="mt-skel-rail">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="mt-skel-tile" h={150} />)}
          </div>
        </div>
      ) : error ? (
        <ErrorBlock message={t('state.savedFailed')} onRetry={onRetry} retryLabel={t('layer.retry')} />
      ) : nothing ? (
        // G12 (Revision 1): one action plus "Bekijk een voorbeeld"; the map
        // above is the picture, so no drawn slots and no helper line.
        <>
          <div className="mt-first">
            {/* A traveller with past trips is not new here: the plate above shows
                their routes, so the line asks for the next one (judgement 1). */}
            <StrokeTitle className="mt-first-title" text={t(hasPast ? 'mt.nextTrip' : 'mt.firstTrip')} />
            <div className="mt-first-acts">
              <Button variant="primary" iconStart={<PlusIcon size={18} />} onClick={onPlanTrip}>{t('saved.planTrip')}</Button>
              {onExample && (
                <Button variant="secondary" className="mt-soft" iconStart={<EyeIcon size={18} />} onClick={onExample}>{t('mt.seeExample')}</Button>
              )}
            </div>
            {!authed && configured && signInLine && (
              <p className="mt-signin-line mt-device-says">
                {t('mt.onDevice')}{' '}
                <Button variant="quiet" size="sm" onClick={onSignIn}>{t('saved.signIn')}</Button>
              </p>
            )}
            {/* K1: the shape of what a first trip fills in, never an invented one. */}
            <GhostTrip steps={[t('mt.tileDates'), t('mt.tileTravel'), t('mt.tileBeds'), t('mt.tileDays')]} />
            <GhostCaption>{t('mt.ghostTrips')}</GhostCaption>
          </div>
          {/* Plan is the focal action; the grade can wait (judgement 2). */}
          {rate}
        </>
      ) : (
        <>
          {example && <ExampleBar onClose={onExampleClose} />}
          {/* K1 (reel tabs v2, checkpoint E): the next trip is its ticket, the
              four steps on the ground and one pill pinned while they show;
              then the door rows (who joined, a notice, After this trip). */}
          {(today || next) && (
            <div className="atlas-hero">
              {today}
              {next && (
                <div className="mte-next">
                  <TripTicket {...next} />
                  <TripSteps readiness={next.readiness} onStep={next.onStep} />
                  <CoplanLine who={next.coplanBy} />
                  <TripPin onPlanDays={next.onPlanDays} onOpen={next.onOpen} />
                </div>
              )}
              {next && (
                <div className="mte-under">
                  {next.nudge && (
                    <p className="mt-nudge">
                      <span className="mt-nudge-dot" aria-hidden="true" />
                      <span>
                        {next.nudge.plan
                          ? t('mt2.nudgePlan', { city: next.nudge.city, pct: next.nudge.pct })
                          : t('mt.nudgeBeds', { price: formatMoney(next.nudge.eur), date: next.nudge.since })}
                      </span>
                    </p>
                  )}
                  <JoinsLine planId={next.id} />
                  {next.below}
                  {next.onEurope && <AfterTrip title={next.title} country={next.countryLabel} nights={next.nights} onEurope={next.onEurope} />}
                </div>
              )}
            </div>
          )}
          <div className="atlas-rest mt-trips-rest">
          {(coming.length > 0 || planning.length > 0) && (
            <div className="mt-two">
              {coming.length > 0 && (
                // The unit is set on the ticket's stub; while a trip runs (no
                // ticket yet) its button stays in this head.
                <Section id="mt-coming" title={t('mt.comingUp')} count={coming.length} action={today && priced(coming) ? unit : null}>
                  <PhotoCards
                    items={coming}
                    render={(r, size) => <PhotoCard key={r.id} {...r} size={size}><JoinsLine planId={r.id} />{r.below}</PhotoCard>}
                  />
                </Section>
              )}
              {planning.length > 0 && (
                <Section
                  id="mt-planning"
                  title={t('mt.beingPlanned')}
                  count={planning.length}
                  action={(
                    <a className="mt-link" href={tabHref('planstart')} onClick={door(onAllInPlan)}>
                      {t('mt.allInPlan')}<ChevronRightIcon size={16} />
                    </a>
                  )}
                >
                  <PhotoCards items={planning} lead={false} size="draft" render={(r, size) => <PhotoCard key={r.id} {...r} size={size}>{r.below}</PhotoCard>} />
                </Section>
              )}
            </div>
          )}
          {dayPlans.length > 0 && (
            <Section id="mt-days" title={t('saved.dayPlans')} count={dayPlans.length}>
              <PhotoCards items={dayPlans} lead={false} render={(r, size) => <PhotoCard key={r.id} {...r} size={size} />} />
            </Section>
          )}
          {/* Then three pictures: the grade on the trip's photo, Your Europe
              as its map, what friends showed you as their photos. */}
          {rate}
          {figures}
          {!authed && configured && signInLine && !example && (
            <p className="mt-signin-line">
              <Button variant="quiet" size="sm" onClick={onSignIn}>{t('saved.signIn')}</Button>
            </p>
          )}
          {friends}
          </div>
        </>
      )}
      {/* In the loading, error and first states the friends line closes the column, as before. */}
      {(loading && authed) || error || nothing ? friends : null}
    </>
  );
}

/**
 * Every country in the catalogue as a chip; the ones a finished trip already
 * put on the record are ticked and fixed, the rest toggle the hand-marked list
 * (Polarsteps' scratch map). Changes save as they are made.
 */
export function VisitedCountriesSheet({ fromTrips, manual, onToggle, onClose }) {
  const { t } = useI18n();
  const all = useMemo(() => Object.keys(COUNTRY_ISO2)
    .map((c) => ({ c, label: countryName(COUNTRY_ISO2[c], c) }))
    .sort((a, b) => a.label.localeCompare(b.label)), []);
  return (
    <SheetShell title={t('saved.countriesSheetTitle')} onClose={onClose} labelId="mt-countries-title" width={560}>
      <div className="mt-country-grid" role="group" aria-labelledby="mt-countries-title">
        {all.map(({ c, label }) => {
          const viaTrip = fromTrips.has(c);
          const on = viaTrip || manual.includes(c);
          return (
            <Chip
              key={c}
              kind="filter"
              selected={on}
              disabled={viaTrip}
              icon={<CountryFlag country={c} size={14} />}
              onClick={() => onToggle(c)}
              aria-describedby={viaTrip ? 'mt-via-trip' : undefined}
            >
              {label}
            </Chip>
          );
        })}
      </div>
      <p className="mt-sheet-note" id="mt-via-trip">{t('saved.countryViaTrip')}</p>
      <div className="mt-sheet-foot">
        <Button variant="primary" onClick={onClose}>{t('saved.done')}</Button>
      </div>
    </SheetShell>
  );
}

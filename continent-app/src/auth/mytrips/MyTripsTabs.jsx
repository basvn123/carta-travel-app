import React, { useMemo } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Chip, Tabs, IconButton, Blaze } from '../../components/ui/index.js';
import { CountryFlag, COUNTRY_ISO2 } from '../../components/CountryFlag.jsx';
import { ErrorBlock } from '../../components/StateBlocks.jsx';
import { Skeleton } from '../../components/ui/StateBlock.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { PlusIcon, UploadIcon, ChevronRightIcon, EyeIcon } from '../../components/Icons.jsx';
import { ExampleBar } from './TripParts.jsx';
import { countryName } from '../../lib/countryName.js';
import { tabHref } from '../../lib/urlState.js';
import { NextTripCard, TripRow, TripTile } from './TripCards.jsx';
import { TripPrice } from './parts.jsx';
import { JoinsLine } from '../../together/signals.jsx';
import { SectHead } from './atlas/Ink.jsx';
import { FaceStack } from '../FriendFaces.jsx';
import { StrokeTitle, GhostTrip, GhostCaption } from './Waiting.jsx';
import { PageFace } from '../../components/PageFace.jsx';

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
const priced = (rows) => rows.some((r) => r.figure?.type === TripPrice);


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

/**
 * The page head (T923, T989; K1 reel level, the approved comp of
 * 2026-11-28): "My trips" as a visible headline over the map stage, Add a
 * booking beside it (a glass disc on a phone; with New trip as buttons from
 * 700 px), then the three tabs as one glass pill on the stage's foot (no
 * counts since decision 0016: the tab names the place, the sections count).
 */
export function MyTripsHead({ tab, onTab, onAddBooking, onNewTrip }) {
  const { t } = useI18n();
  const tabs = [
    { id: 'trips', label: t('mt.tabTrips') },
    { id: 'saved', label: t('mt.tabSaved') },
    { id: 'europe', label: t('mt.tabEurope') },
  ];
  return (
    <>
      <div className="mt-top">
        <h1 className="mt-title">{t('saved.title')}</h1>
        {/* End check: a phone has no header buttons, so the booking door
            stays reachable (above all during a trip, when the readiness
            block is not shown). */}
        {onAddBooking && (
          <IconButton className="mt-head-book" label={t('mt.addBooking')} onClick={onAddBooking}>
            <UploadIcon size={18} />
          </IconButton>
        )}
        <div className="mt-head-acts">
          {onAddBooking && (
            <Button size="sm" iconStart={<UploadIcon size={16} />} onClick={onAddBooking}>{t('mt.addBooking')}</Button>
          )}
          {onNewTrip && (
            <Button size="sm" iconStart={<PlusIcon size={16} />} onClick={onNewTrip}>{t('mt.newTrip')}</Button>
          )}
        </div>
        <PageFace />
      </div>
      <div className="mt-tabs">
        <div className="mt-tabs-bar">
          <Tabs label={t('saved.title')} tabs={tabs} value={tab} onChange={onTab} panelId="mytrips-panel" className="mt-tabs-row" />
        </div>
      </div>
    </>
  );
}

/* ───────────────────────── Trips ───────────────────────── */

/**
 * Trips (T923): Today while a trip runs (T924), else the next trip as the
 * focal card; then Coming up and Being planned (drafts, with All in Plan),
 * day plans that belong to no trip, and friends' shared trips as one line.
 */
export function TripsTab({
  authed, configured, loading, error, onRetry, today = null, next, coming = [], planning = [], dayPlans = [],
  friendsShared, friendFaces = [], onOpenFriends, onPlanTrip, onAllInPlan, onSignIn, signInLine = true,
  example = false, onExample = null, onExampleClose = null, rate = null, unit = null, onLift = null, hasPast = false, figures = null,
}) {
  const { t } = useI18n();
  const nothing = !example && !today && !next && !coming.length && !planning.length && !dayPlans.length;
  // T466: the friends line is the faces of the friends showing you a
  // trip, then the count; the whole line opens Friends.
  const friends = friendsShared > 0 && onOpenFriends ? (
    <Button variant="secondary" block className="mt-friends-line" onClick={onOpenFriends}>
      <FaceStack people={friendFaces} />
      <span className="mt-friends-text">{t(friendsShared === 1 ? 'saved.friendsShared1' : 'saved.friendsSharedN', { n: friendsShared })}</span>
      <span className="mt-friends-open">{t('saved.friendsOpen')}<ChevronRightIcon size={16} /></span>
    </Button>
  ) : null;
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
          {/* The focal card is the hero: beside the map from 1100 px, with
              everything else in the full width under both (owner review
              2026-11-22, 72-atlas.css "flow"). */}
          {(today || next) && (
            <div className="atlas-hero">
              {today}
              {next && (
                <div className="mt-next">
                  <NextTripCard {...next} />
                  <JoinsLine planId={next.id} />
                  {next.below}
                </div>
              )}
            </div>
          )}
          {figures}
          <div className="atlas-rest mt-trips-rest">
          {/* Today and the next trip are the focal cards; the grade can wait. */}
          {rate}
          {(coming.length > 0 || planning.length > 0) && (
            <div className="mt-two">
              {coming.length > 0 && (
                <Section id="mt-coming" title={t('mt.comingUp')} action={priced(coming) ? unit : null}>
                  {/* K1 reel level: later trips as a rail of square photo tiles. */}
                  <div className="mt-rail">
                    {coming.map((r) => <TripTile key={r.id} {...r} onLift={onLift}><JoinsLine planId={r.id} />{r.below}</TripTile>)}
                  </div>
                </Section>
              )}
              {planning.length > 0 && (
                <Section
                  id="mt-planning"
                  title={t('mt.beingPlanned')}
                  action={(
                    <a className="mt-link" href={tabHref('planstart')} onClick={door(onAllInPlan)}>
                      {t('mt.allInPlan')}<ChevronRightIcon size={16} />
                    </a>
                  )}
                >
                  <div className="mt-rows">
                    {planning.map((r) => <TripRow key={r.id} {...r}>{r.below}</TripRow>)}
                  </div>
                </Section>
              )}
            </div>
          )}
          {dayPlans.length > 0 && (
            <Section id="mt-days" title={t('saved.dayPlans')} count={dayPlans.length}>
              <div className="mt-rows">
                {dayPlans.map((r) => <TripRow key={r.id} {...r} />)}
              </div>
            </Section>
          )}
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

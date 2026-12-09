import React, { useMemo } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Chip } from '../../components/ui/index.js';
import { CountryFlag, COUNTRY_ISO2 } from '../../components/CountryFlag.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Skeleton } from '../../components/ui/StateBlock.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { countryName } from '../../lib/countryName.js';
import { tabHref } from '../../lib/urlState.js';
import { PhotoCard, PhotoCards } from './PhotoCard.jsx';
import { FriendsFan } from './FriendsFan.jsx';
import { TripTicket, TripSteps, TripPin, CoplanLine } from './TripTicket.jsx';
import { ExampleBar } from './TripParts.jsx';
import { formatMoney } from '../../lib/money.js';
import { JoinsLine } from '../../together/signals.jsx';
import { SectHead } from './atlas/Ink.jsx';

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
        // K1, checkpoint E: the house state screen, its one line and Try again.
        <StateScreen
          className="mte-state mt-failed"
          role="alert"
          picture={{ main: HouseIcon.dockTrips, small: HouseIcon.retry }}
          line={t('state.savedFailed')}
          action={{ label: t('layer.retry'), onClick: onRetry, haptic: 'tick' }}
        />
      ) : nothing ? (
        // K1, checkpoint E (mytrips-empty-signedout): the ticket picture, one
        // line, "Plan a trip" as the go pill and "See an example" quiet. No
        // line under the picture (minimal text); signed out, "Sign in" stands
        // in the head where the face goes.
        <>
          <StateScreen
            className="mte-state mte-first"
            picture={{ main: HouseIcon.dockTrips, small: HouseIcon.plus }}
            line={t(hasPast ? 'mt.nextTrip' : 'mt.firstTrip')}
            action={{ label: t('saved.planTrip'), onClick: onPlanTrip, haptic: 'tick' }}
            quiet={onExample ? { label: t('mt.seeExample'), onClick: onExample } : null}
          />
          {/* Plan is the focal action; the grade can wait (judgement 2). */}
          {rate}
        </>
      ) : (
        <>
          {example && <ExampleBar onClose={onExampleClose} />}
          {/* K1 (reel tabs v2, checkpoint E): the next trip is its ticket, the
              four steps on the ground and one pill pinned while they show;
              then the door rows (who joined, a notice). "After this trip"
              left at the owner's ask (2026-12-08); the Europe tab holds it. */}
          {(today || next) && (
            <div className="atlas-hero">
              {today}
              {next && (
                <div className="mte-next">
                  <TripTicket {...next} />
                  <TripSteps readiness={next.readiness} onStep={next.onStep} />
                  <CoplanLine who={next.coplanBy} />
                  <TripPin onPlanDays={next.onPlanDays} onOpen={next.onOpen} />
                  {/* The Fable judge of My trips, fix 4: the price line and "After {trip}" belong
                      to the ticket, so they stand under it (from 1024 px in the right pane),
                      never as the first lines of the list of trips to come. */}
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
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="atlas-rest mt-trips-rest">
          {(coming.length > 0 || planning.length > 0) && (
            <div className="mt-two">
              {coming.length > 0 && (
                // The unit is set on the ticket's stub; while a trip runs (no
                // ticket, so no stub) its button stands quietly under these
                // cards. The head is the words and the count, as the picture
                // (the Fable judge of My trips, fix 5).
                <Section id="mt-coming" title={t('mt.comingUp')}>
                  <PhotoCards
                    items={coming}
                    render={(r, size) => <PhotoCard key={r.id} {...r} size={size}><JoinsLine planId={r.id} />{r.below}</PhotoCard>}
                  />
                  {today && priced(coming) ? <div className="mte-unit-foot" data-mte="unit-foot">{unit}</div> : null}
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
                  <PhotoCards items={planning} lead={false} size="draft" render={(r, size) => <PhotoCard key={r.id} {...r} size={size}>{r.below}</PhotoCard>} />
                </Section>
              )}
            </div>
          )}
          {dayPlans.length > 0 && (
            <Section id="mt-days" title={t('saved.dayPlans')}>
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
 * put on the record are ticked and open their country's sheet (K1 commit 9,
 * a new door: before, they were fixed); the rest toggle the hand-marked list
 * (Polarsteps' scratch map). Changes save as they are made. On top, with a
 * record, the share of Europe's land and the six regions (`top`). This is
 * the keyboard's and the small countries' way to what the map does.
 */
export function VisitedCountriesSheet({ fromTrips, manual, onToggle, onOpen = null, onClose, top = null }) {
  const { t } = useI18n();
  // One chip per country: COUNTRY_ISO2 holds more than one name for some
  // (Czechia and Czech Republic), which showed Czechia twice (owner
  // 2026-12-09). The chip answers for every name of its code.
  const all = useMemo(() => {
    const byIso = new Map();
    Object.keys(COUNTRY_ISO2).forEach((name) => {
      const iso = COUNTRY_ISO2[name];
      if (byIso.has(iso)) byIso.get(iso).names.push(name);
      else byIso.set(iso, { c: name, names: [name], label: countryName(iso, name) });
    });
    return [...byIso.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, []);
  return (
    <SheetShell title={t('saved.countriesSheetTitle')} onClose={onClose} labelId="mt-countries-title" width={560} className="mte-menu-sheet mte-countries">
      {top}
      <div className="mt-country-grid" role="group" aria-labelledby="mt-countries-title">
        {all.map(({ c: first, names, label }) => {
          const viaTrip = names.some((n) => fromTrips.has(n));
          const marked = names.find((n) => manual.includes(n));
          const on = viaTrip || !!marked;
          // A hand mark is taken off under the name it was set with.
          const c = marked || first;
          return (
            <Chip
              key={first}
              kind="filter"
              selected={on}
              disabled={viaTrip && !onOpen}
              icon={<CountryFlag country={c} size={14} />}
              onClick={() => (viaTrip ? onOpen?.(COUNTRY_ISO2[c]) : onToggle(c))}
              aria-haspopup={viaTrip && onOpen ? 'dialog' : undefined}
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

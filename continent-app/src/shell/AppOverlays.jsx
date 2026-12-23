import { Suspense, useMemo, useRef } from 'react';
import { CountryPage, RegionPage, TogetherSheet, SavedTripsPanel, GuidesPanel, TogetherPage, AdminPage } from './lazyScreens.js';
import { countryName as localCountryName } from '../lib/countryName.js';
import { prefetchTripPlan } from '../auth/tripPlanStorage.js';
import { DestinationPage } from '../browse/DestinationPage.jsx';
import { BottomNav } from '../components/BottomNav.jsx';
import { AuthModal } from '../auth/AuthModal.jsx';
import { heldPlanWaiting } from './heldPlan.js';
import { loadTripDraft } from '../planner/tripDraftStore.js';
import { tripsStore } from '../planner/tripsStore.js';
import { daySeedDate } from '../lib/dates.js';
import { TabFallback } from './TabFallback.jsx';
import { PlanHereChoice } from './PlanHereChoice.jsx';
import { AccountPanel } from '../auth/AccountPanel.jsx';
import { askTripsAt } from '../auth/mytrips/openAt.js';
import { StyleSheetHost } from '../browse/styles/StyleSheet.jsx';
import { GuideButton } from '../browse/ask/GuideButton.jsx';

export function AppOverlays({
  accountEntry, accountOpen, accountView, adminOpen, authConfigured, authModalMode,
  authModalOpen, backToLabel, choices, closeOverlay, countryPage, data, defaultDates, departDate, exploreIndices,
  favDests, favorites, goTo, goToTab, guidesOpen, handleLoadTrip, isFavorite, leaveCountryPage,
  leaveRegionPage, onAccountView, openDayForDest, openDetail, openExploreSection, openFeature,
  openFeatureFrom, openStyleSpend, openPlanInList, openRegionPage, openSaved,
  openTogether, openTripForCountry, openTripInPlanner, openTripStyles, pastAtOpen,
  pendingFriend, pendingGuide, pendingRegion, place, placeRows, planInProgress,
  requestAuth, savedTripsOpen, selectedDest, selectedId, setAdminOpen, setAuthModalOpen,
  setChoices, setCountryPage, setGuidesOpen, setPastAtOpen, setPendingDayPlanId,
  setPendingGuide, setPendingRegion, setPendingTrip, setSavedTripsOpen, setSelectedId,
  setTogetherCode, togetherCode, togetherOpen, togetherView, toggleFav,
  openPlan = null, planChoice = null, resolvePlanChoice = null,
}) {
  // S15 (G12 B2): a "Plan a trip here" answered while a trip is open closes
  // the page it was asked on only once the traveller picks.
  const leavePlace = () => { setSelectedId(null); leaveRegionPage(); leaveCountryPage(); };
  // What the guide's chat opens (browse/ask/): the same doors the pages use,
  // read when they are pressed, so the chat is handed one steady object.
  const now = useRef({});
  now.current = { countryPage, pendingRegion, leavePlace, openFeature, openFeatureFrom, openExploreSection, isFavorite, setSelectedId };
  const guideDoors = useMemo(() => ({
    feature: (layer, ref) => {
      const o = now.current;
      if (o.pendingRegion) o.openFeatureFrom({ kind: 'region', id: o.pendingRegion.id, label: null }, layer, ref);
      else if (o.countryPage) o.openFeatureFrom({ kind: 'country', id: o.countryPage, label: localCountryName(o.countryPage) }, layer, ref);
      else { o.setSelectedId(null); o.openFeature(layer, ref); }
    },
    leave: () => now.current.leavePlace(),
    section: (layer, cc) => now.current.openExploreSection(layer, cc),
    isFavorite: (id, kind, cc) => now.current.isFavorite(id, kind, cc),
    toggleFav,
    favorites,
  }), [toggleFav, favorites]);
  return (
    <>
    {countryPage && (
      <div onClick={(e) => e.stopPropagation()}>
        <Suspense fallback={null}>
          <CountryPage
            iso2={countryPage}
            rows={placeRows}
            backLabel={backToLabel}
            onClose={() => setCountryPage(null)}
            onSelect={openDetail}
            favorites={favDests}
            onToggleFav={toggleFav}
            onShowAll={(cc) => { leaveCountryPage(); openExploreSection('places', cc); }}
            onOpenLayer={(layer, cc) => { leaveCountryPage(); openExploreSection(layer, cc); }}
            onOpenRegion={openRegionPage}
            onPlanTrip={(cc) => { if (openTripForCountry(cc, null, { source: 'country' }) !== 'choose') leaveCountryPage(); }}
            onOpenJourney={(card) => openFeatureFrom(
              { kind: 'country', id: countryPage, label: localCountryName(countryPage) }, 'journey', { id: card.id })}
            onSeeAllWeeks={(cc) => { leaveCountryPage(); openTripStyles(null, cc); }}
          />
        </Suspense>
      </div>
    )}

    {/* The full-screen region page, hoisted for the same reason the
        destination page is: a shared Costa de la Luz link opens over
        whatever view the recipient happens to be on. Opened from a
        country page, its back names that country. */}
    {pendingRegion && (
      <div onClick={(e) => e.stopPropagation()}>
        <Suspense fallback={null}>
          <RegionPage
            id={pendingRegion.id}
            fav={isFavorite(pendingRegion.id, 'region')}
            onFav={() => toggleFav(pendingRegion.id, 'region')}
            backLabel={countryPage ? localCountryName(countryPage) : backToLabel}
            onClose={() => setPendingRegion(null)}
            onOpenRegion={openRegionPage}
            onOpenFeature={(layer, ref, name) => openFeatureFrom(
              { kind: 'region', id: pendingRegion.id, label: name || null }, layer, ref)}
            rows={placeRows}
            onSelectDest={openDetail}
            onPlanTrip={(cc, destId) => {
              if (openTripForCountry(cc, destId, { source: 'region', regionId: pendingRegion.id }) !== 'choose') { leaveRegionPage(); leaveCountryPage(); }
            }}
            onOpenJourney={(card, name) => openFeatureFrom(
              { kind: 'region', id: pendingRegion.id, label: name || null }, 'journey', { id: card.id })}
            onSeeAllLayer={(layer, cc) => { leaveRegionPage(); leaveCountryPage(); openExploreSection(layer, cc); }}
            favorites={favDests}
            onToggleFav={toggleFav}
          />
        </Suspense>
      </div>
    )}

    {/* The full-screen destination page, hoisted above the tab blocks so it
        opens over Explore AND Destinations without a tab hop. Renders from
        the dossier contract; the PDF export renders from the same file. */}
    {selectedDest && (
      <div onClick={(e) => e.stopPropagation()}>
        <DestinationPage
          destination={selectedDest}
          data={data}
          indices={exploreIndices}
          choices={choices}
          onOpenStyleSpend={openStyleSpend}
          onClose={() => setSelectedId(null)}
          backLabel={backToLabel}
          onSelect={openDetail}
          isFavorite={selectedId ? isFavorite(selectedId, 'dest') : false}
          onToggleFavorite={selectedId ? () => toggleFav(selectedId, 'dest') : undefined}
          onOpenFeature={(layer, ref) => { setSelectedId(null); openFeature(layer, ref); }}
          onOpenItin={(id) => {
            setSelectedId(null);
            setPendingTrip({ id });
            goToTab('places');
          }}
          onPlanTrip={selectedDest.iso2 ? () => {
            // G12 B2 (S5): the town itself, not only its country.
            if (openTripForCountry(selectedDest.iso2, selectedDest.id, { source: 'place', name: selectedDest.city || '' }) !== 'choose') setSelectedId(null);
          } : undefined}
          // K-4: the day opens on the trip's own date (the one the card
          // prices), not today, when that date is still to come.
          onPlanDay={selectedId ? () => { setSelectedId(null); openDayForDest(selectedId, daySeedDate(departDate, defaultDates?.start)); } : undefined}
        />
      </div>
    )}

    <div onClick={(e) => e.stopPropagation()}>
      <BottomNav
        place={place}
        onNavigate={goTo}
        planInProgress={planInProgress}
      />
    </div>

    {authConfigured && authModalOpen && (
      <AuthModal initialMode={authModalMode} onClose={() => setAuthModalOpen(false)} />
    )}
    {togetherCode && (
      <div onClick={(e) => e.stopPropagation()}>
        <Suspense fallback={null}>
          <TogetherSheet code={togetherCode} onClose={() => setTogetherCode(null)} />
        </Suspense>
      </div>
    )}
    {savedTripsOpen && (
      <div onClick={(e) => e.stopPropagation()}>
        <Suspense fallback={<div className="mt-loading" aria-busy="true" />}>
        <SavedTripsPanel
          data={data}
          startWithPast={pastAtOpen}
          onPastStarted={() => setPastAtOpen(false)}
          onClose={closeOverlay}
          onLoadTrip={(trip) => {
            handleLoadTrip(trip);
            goToTab('map'); // the loaded trip opens as a map detail panel
          }}
          /* Signing in from My trips keeps My trips open behind the modal
             (T390-b), so the traveller is back on the shelf, not on the
             tab under it, once they are in. */
          onOpenAuth={() => requestAuth('signin')}
          /* The day cost of every saved place and plan, from the same
             computeCosts() map Explore's cards print from (T390-a), and
             friends' trips as one line pointing at Friends. */
          costs={exploreIndices}
          stayTier={choices.stay_tier || 'home'}
          lifestyle={choices.lifestyle}
          choices={choices}
          setChoices={setChoices}
          onPlanTripCountry={openTripForCountry}
          onOpenFriends={() => openTogether('home')}
          /* An empty shelf offers the tab that fills it, so "nothing here
             yet" comes with somewhere to go. */
          onGoToTab={(key, opts) => {
            // T809 (row T806-b): "Plan this trip" from Kept trips starts a
            // new trip in the list when one with stops is open, so the held
            // plan lands instead of being dropped behind the open trip.
            if (key === 'trip' && heldPlanWaiting() && loadTripDraft()) tripsStore.startNew();
            goToTab(key, opts);
          }}
          /* K1 (trip overview, decision 2026-12-10): every way into a trip
             from here opens it as a layer of Reizen; the dock stays on
             Reizen and Back returns to this list. */
          onOpenDayPlan={(id) => {
            // K1 round 3 (V2): the day's trip is fetched first (capped), so
            // the day draws with it rather than a loading block.
            const go = () => { setPendingDayPlanId(id); goToTab('day', { from: 'trips' }); };
            if (id && typeof id === 'object' && id.planId) prefetchTripPlan(id.planId).then(go);
            else go();
          }}
          onLoadTripPlan={(id) => openPlanInList(id, 'trips')}
          /* T925: "Plan a trip with these" from Saved hands the picked
             places to the trip planner through Explore's own door. */
          onPlanStops={(stops) => openTripInPlanner({ stops }, 'saved')}
          onPlanKept={(plan) => openPlan?.(null, { plan })}
          onPlanSeed={(seed) => openPlan?.(seed)}
          /* The trip kept on this device (T503, T500-a) opens in Plan through
             the same hand-off, marked so the planner reads the device. */
          onOpenDeviceTrip={() => openPlanInList({ device: true }, 'trips')}
          /* The shortlist, which the Favorites tab now shows alongside the
             account's own saved destinations. Opening a row is the same
             door every other surface uses, so a starred trail lands on the
             trail page rather than a second, lesser version of it. */
          favorites={favorites}
          onToggleFav={toggleFav}
          onOpenFeature={(layer, ref) => { setSavedTripsOpen(false); openFeature(layer, ref); }}
          onOpenDest={(id) => { setSavedTripsOpen(false); openDetail(id); }}
        />
        </Suspense>
      </div>
    )}
    {guidesOpen && (
      <Suspense fallback={<TabFallback />}>
        <div onClick={(e) => e.stopPropagation()}>
          <GuidesPanel
            onClose={() => { setGuidesOpen(false); setPendingGuide(''); }}
            destinations={data?.destinations}
            openGuideId={pendingGuide || ''}
            onPublish={() => { setGuidesOpen(false); setPendingGuide(''); openSaved(); }}
          />
        </div>
      </Suspense>
    )}
    {togetherOpen && (
      <div onClick={(e) => e.stopPropagation()}>
        <Suspense fallback={<div className="mt-loading" aria-busy="true" />}>
          <TogetherPage
            view={togetherView.view}
            viewId={togetherView.id}
            onView={(v, id) => openTogether(v, id)}
            onClose={closeOverlay}
            destinations={data?.destinations}
            costs={exploreIndices}
            pendingHandle={pendingFriend}
            onOpenSaved={openSaved}
            onOpenAuth={() => requestAuth('signin')}
            onPlanDay={(destId, date) => openDayForDest(destId, date)}
            /* K1 (trip overview): a trip opened from Vrienden (a group's Open
               trip, its Settle up, a circle's made trip) lands in Reizen too,
               as Plan's own saved trip does. */
            onOpenTripPlan={(id) => openPlanInList(id, 'trips')}
            favorites={favorites}
            choices={choices}
            onPlanPlace={(id) => { const d = data?.destinations?.[id]; if (d?.iso2) openTripForCountry(d.iso2, id, { name: d.city || '' }); }}
          />
        </Suspense>
      </div>
    )}
    {accountOpen && (
      <div onClick={(e) => e.stopPropagation()}>
        <AccountPanel
          key={accountEntry}
          initialView={accountView}
          onViewChange={onAccountView}
          destinations={data?.destinations}
          favorites={favorites}
          onClose={closeOverlay}
          onOpenAdmin={() => setAdminOpen(true)}
          /* Account's doors: Reizen opens on the tab the door names. */
          onOpenTrips={(tab, country) => { askTripsAt(tab, country); openSaved(); }}
          onPlanTrip={() => goToTab('planstart')}
          onOpenTogether={(v) => openTogether(v || 'home')}
          onOpenHome={() => goToTab('home')}
          /* Signing in keeps Account open behind the dialog, so the
             traveller is back on Account once they are in. */
          onOpenAuth={() => requestAuth('signin')}
        />
      </div>
    )}

    {/* The back office, over everything. It renders only for accounts on
        the admin list, and every call it makes is re-checked server side,
        so this flag is a door rather than a permission. */}
    {adminOpen && (
      <Suspense fallback={<TabFallback />}>
        <div onClick={(e) => e.stopPropagation()}>
          <AdminPage onClose={() => setAdminOpen(false)} />
        </div>
      </Suspense>
    )}
    {planChoice && resolvePlanChoice && (
      <PlanHereChoice
        tripName={planChoice.trip?.name || ''}
        onAdd={() => { leavePlace(); resolvePlanChoice('add'); }}
        onNew={() => { leavePlace(); resolvePlanChoice('new'); }}
        onClose={() => resolvePlanChoice(null)}
      />
    )}
    {/* The style sheet: any price or style card opens it (openStyleSheet), over any page. */}
    <StyleSheetHost />
    {/* The guide: bottom right on Explore and on every page about somewhere. */}
    <GuideButton place={place} doors={guideDoors} />
    </>
  );
}

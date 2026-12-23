import React from 'react';
import { fromName } from '../../components/FromPicker.jsx';
import { AskChatHost } from '../ask/AskChatButton.jsx';

/**
 * The guide's chat with Explore's own inputs (T558, T570): the priced rows,
 * the traveller's home, dates and party, and the way back: its answer as this
 * tab's list.
 *
 *   onShowList({ kind, state, map })   the answer in the list of its kind
 *   filters   { labels, rows } what stands on Explore now, which the chat
 *             offers to keep or ignore (T573)
 */
export function useExploreAsk({
  allRows, applyGuided, availableCountries, data, favorites, filters, gLabels, guided, isActive,
  lang, onPlanTrip, onSeedConsumed, onShowExplore, onShowList, onToggleFav, openWithMember, seed, settingsLine, t,
}) {
  // The home page's hand-over (T462): the question replaces whatever was
  // asked before, and the chat opens when the visitor asked for it.
  const [openRequest, setOpenRequest] = React.useState(false);
  const [askSeed, setAskSeed] = React.useState(null);
  const clearOpenRequest = React.useCallback(() => setOpenRequest(false), []);
  // A request Explore could not take (the visitor left before it opened)
  // must not open the panel on a later visit.
  React.useEffect(() => { if (!isActive) setOpenRequest(false); }, [isActive]);
  // One hand-over makes one ask seed (T621): StrictMode runs this effect
  // twice, and two seeds asked the question twice.
  const tookSeed = React.useRef(null);
  React.useEffect(() => {
    if (!seed || tookSeed.current === seed) return;
    tookSeed.current = seed;
    if (seed.facets) applyGuided(seed.facets, true);
    if (seed.open) setOpenRequest(true);
    // T566: a question typed on Home is asked here at once.
    if (seed.question) {
      setAskSeed({ text: String(seed.question), n: Date.now() });
      setOpenRequest(true);
    }
    onSeedConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per hand-over: each seed is a new object
  }, [seed]);
  // Its answer is priced on the same inputs as the list (the travel style,
  // the bed, the home airport's flights).
  const askPrice = React.useMemo(() => ({
    lifestyle: settingsLine?.lifestyle || null,
    stayTier: settingsLine?.stayTier || 'home',
    flights: data?.flights || null,
    dests: data?.destinations || null,
    origin: settingsLine?.origin || null,
  }), [settingsLine?.lifestyle, settingsLine?.stayTier, settingsLine?.origin, data?.flights, data?.destinations]);
  // T622 (owner 2026-10-23): the chat names the town only, never the
  // airport code.
  const fromTown = fromName(settingsLine)
    || (settingsLine?.origin ? (data?.meta?.origins?.[settingsLine.origin]?.city || '') : '');
  const askTrip = React.useMemo(() => ({
    origin: settingsLine?.origin || null,
    originName: fromTown,
    flights: data?.flights || null,
    depart: settingsLine?.departDate || null,
    back: settingsLine?.returnDate || null,
    party: settingsLine?.party || 2,
    stayTier: settingsLine?.stayTier || 'home',
    destinations: data?.destinations || null,
  }), [settingsLine?.origin, fromTown, settingsLine?.departDate, settingsLine?.returnDate, settingsLine?.party, settingsLine?.stayTier, data]);
  const askHost = (
    <AskChatHost
      t={t}
      lang={lang}
      guided={guided}
      rows={allRows}
      countries={availableCountries}
      labels={gLabels}
      price={askPrice}
      trip={askTrip}
      onShowList={onShowList}
      onApply={(facets, keep) => {
        applyGuided(facets, !keep);
        // Asked from another place (T574): Explore shows the list.
        if (!isActive) onShowExplore?.();
      }}
      filters={filters}
      onOpenPlace={openWithMember}
      onPlanTrip={onPlanTrip}
      favorites={favorites}
      onToggleFav={onToggleFav}
      openRequest={openRequest && isActive}
      seed={askSeed}
      onOpenRequested={clearOpenRequest}
    />
  );
  return { askHost };
}

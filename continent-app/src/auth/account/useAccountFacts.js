import { useEffect, useState } from 'react';
import { fetchTripPlans } from '../tripPlanStorage.js';
import { fetchDayPlanRows } from '../dayPlanCloud.js';
import { fetchAskChats } from '../askChatCloud.js';
import { loadMemory } from '../pastTripMemory.js';
import { loadVisitedCountries } from '../../lib/visitedCountries.js';
import { visitedRecord } from '../../lib/myTrips.js';
import { useTogether } from '../../together/useTogether.js';
import { IS_ACCOUNT_MOCK, MOCK_FACTS } from './accountMock.js';
import { favDestIds } from '../../lib/favorites.js';

/**
 * What the Account page counts (T933, T936): the three figures under the
 * identity and the counts in Your data, each read from where Viantra keeps it.
 *
 *   trips      the account's trip plans (trip_plans)
 *   countries  the visited record My trips draws: finished trips, memories
 *              and the countries marked by hand (lib/myTrips visitedRecord)
 *   friends    accepted friends (Together's store)
 *   saves      the shortlist, as App holds it
 *   photos     photos kept in trip memories on this device
 *   dayPlans   day plans in the account (day_plans, tombstones left out)
 *   chats      Ask Viantra chats in the account (ask_chats, tombstones left out)
 *   nextTripDest  the first place of the next dated trip, for Your travel
 *
 * A figure whose read failed is null, and the page leaves it out: a part
 * without data is not rendered (no zero that is really "unknown").
 */
const EMPTY = {
  loaded: false, trips: null, countries: null, countryNames: [], tripPlaces: [], dayPlans: null, chats: null, photos: null, nextTripDest: null,
};

export function useAccountFacts({ user, destinations, favorites }) {
  const tg = useTogether();
  const [facts, setFacts] = useState(EMPTY);
  const userId = user?.id || null;

  useEffect(() => {
    if (IS_ACCOUNT_MOCK || !userId) { setFacts(EMPTY); return undefined; }
    let live = true;
    const settle = (p) => Promise.resolve().then(() => p).catch(() => null);
    Promise.all([
      settle(fetchTripPlans(userId)),
      settle(fetchDayPlanRows(userId)),
      settle(fetchAskChats(userId)),
    ]).then(([plans, days, chats]) => {
      if (!live) return;
      const today = new Date().toISOString().slice(0, 10);
      const list = Array.isArray(plans) ? plans : null;
      let countries = null;
      let countryNames = [];
      let tripPlaces = [];
      let photos = null;
      let photoSrcs = [];
      let nextTripDest = null;
      if (list) {
        const past = list.filter((p) => p.end_date && p.end_date < today);
        const memories = {};
        let shots = 0;
        list.forEach((p) => {
          const m = loadMemory(p.id);
          if (m) {
            if (past.includes(p)) memories[p.id] = m;
            shots += (m.photos || []).length;
            // K1 archive shelf: the traveller's own photos for the contact sheet.
            (m.photos || []).forEach((ph) => { if (ph?.src && photoSrcs.length < 12) photoSrcs.push(ph.src); });
          }
        });
        photos = shots;
        countryNames = visitedRecord({
          pastPlans: past, memories, destinations: destinations || {}, manualCountries: loadVisitedCountries(),
        }).countries;
        countries = countryNames.length;
        // K1 reel: the trips tile shows the newest trips' first places as
        // photos (fetchTripPlans orders newest first); only places with a photo.
        tripPlaces = list
          .map((p) => (p.destination_ids || []).find((id) => destinations?.[id]?.image?.url))
          .filter(Boolean)
          .slice(0, 3);
        const next = list
          .filter((p) => p.start_date && p.start_date >= today)
          .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))
          .find((p) => (p.destination_ids || []).some((id) => destinations?.[id]));
        nextTripDest = next ? (next.destination_ids || []).find((id) => destinations?.[id]) : null;
      }
      setFacts({
        loaded: true,
        trips: list ? list.length : null,
        countries,
        countryNames,
        tripPlaces,
        photos,
        nextTripDest,
        photoSrcs,
        dayPlans: Array.isArray(days) ? days.filter((r) => !r.deleted_at).length : null,
        chats: Array.isArray(chats) ? chats.filter((r) => !r.deleted_at).length : null,
        lastChat: lastChatOf(chats),
      });
    });
    return () => { live = false; };
  }, [userId, destinations]);

  if (IS_ACCOUNT_MOCK) return MOCK_FACTS;
  const friendLinks = tg.signedIn ? tg.links.filter((l) => l.kind === 'friend') : null;
  return {
    ...facts,
    friends: friendLinks ? friendLinks.length : null,
    // The faces on the friends tile: the first three, as Friends draws them.
    friendPeople: (friendLinks || []).slice(0, 3).map((l) => ({
      id: l.userId, name: l.displayName || l.handle || '', emoji: l.avatarEmoji || '',
    })),
    saves: favorites && typeof favorites.size === 'number' ? favorites.size : null,
    // The saves tile's place cards: the first three saved places.
    savePlaces: favorites ? safeIds(favorites).filter((id) => destinations?.[id]).slice(0, 3) : [],
  };
}

function safeIds(favorites) {
  try { return favDestIds(favorites); } catch { return []; }
}

/** The newest chat as the AI chats tile shows it: its question (the title)
 *  and the first sentence of Viantra's written answer, when there is one. */
function lastChatOf(rows) {
  if (!Array.isArray(rows)) return null;
  const live = rows.filter((r) => !r.deleted_at && (r.title || r.turns?.length))
    .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  const r = live[0];
  if (!r) return null;
  const turn = Array.isArray(r.turns) ? r.turns[0] : null;
  const q = String(r.title || turn?.q || '').trim();
  const sentences = turn?.written?.sentences;
  const a = Array.isArray(sentences) && typeof sentences[0] === 'string' ? sentences[0].trim() : '';
  return q ? { q, a } : null;
}

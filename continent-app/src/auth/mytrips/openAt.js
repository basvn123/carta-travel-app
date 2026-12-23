/**
 * openAt.js, which part of Reizen a door outside it asks for (K1, the account
 * round): Account's Bewaard door opens the saved places, a country on the
 * traveller's record opens its sheet. Without it Reizen opens on the tab it
 * picks itself, so the door said one thing and the page showed another.
 *
 * One question, answered once: SavedTripsPanel reads it when it mounts and
 * clears it, so the next ordinary visit is an ordinary visit.
 */
let asked = null;

/** `tab` is one of MT_TABS; `country` an ISO2 code, for the Europe tab. */
export function askTripsAt(tab, country = '') { asked = { tab, country }; }

export function peekTripsAt() { return asked; }

export function clearTripsAt() { asked = null; }

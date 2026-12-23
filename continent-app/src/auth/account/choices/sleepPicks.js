import { sleepGroupOf } from '../../../lib/sleepGroups.js';
import bunk from '../../../assets/clay/bunk.webp';
import room from '../../../assets/clay/room.webp';
import hotel from '../../../assets/clay/hotel.webp';
import cottage from '../../../assets/clay/cottage.webp';

/**
 * Slapen as four pictures (comp phone 01). The app prices eight tiers
 * (lib/sleepGroups.js), where a room in a home and an entire place are one
 * kind with a second question. Here they are two pictures, so that second
 * question is answered by the tap. `tiers` is in display order, `first` the
 * order a tap lands in (a hotel starts at three stars, as in the studio).
 */
export const SLEEP_PICKS = Object.freeze([
  { key: 'hostel', picture: bunk, ground: 'var(--clay-bunk)', light: false, tiers: ['dorm', 'private'], first: ['dorm', 'private'] },
  { key: 'room', picture: room, ground: 'var(--clay-room)', light: false, tiers: ['room'], first: ['room'] },
  {
    key: 'hotel', picture: hotel, ground: 'var(--clay-hotel)', light: true,
    tiers: ['hotel2', 'hotel3', 'hotel4', 'hotel5'], first: ['hotel3', 'hotel2', 'hotel4', 'hotel5'],
  },
  { key: 'home', picture: cottage, ground: 'var(--clay-cottage)', light: true, tiers: ['home'], first: ['home'] },
]);

const tierOf = (tier) => (tier === 'hotel' ? 'hotel3' : tier || 'home');

/** The picture a stored tier belongs to; anything unknown is the home. */
export function sleepPick(tier) {
  const now = tierOf(tier);
  return SLEEP_PICKS.find((p) => p.tiers.includes(now))
    || SLEEP_PICKS.find((p) => p.key === sleepGroupOf(now));
}

/** The pictures this dataset can price, each with the tiers it offers. */
export function offeredSleepPicks(stayTiers) {
  const have = Array.isArray(stayTiers) ? stayTiers : [];
  return SLEEP_PICKS
    .map((p) => ({ ...p, offered: p.tiers.filter((k) => have.includes(k)) }))
    .filter((p) => p.offered.length > 0);
}

/** The tier a tap on a picture sets: the one already set when it is this
 *  kind's, else the kind's first offered one. */
export function tierForPick(p, current) {
  const now = tierOf(current);
  return p.offered.includes(now) ? now : p.first.find((k) => p.offered.includes(k));
}

/** The stars of a hotel tier, or null. */
export function starsOf(tier) {
  const m = /^hotel([2-5])$/.exec(tierOf(tier));
  return m ? Number(m[1]) : null;
}

/** What the tile says: "Hotel, 3 sterren", "Slaapzaal", "Hele woning". */
export function sleepLabel(t, tier) {
  const now = tierOf(tier);
  const stars = starsOf(now);
  if (stars) return t('sleep.hotelStars', { n: stars });
  return t({ dorm: 'sleep.dorm', private: 'sleep.private', room: 'sleep.room' }[now] || 'sleep.home');
}

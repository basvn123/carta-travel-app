/* eslint-disable react-refresh/only-export-components -- words and one picture, shared by the row, the sheet and a place's tiles */
import React from 'react';
import { clay } from '../../../components/ui/clay.js';
import { HOTEL_GRADES, sleepGroupOf } from '../../../lib/sleepGroups.js';
import { kindOfCounts } from '../../../lib/travelStyles.js';
import { matchProfile } from '../spendBits.jsx';
import { PROFILE_LABEL_KEYS } from '../spendBits.jsx';
import { Ico } from './SheetIcons.jsx';

/*
 * What a style is in a few words (K1, Explore's final round): the bed, the
 * table and who comes, the same on a card, on the sheet and on a place.
 */
export const EAT_ORDER = ['Easygoing', 'Foodie', 'Backpacker', 'Cafe & culture', 'Nightlife', 'Family'];
const EAT_CLAY = { Easygoing: 'relax', Foodie: 'food', Backpacker: 'pack', 'Cafe & culture': 'cafe', Nightlife: 'night', Family: 'fam' };
const BED_CLAY = { hostel: 'bunk', home: 'house', hotel: 'hotel' };
const WHO_CLAY = { solo: 'solo', couple: 'couple', family: 'family', friends: 'friends', group: 'group' };

const tierOf = (tier) => (tier === 'hotel' ? 'hotel3' : tier || 'home');

/** The bed in a word: "Hele woning", "3 sterren". */
export function bedWord(t, tier) {
  const k = tierOf(tier);
  const grade = HOTEL_GRADES.find((g) => g.tier === k);
  if (grade) return t(grade.labelKey);
  if (k === 'dorm' || k === 'room') return t(`xst.${k}`);
  return t(`stay.${k}`);
}
/** The bed on its own, without a picture beside it to say hotel: "Hotel, 3 sterren". */
export const bedLine = (t, tier) => (sleepGroupOf(tier) === 'hotel' ? `${t('stay.hotel')}, ${bedWord(t, tier)}` : bedWord(t, tier));
export const bedClay = (tier) => clay(BED_CLAY[sleepGroupOf(tier)]);

/** The eating style's name, or "Eigen mix" when the counts are the traveller's own. */
export function eatWord(t, lifestyle) {
  const p = matchProfile(lifestyle || {});
  return p ? t(PROFILE_LABEL_KEYS[p]) : t('xst.ownMix');
}
export const eatClay = (lifestyle) => clay(EAT_CLAY[matchProfile(lifestyle || {})] || 'food');
export const eatClayOf = (name) => clay(EAT_CLAY[name]);

/** Who comes, as short as it goes: "2", "2, 1 kind". */
export function whoWord(t, who) {
  const out = [String(who.adults)];
  if (who.kids) out.push(t(who.kids === 1 ? 'plan.partyChildOne' : 'plan.partyChildMany', { n: who.kids }));
  if (who.babies) out.push(t(who.babies === 1 ? 'plan.partyBabyOne' : 'plan.partyBabyMany', { n: who.babies }));
  return out.join(', ');
}

/** The figure on a style: who comes along, by the counts. */
export const faceOf = (style) => (style?.who?.kind === 'group' ? 'group'
  : kindOfCounts(style?.who?.adults || 1, style?.who?.kids || 0, style?.who?.babies || 0, style?.who?.teens || 0));
export const whoClay = (kind) => clay(WHO_CLAY[kind] || 'couple');

/** The clay thumb on the style's ground. */
export function StyleThumb({ kind }) {
  return <span className={`xs2-th xs-${kind}`} aria-hidden="true"><img src={whoClay(kind)} alt="" decoding="async" draggable="false" /></span>;
}

/** A card's three lines: the name, the bed, the table and who comes. */
export function StyleLines({ t, name, style }) {
  return (
    <span className="xs2-card-txt">
      <b className="xs2-card-name">{name}</b>
      <span className="xs2-card-line">{bedWord(t, style.stay)}</span>
      <span className="xs2-card-line">{eatWord(t, style.lifestyle)}, {whoWord(t, style.who)}<Ico k="people" size={13} w={2.5} /></span>
    </span>
  );
}

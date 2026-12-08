import { HouseIcon } from '../components/HouseIcons.jsx';
import { poiCategory, poiCategoryV5 } from './dayDraft.js';

/** The day's stop marks, by poiCategory: one mark a stop on the day's line,
 *  and Add a stop's mark for a place without a photo (judgement plan B4).
 *  The Fable judgement of the days (fix 10): solid glyphs, as the picture. */
export const STOP_MARKS = { sight: HouseIcon.goalCulture, nature: HouseIcon.goalNature, active: HouseIcon.pickActivities, food: HouseIcon.goalFood };
export const stopMark = (category) => STOP_MARKS[category] || HouseIcon.goalCulture;

// One glyph for each kind of place the catalogue tells apart (its T761
// categories), so a museum, a market and a bar do not all read as a sight.
const KIND_MARKS = {
  sights: HouseIcon.goalCulture, museums: HouseIcon.picture, family: HouseIcon.family, nightlife: HouseIcon.profileNightlife,
  nature: HouseIcon.goalNature, active: HouseIcon.pickActivities, food_drink: HouseIcon.goalFood, markets: HouseIcon.foodStreet,
};
/** The mark for a place: its catalogue category's glyph, else its filter category's. */
export const stopMarkFor = (item) => KIND_MARKS[poiCategoryV5(item)] || stopMark(poiCategory(item));

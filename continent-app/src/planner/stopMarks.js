import { HouseIcon } from '../components/HouseIcons.jsx';

/** The day's stop marks, by poiCategory: one mark a stop on the day's line,
 *  and Add a stop's mark for a place without a photo (judgement plan B4). */
export const STOP_MARKS = { sight: HouseIcon.places, nature: HouseIcon.mountains, active: HouseIcon.trails, food: HouseIcon.goalFood };
export const stopMark = (category) => STOP_MARKS[category] || HouseIcon.places;

/**
 * questions.js, the planner's one-question screens as data (T653).
 *
 * Each entry is what one screen asks: its i18n keys, whether it takes one
 * answer or several, the options with an icon (resolved by name in the UI so
 * this file stays plain JS) or a photo hint (a TRIP_TYPES key the UI turns
 * into a real catalogue photograph), and how an answer is written into the
 * trip settings. Screens with their own controls (who, sleep, when, from)
 * carry `custom: true` and render a component instead of options.
 */
import { RHYTHM, LIKES } from './tripSettings.js';

const opt = (value, icon, extra = {}) => ({ value, icon, labelKey: null, ...extra });

export const QUESTIONS = {
  tell: { titleKey: 'pf.q.tell', custom: true, skippable: true },
  booked: {
    titleKey: 'pf.q.booked', helpKey: 'pf.q.bookedHelp', multi: true, none: 'nothing',
    options: [
      opt('nothing', 'bookedNothing', { labelKey: 'pf.o.nothing' }),
      opt('flights', 'bookedTravel', { labelKey: 'pf.o.flights' }),
      opt('stays', 'bookedSleep', { labelKey: 'pf.o.stays' }),
      opt('car', 'bookedCar', { labelKey: 'pf.o.car' }),
      opt('tickets', 'bookedTickets', { labelKey: 'pf.o.tickets' }),
    ],
    read: (s) => {
      const on = Object.entries(s.booked).filter(([, v]) => v).map(([k]) => k);
      return on.length ? on : ['nothing'];
    },
    write: (s, values) => {
      const set = new Set(values.filter((v) => v !== 'nothing'));
      return { booked: { flights: set.has('flights'), stays: set.has('stays'), car: set.has('car'), tickets: set.has('tickets') } };
    },
  },
  who: { titleKey: 'pf.q.who', custom: true },
  // G12 §12: the children's ages, asked whenever children come (a style holds the count only).
  ages: { titleKey: 'pf.q.ages', custom: true },
  sleep: { titleKey: 'pf.q.sleep', helpKey: 'pf.q.sleepHelp', custom: true },
  // T862: where to sleep alone (Tell Viantra's stay chip); it answers sleep.
  stay: { titleKey: 'pf.q.stay', custom: true },
  priority: {
    titleKey: 'pf.q.priority',
    options: [
      opt('price', 'prioPrice', { labelKey: 'pf.o.price', subKey: 'pf.o.priceSub' }),
      opt('balance', 'prioBalance', { labelKey: 'pf.o.balance', subKey: 'pf.o.balanceSub' }),
      opt('comfort', 'prioComfort', { labelKey: 'pf.o.comfort', subKey: 'pf.o.comfortSub' }),
    ],
    read: (s) => [s.priority],
    write: (s, [v]) => ({ priority: v }),
  },
  when: { titleKey: 'pf.q.when', custom: true },
  from: { titleKey: 'pf.q.from', custom: true },
  // T860: the way there, then (when it may fly) the airports in reach.
  way: { titleKey: 'pf.q.way', custom: true },
  airports: { titleKey: 'pf.q.airports', custom: true },
  // K1 (checkpoint D1): the on-trip questions say what they need in one line,
  // as the approved picture draws them (the keys were there, unread).
  nowWhere: { titleKey: 'pf.q.nowWhere', helpKey: 'pf.q.nowWhereHelp', custom: true },
  nowUntil: { titleKey: 'pf.q.nowUntil', helpKey: 'pf.q.nowUntilHelp', custom: true },

  // ---- Help me choose ----
  // G12: no persona question; the personas follow from the trip's other
  // answers (tripSettings tripPersonas), and pf.persona.* only names them.
  // T753: as many shapes as fit, or no preference.
  'g:shape': {
    titleKey: 'pf.q.shape', helpKey: 'pf.q.bookedHelp', multi: true, none: 'any',
    options: [
      opt('one', 'shapeOne', { labelKey: 'pf.o.shapeOne' }),
      opt('towns', 'shapeTowns', { labelKey: 'pf.o.shapeTowns' }),
      opt('road', 'shapeRoad', { labelKey: 'pf.o.shapeRoad' }),
      opt('countries', 'shapeCountries', { labelKey: 'pf.o.shapeCountries' }),
      // 'oneway' left the list (owner, plan flow walk 2026-10-30): it read as
      // "one place" and the finder only built it as towns (config
      // recommend.json fallbackShapes); a trip saved with it still loads.
      opt('any', 'shapeAny', { labelKey: 'pf.o.shapeAny' }),
    ],
    read: (s) => (s.guide.shapes.length ? s.guide.shapes : ['any']),
    write: (s, values) => {
      const shapes = values.filter((v) => v !== 'any');
      return { guide: { ...s.guide, shapes, shape: shapes.length === 1 ? shapes[0] : '' } };
    },
  },
  'g:likes': {
    titleKey: 'pf.q.likes', helpKey: 'pf.q.likesHelp', multi: true, max: 3, photos: true,
    options: LIKES.map((k) => opt(k, null, { labelKey: `pf.like.${k}`, photo: k })),
    read: (s) => s.guide.likes,
    write: (s, values) => ({ guide: { ...s.guide, likes: values.slice(0, 3) } }),
  },
  'g:weather': {
    titleKey: 'pf.q.weather',
    options: [
      opt('warm', 'weatherWarm', { labelKey: 'pf.o.warm' }),
      opt('mild', 'weatherMild', { labelKey: 'pf.o.mild' }),
      opt('snow', 'weatherSnow', { labelKey: 'pf.o.snow' }),
      opt('any', 'weatherAny', { labelKey: 'pf.o.anyWeather' }),
    ],
    read: (s) => (s.guide.weather ? [s.guide.weather] : []),
    write: (s, [v]) => ({ guide: { ...s.guide, weather: v } }),
  },
  'g:reach': {
    titleKey: 'pf.q.reach',
    options: [
      opt('short', 'reachShort', { labelKey: 'pf.o.reachShort', subKey: 'pf.o.reachShortSub' }),
      opt('any', 'reachEurope', { labelKey: 'pf.o.reachAny' }),
      opt('overland', 'reachNoFly', { labelKey: 'pf.o.reachOverland', subKey: 'pf.o.reachOverlandSub' }),
    ],
    // T874: with Fly as the way there, "No flying" is not offered again.
    offered: (s, v) => !(v === 'overland' && s.way === 'plane'),
    read: (s) => (s.guide.reach ? [s.guide.reach] : []),
    write: (s, [v]) => ({ guide: { ...s.guide, reach: v } }),
  },
  // How they get around on the trip (owner, plan flow walk 2026-10-30): it
  // moves the matches (no car marks down places that need one) and the
  // prices (a hire car or public transport), lib/recommend/candidates.js.
  'g:around': {
    titleKey: 'pf.q.aroundTrip',
    options: [
      opt('public', 'aroundTransit', { labelKey: 'pf.o.transit' }),
      opt('taxi', 'aroundTaxi', { labelKey: 'pf.o.taxi' }),
      opt('car', 'aroundRent', { labelKey: 'pf.o.aroundCar' }),
      opt('mix', 'aroundAny', { labelKey: 'pf.o.aroundMix' }),
    ],
    read: (s) => (s.guide.around ? [s.guide.around] : []),
    write: (s, [v]) => ({ guide: { ...s.guide, around: v } }),
  },
  'g:avoid': {
    titleKey: 'pf.q.avoid', helpKey: 'pf.q.bookedHelp', multi: true, none: 'none', skippable: true,
    // "A car" is answered by How you get around now; an older answer still counts.
    offered: (s, v) => v !== 'car',
    options: [
      opt('none', 'avoidNothing', { labelKey: 'pf.o.avoidNone' }),
      opt('crowds', 'avoidCrowds', { labelKey: 'pf.o.avoidCrowds' }),
      opt('transfers', 'avoidLongDays', { labelKey: 'pf.o.avoidTransfers' }),
      opt('car', 'avoidCar', { labelKey: 'pf.o.avoidCar' }),
      opt('heat', 'avoidHeat', { labelKey: 'pf.o.avoidHeat' }),
    ],
    read: (s) => (s.guide.avoid.length ? s.guide.avoid : ['none']),
    write: (s, values) => ({ guide: { ...s.guide, avoid: values.filter((v) => v !== 'none') } }),
  },
  'g:budget': { titleKey: 'pf.q.budget', custom: true, skippable: true },
  // T796: what Viantra picks for the traveller; the rows come from config/slots.json.
  'g:pick': { titleKey: 'pf.q.pick', helpKey: 'pf.q.pickHelp', custom: true },
  // The last help-me-choose question (owner, plan flow walk 2026-10-30, in
  // place of the four doors): the whole trip at once (the trips for you) or
  // the flights decided first (the flight-first screen). It is the trip's door.
  'g:how': {
    titleKey: 'pf.q.how',
    options: [
      opt('guide', 'howWhole', { labelKey: 'pf.o.howWhole' }),
      opt('flight', 'howFlights', { labelKey: 'pf.o.howFlight' }),
    ],
    read: (s) => [s.door === 'flight' ? 'flight' : 'guide'],
    write: (s, [v]) => ({ door: v === 'flight' ? 'flight' : 'guide' }),
  },

  // ---- The days ----
  // K1 (reel tabs v2): the day questions keep their stock icon names until
  // their own stage (D3); the kit's answer rows resolve both sets.
  daysAsk: {
    titleKey: 'pf.q.daysAsk',
    options: [
      opt('yes', 'ListDayIcon', { labelKey: 'pf.o.daysYes' }),
      opt('no', 'CheckIcon', { labelKey: 'pf.o.daysNo' }),
    ],
  },
  'r:mornings': {
    titleKey: 'pf.q.mornings',
    options: [
      opt('early', 'SunIcon', { labelKey: 'pf.o.early' }),
      opt('slow', 'CoffeeIcon', { labelKey: 'pf.o.slow' }),
      opt('onthego', 'ShoeIcon', { labelKey: 'pf.o.onthego' }),
    ],
    key: 'mornings',
  },
  'r:pace': {
    titleKey: 'pf.q.pace',
    options: [
      // K1 step D, stage 6: one pace vocabulary everywhere (Relaxed,
      // Balanced, Packed, the Days words), each with a human line.
      opt('slow', 'LeafIcon', { labelKey: 'tp.pace.relaxed', subKey: 'pf.o.paceSlowSub' }),
      opt('balanced', 'ScaleIcon', { labelKey: 'tp.pace.balanced', subKey: 'pf.o.paceBalancedSub' }),
      opt('packed', 'BoltIcon', { labelKey: 'tp.pace.packed', subKey: 'pf.o.pacePackedSub' }),
    ],
    key: 'pace',
  },
  'r:detail': {
    titleKey: 'pf.q.detail',
    options: [
      opt('hour', 'ClockIcon', { labelKey: 'pf.o.hour' }),
      opt('parts', 'ListDayIcon', { labelKey: 'pf.o.parts' }),
      opt('list', 'CompassIcon', { labelKey: 'pf.o.list' }),
    ],
    key: 'detail',
  },
  'r:goal': {
    titleKey: 'pf.q.goal',
    options: [
      opt('culture', 'MuseumIcon', { labelKey: 'pf.o.culture' }),
      opt('relax', 'PalmIcon', { labelKey: 'pf.o.relax' }),
      opt('outdoors', 'MountainIcon', { labelKey: 'pf.o.outdoors' }),
      opt('food', 'DiningIcon', { labelKey: 'pf.o.food' }),
    ],
    key: 'goal',
  },
  'r:food': {
    titleKey: 'pf.q.food',
    options: [
      opt('street', 'ShoeIcon', { labelKey: 'pf.o.street' }),
      opt('local', 'DiningIcon', { labelKey: 'pf.o.local' }),
      opt('fine', 'StarIcon', { labelKey: 'pf.o.fine' }),
      opt('cook', 'HomeIcon', { labelKey: 'pf.o.cook' }),
    ],
    key: 'food',
  },
  'r:around': {
    titleKey: 'pf.q.around',
    options: [
      opt('walk', 'BootIcon', { labelKey: 'pf.o.walk' }),
      opt('transit', 'BusIcon', { labelKey: 'pf.o.transit' }),
      opt('taxi', 'CarIcon', { labelKey: 'pf.o.taxi' }),
      opt('car', 'RoadIcon', { labelKey: 'pf.o.ownCar' }),
    ],
    key: 'around',
  },
  daysHow: {
    titleKey: 'pf.q.daysHow',
    options: [
      opt('carta', 'SparkIcon', { labelKey: 'pf.o.cartaPlans', subKey: 'pf.o.cartaPlansSub' }),
      opt('self', 'PencilIcon', { labelKey: 'pf.o.selfPlans', subKey: 'pf.o.selfPlansSub' }),
    ],
  },
};

// The rhythm screens all read and write one field of settings.rhythm.
for (const [id, q] of Object.entries(QUESTIONS)) {
  if (!q.key) continue;
  const field = q.key;
  q.read = (s) => (s.rhythm[field] ? [s.rhythm[field]] : []);
  q.write = (s, [v]) => ({ rhythm: { ...s.rhythm, [field]: v } });
  if (!RHYTHM[field]) throw new Error(`questions.js: ${id} names unknown rhythm field ${field}`);
}

/**
 * The next selection after a tap, for multi-pick questions with a "none"
 * option: picking none clears the rest, picking anything clears none, and
 * `max` caps the count (the oldest pick drops out).
 */
export function toggleValue(q, current, value) {
  if (!q.multi) return [value];
  if (q.none && value === q.none) return [q.none];
  const rest = current.filter((v) => v !== q.none);
  const next = rest.includes(value) ? rest.filter((v) => v !== value) : [...rest, value];
  const capped = q.max && next.length > q.max ? next.slice(next.length - q.max) : next;
  return capped.length ? capped : (q.none ? [q.none] : []);
}

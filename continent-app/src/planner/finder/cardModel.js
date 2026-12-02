/**
 * cardModel.js, what a trip card in the list shows (K1, reel tabs v2,
 * checkpoint D2+D3): the whole trip's total, loud, with the day figure under
 * it, the dates, the way there, the month's highs, the fit, what the trip is
 * good for and why it fits. Pure, so a node test holds it; every figure is
 * read from the trip itself (finderText), nothing is added up here.
 *
 * Honest numbers: a figure the trip lacks is null and its row hides; a trip
 * whose total leaves a line out says so (`partial`), it never reads as a
 * clean total. A fit reason names the answer behind it only when the
 * traveller really gave that answer (settings.answered), never a guess.
 */
import { cardFacts, dayPrice, factText, groupHead, likeLabel, matchBars, shortDuration, totalLeavesOut } from './finderText.js';
import { LIKE_MIN } from './whoFor.js';
import { QUESTIONS } from '../flow/questions.js';
import { monthName } from '../../lib/dates.js';

/** The question a fit reason answers (reasons.js keys), or null. */
const REASON_ANSWER = Object.freeze({
  'tf.reason.weather': 'g:weather',
  'tf.reason.quiet': 'g:avoid',
  'tf.reason.direct': 'g:reach',
  'tf.reason.closeAirport': 'g:reach',
  'tf.reason.near': 'g:likes',
  'tf.reason.nearNoTime': 'g:likes',
  'tf.reason.unesco': 'g:likes',
  'tf.reason.heritage': 'g:likes',
  'tf.reason.food': 'g:likes',
  'tf.reason.like': 'g:likes',
});

/** The question id a reason key ties to ("tf.reason.weather" is "g:weather"), or null. */
export function reasonAnswer(key) {
  return REASON_ANSWER[key] || null;
}

/** The house glyph a reason shows on its disc. */
function reasonIcon(item) {
  const q = reasonAnswer(item.key);
  if (q === 'g:weather') return 'weatherWarm';
  if (q === 'g:avoid') return 'avoidCrowds';
  if (q === 'g:reach') return 'wayFly';
  if (q === 'g:likes') return QUESTIONS['g:likes']?.options?.find((o) => o.value === item.facts?.like)?.icon || 'like';
  return 'like';
}

const answered = (settings, id) => Boolean(id) && (settings?.answered || []).includes(id);

/**
 * The card's figures and facts.
 *   -> { total, partial, head, day, nights, dates, month, high, minutes,
 *        stops, way, crowd, pct, goodFor: [like keys], fitReasons: [{ item, answer, icon }] }
 */
export function cardView(trip, destinations = {}, settings = null) {
  const group = Number.isFinite(trip.total?.group) ? trip.total.group : trip.total?.perPerson;
  const f = cardFacts(trip, destinations);
  const goodFor = matchBars(trip)
    .filter((b) => b.pct >= LIKE_MIN)
    .map((b) => b.key)
    .filter((k, i, a) => a.indexOf(k) === i)
    .slice(0, 3);
  const fitReasons = (trip.reasons || []).slice(0, 3).map((item) => {
    const q = reasonAnswer(item.key);
    return { item, answer: answered(settings, q) ? q : null, icon: reasonIcon(item) };
  });
  return {
    total: Number.isFinite(group) ? group : null,
    partial: totalLeavesOut(trip),
    head: groupHead(trip),
    day: dayPrice(trip),
    nights: Number.isFinite(trip.nights) ? trip.nights : null,
    dates: trip.dates?.out && trip.dates?.back ? { out: trip.dates.out, back: trip.dates.back } : null,
    month: trip.month || null,
    high: f.high,
    minutes: f.minutes,
    stops: f.stops,
    way: f.way,
    crowd: f.crowd,
    pct: Number.isFinite(trip.match?.pct) ? trip.match.pct : null,
    goodFor,
    fitReasons,
  };
}

/**
 * A short date range for a card, the way the comp writes it: "12 to 19 May"
 * inside one month, "30 Apr to 6 May" across two; no year (a trip is priced
 * at most a year ahead). Through `t('plan.dateRange')` so each language keeps
 * its own word for "to".
 */
export function dateSpan(t, out, back, lang = 'en') {
  if (!out || !back) return '';
  const d = (iso) => new Date(`${iso}T12:00:00Z`);
  // English cards read day first ("19 May"), as every English date in the app.
  const dm = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const sameMonth = out.slice(0, 7) === back.slice(0, 7);
  const a = sameMonth ? String(d(out).getUTCDate()) : dm.format(d(out));
  return t('plan.dateRange', { a, b: dm.format(d(back)) });
}

/**
 * A fit reason's short head for its tile: "24° in May", "2 h 40, direct",
 * the like's own label; else the reason's full sentence.
 */
export function reasonHead(item, { t, lang = 'en' }) {
  const f = item.facts || {};
  switch (item.key) {
    case 'tf.reason.weather':
      return t('tf.fit.weather', { c: f.c, month: monthName(f.month, lang) });
    case 'tf.reason.direct': {
      const time = shortDuration(t, f.minutes);
      return time ? t('tf.fit.direct', { time }) : factText(item, { t, lang });
    }
    case 'tf.reason.closeAirport':
      return t('tf.fit.airport', { m: f.minutes });
    case 'tf.reason.quiet':
      return t('tf.fit.quiet', { month: monthName(f.month, lang) });
    default:
      return f.like ? likeLabel(t, f.like) : factText(item, { t, lang });
  }
}

/**
 * The line under a reason's head that names the answer behind it ("You asked
 * for warm and sunny"), or '' when that answer was not given.
 *   r          one of cardView's fitReasons
 *   settings   the trip's answers
 */
export function reasonSub(r, settings, { t, lang = 'en' }) {
  if (!r.answer) return '';
  const g = settings?.guide || {};
  const low = (s) => (lang === 'de' ? s : s.toLocaleLowerCase(lang));
  const label = (id, v) => {
    const key = QUESTIONS[id]?.options?.find((o) => o.value === v)?.labelKey;
    return key ? t(key) : '';
  };
  if (r.answer === 'g:weather') {
    const w = label('g:weather', g.weather);
    return w ? t('tf.fit.asked', { what: low(w) }) : '';
  }
  if (r.answer === 'g:reach') {
    const w = label('g:reach', g.reach);
    return w ? t('tf.fit.asked', { what: low(w) }) : '';
  }
  if (r.answer === 'g:avoid') return (g.avoid || []).includes('crowds') ? t('tf.fit.avoided', { what: low(label('g:avoid', 'crowds')) }) : '';
  if (r.answer === 'g:likes') {
    const like = r.item.facts?.like;
    if (!like || !(g.likes || []).includes(like)) return '';
    return g.likes[0] === like ? t('tf.fit.likeMost') : t('tf.fit.asked', { what: low(likeLabel(t, like)) });
  }
  return '';
}

/*
 * What Ask says when a line is no question about a trip (ROADMAP E1, E7): one
 * warm line, and one way on that fits, drawn with the parts of any other answer
 * (the shape of scopeView in answerView.js). What the line is comes from
 * lib/ask/talk.js, the words from `askTalk.*`, written apart in each language.
 *
 *   talkView(talk, { q, before, reply }, ctx) -> { type, say, cards, list, follow, notes }
 *     talk    { kind, topic, wish } of talkOf
 *     before  the questions asked before this one in the chat, oldest first
 *     reply   a line of the model that passed lib/ask/talkReply.js, or null
 *
 * Where a topic has several lines the question picks one, so the same question
 * reads the same next time. Said twice in a row, or after another question that
 * picked the same line, it is the next one: nobody gets one joke twice running.
 *
 * What the `app` lines state is looked up, not remembered. Look here first when
 * one of these changes: lib/pricing.js (free, no pass), lib/partnerLink.js and
 * the partner page (commission), functions/_lib/askLimits.js (20 written answers),
 * the account page (delete, data), browse/trips (invite, bookings, PDF).
 *
 * The two `distress` lines name 112 and findahelpline.com, and offer no trip.
 *   112: free of charge in every EU country, for police, ambulance and fire,
 *        https://europa.eu/youreurope/citizens/travel/security-and-emergencies/emergency/index_en.htm
 *   findahelpline.com: free, confidential help lines per country, the page the
 *        International Association for Suicide Prevention sends people to,
 *        https://www.iasp.info/crisis-centres-helplines/
 * Both read on 2026-12-24.
 */
import { matchGuided, vibeScore } from '../../lib/guidedSearch.js';
import { plain } from '../../lib/ask/scope.js';
import { PASSES_ON } from '../../lib/pricing.js';
import { formatMoney } from '../../lib/money.js';
import { localTownName } from '../../lib/townNames.js';
import { placeVm } from '../explore/front/viewModels.js';

/** Every way on is a question Ask reads right in all six languages (tests/askTalk.test.mjs asks them). */
const GO = {
  food: 'askTalk.go.food', quietsea: 'askTalk.go.quietsea', castles: 'askTalk.go.castles', mountains: 'askTalk.go.mountains', nature: 'askTalk.go.nature',
  night: 'askTalk.go.night', art: 'askTalk.go.art', romantic: 'askTalk.go.romantic', old: 'askTalk.go.old',
  sea: 'askv.q.sea', versus: 'askv.q.versus', rome: 'askv.q.rome', trails: 'askv.q.trails', rides: 'askv.q.rides', villages: 'askv.q.villages',
  cheap: 'askTalk.go.cheap', quiet: 'askTalk.go.quiet',
};
const THREE = ['sea', 'versus', 'rome'];

/** Per topic the way on of each line, in the order of the lines (`askTalk.<topic>.1` and on). */
export const LINES = {
  'joke.tell': ['mountains', 'sea', 'cheap', 'rome'],
  'joke.told': ['food', 'versus', 'night'],
  'joke.knock': ['cheap'],
  'joke.rather': ['versus'],
  'joke.silly': ['quiet', 'trails'],
  'absurd.space.none': ['food', 'mountains'],
  'absurd.story.none': ['castles', 'old'],
  'absurd.time.none': ['old', 'castles'],
  'absurd.odd.none': ['trails', 'castles'],
  'smalltalk.hello': ['cheap', 'villages', 'sea'],
  'smalltalk.how': ['trails', 'rides'],
  'smalltalk.thanks': ['old', 'versus', 'sea'],
  'smalltalk.bye': ['quietsea', 'old'],
  'smalltalk.robot': ['versus', 'old'],
  'smalltalk.who': ['cheap', 'versus'],
  'smalltalk.love': ['romantic', 'romantic'],
  'knowledge.write': ['old'],
  'knowledge.translate': ['food'],
  'knowledge.recipe': ['food', 'food'],
  'knowledge.code': ['nature'],
  'knowledge.money': ['cheap'],
  'knowledge.sport': ['rides'],
  'knowledge.news': ['quiet'],
  'knowledge.math': ['villages', 'cheap'],
  'knowledge.health': ['quiet'],
  'knowledge.school': ['art'],
  'knowledge.home': ['cheap'],
  'knowledge.other': ['versus', 'trails', 'art'],
  'personal.setback': ['quiet'],
  'personal.hungry': ['food'],
  'personal.grief': [null],
  'personal.good': ['quietsea', 'food'],
  'personal.birthday': ['food', 'versus'],
  'personal.love': ['quietsea', 'old'],
  'personal.crush': ['romantic'],
  'personal.nervous': ['quietsea'],
  'personal.lonely': ['trails'],
  'personal.tired': ['quiet'],
  'personal.bored': ['rome', 'versus'],
  'personal.angry': ['mountains'],
  'personal.oops': ['food'],
  'personal.day': ['quiet'],
  'rude.wrong': ['rome'],
  'rude.politics': ['versus'],
  'rude.belief': ['quiet'],
  'rude.rude': ['sea', 'versus', 'cheap'],
  'rules.code': ['cheap'],
  'rules.data': ['quietsea'],
  'rules.words': ['old', 'mountains'],
  'fragment.emoji': [THREE],
  'fragment.empty': [THREE],
  'fragment.keys': [THREE],
  'fragment.half': [THREE, THREE],
};
/** Lines over the cards of a wish that is partly real: how many there are. */
const REAL = { space: 2, story: 2, time: 2, odd: 2 };
const APP = new Set('cancel refund delete privacy password lost undo book partner free fresh estimate source account language bookings from export together saved save limit countries broken install offline who help can other'.split(' '));

/** The question as a number, the same every time. */
function hash(q) {
  let h = 7;
  for (const c of plain(q)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** Which of `n` lines: the question's own, or the next one when the line before it was the same. */
export function pick(q, n, before = []) {
  let last = -1;
  for (const one of [...before, q]) {
    const i = hash(one) % n;
    last = n > 1 && i === last ? (i + 1) % n : i;
  }
  return last;
}

/** The month after this one: cheap and quiet are asked of a month somebody can still go in. */
const nextMonth = (at) => ((new Date(at || Date.now()).getMonth() + 1) % 12) + 1;

function chips(names, ctx, at) {
  const { t, labels } = ctx;
  const n = nextMonth(at);
  const month = (labels?.monthInline || labels?.month)?.(n) ?? String(n);
  return [].concat(names || []).map((x) => t(GO[x], { month, price: formatMoney(100, { precision: 'whole' }) }));
}

const SHOWN = 3;
const scoreOf = (p) => (p?.rating?.unscored ? -1 : p?.rating?.score ?? -1);

/** The places a mood stands for: the ones that have most of it, and of those the best scored. */
function placesFor(vibe, { rows, guided }) {
  return (rows || []).filter((p) => matchGuided(p, { vibe }, { guided, nearRow: null }))
    .sort((a, b) => vibeScore(guided, b.id, vibe) - vibeScore(guided, a.id, vibe) || scoreOf(b) - scoreOf(a)).slice(0, SHOWN);
}

/** "A hotel on the moon by the sea": the line about the moon, and real places by the sea. */
function wishView({ topic, wish }, turn, ctx) {
  const { t, lang, byId } = ctx;
  const place = wish.place ? byId?.get(wish.place) : null;
  const picks = place ? [place] : wish.vibe ? placesFor(wish.vibe, ctx) : [];
  if (!picks.length) return null;
  const moon = topic === 'space' && wish.vibe === 'beach' && / (?:moon|maan|mond|lune|luna) /.test(plain(turn.q));
  const say = place ? t('askTalk.absurd.place.1', { place: localTownName(place.id, place.city, lang) })
    : moon ? t('askTalk.absurd.moonsea')
      : t(`askTalk.absurd.${topic}.real.${pick(turn.q, REAL[topic], turn.before) + 1}`);
  return {
    type: 'talk', say, cards: picks.map((p) => ({ vm: placeVm(p, { lang }), foot: null })),
    list: place ? null : { kind: 'places', state: null, n: null, facets: { vibe: wish.vibe } },
    follow: [], notes: [], subject: picks[0],
  };
}

export function talkView(talk, turn, ctx) {
  const { t } = ctx;
  const { kind, topic, wish } = talk;
  const view = (say, go = null) => ({ type: 'talk', say, cards: [], follow: chips(go, ctx, turn.at), notes: [] });
  if (kind === 'distress') return view(t(topic === 'afraid' ? 'askTalk.distress.afraid' : 'askTalk.distress.self'));
  if (kind === 'app') {
    // With a pass for sale these two would be wrong, and nobody has written what is right then.
    const about = topic === 'pass' ? 'free' : topic;
    const known = APP.has(about) && !(about === 'free' && PASSES_ON);
    return view(t(`askTalk.app.${known ? about : 'other'}`), about === 'can' ? THREE : null);
  }
  if (kind === 'absurd' && wish) {
    const shown = wishView(talk, turn, ctx);
    if (shown) return shown;
  }
  const key = [kind === 'absurd' ? `absurd.${topic}.none` : `${kind}.${topic}`, `${kind}.other`, 'knowledge.other'].find((k) => LINES[k]);
  const ways = LINES[key];
  const i = pick(turn.q, ways.length, turn.before);
  return view(turn.reply || t(`askTalk.${key}.${i + 1}`), ways[i]);
}

/*
 * The questions the guide offers (K1, Explore's final round): on the front
 * the kind's own first, on a page the page's own, each with a photo. The
 * same first question is the one the guide says out loud beside its button.
 */
import sea from '../../assets/explore/kind-beaches.webp';
import trails from '../../assets/explore/kind-trails.webp';
import lakes from '../../assets/explore/kind-lakes.webp';
import mountains from '../../assets/explore/kind-mountains.webp';
import cycling from '../../assets/explore/kind-cycling.webp';
import { formatMoney } from '../../lib/money.js';
import { localTownName } from '../../lib/townNames.js';

const OF_KIND = { places: ['sea', sea], beaches: ['sea', sea], trails: ['trails', trails], lakes: ['lakes', lakes], mountains: ['peak', mountains], cycling: ['rides', cycling] };
/** A page's kind (askContext.js) and the front's kind it belongs to. */
const OF_PAGE = { trail: 'trails', beach: 'beaches', lake: 'lakes', mountain: 'mountains', cycle: 'cycling' };
const LISBON = 'LIS';
const PRAGUE = 'PRG';
const LAND = new Set(['country', 'region']);

/** What the guide says beside its button. */
export function sayFor({ subject, kind }, t) {
  if (subject?.kind === 'place') return t('askv.f.when', { place: subject.name });
  if (LAND.has(subject?.kind)) return t('askv.q.villages', { price: formatMoney(100) });
  return t(`askv.q.${(OF_KIND[subject ? OF_PAGE[subject.kind] : kind] || OF_KIND.places)[0]}`);
}

/** [{ q, src, place }]: a question with its photo, or the town whose photo it takes. */
export function promptsFor({ subject, kind }, { t, lang, byId }) {
  const town = (id) => byId.get(id) || null;
  const own = (k) => { const [name, src] = OF_KIND[k] || OF_KIND.places; return { q: t(`askv.q.${name}`), src }; };
  const villages = { q: t('askv.q.villages', { price: formatMoney(100) }), place: town('gem:hallstatt'), src: lakes };
  const versus = { q: t('askv.q.versus'), place: town(PRAGUE), src: sea };
  const rome = { q: t('askv.q.rome'), place: town('FCO'), src: mountains };
  if (!subject) {
    const list = [own(kind), own('places'), villages, versus, rome];
    return list.filter((x, i) => list.findIndex((y) => y.q === x.q) === i);
  }
  const shots = subject.photos?.length ? subject.photos : [subject.photo || ''];
  const shot = (i) => shots[i % shots.length];
  if (subject.kind === 'place') {
    const place = subject.name;
    const other = town(subject.id === LISBON ? PRAGUE : LISBON);
    return [
      { q: t('askv.f.when', { place }), src: shot(1) },
      { q: t('askv.f.cost', { place }), src: shot(2) },
      { q: t('askv.f.days', { place }), src: shot(3) },
      ...(other ? [{ q: t('askv.q.or', { a: place, b: localTownName(other.id, other.city, lang) }), place: other }] : []),
    ];
  }
  // The answers stay in that country (lib/ask/read.js).
  if (LAND.has(subject.kind)) return [villages, own('trails'), own('lakes'), versus];
  const mine = own(OF_PAGE[subject.kind]);
  return [{ ...mine, src: shot(1) || mine.src }, villages, versus, rome];
}

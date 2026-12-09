import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { formatMoney } from '../../lib/money.js';
import { usePlaceNames } from '../PlaceName.jsx';
import { Face } from '../ui/Face.jsx';

// Places with a licensed photo in the catalogue, the first three that have one.
const PLACES = ['OPO', 'LIS', 'NAP', 'FLR', 'PRG', 'BCN'];
const SHE = 'Lien';
const HE = 'Arne';

/**
 * What Friends holds, before you have any (K1, owner 2026-12-09, comp round
 * 1 A: "show everything vrienden can do, even if someone has no friends"):
 * three real-looking moments on the page itself, marked Example, none of them
 * a control. Days together as a photo card, a group's vote, money to settle.
 * "See the whole example" under the invite opens the full example page.
 */
export function ExampleCards({ destinations, me, meName }) {
  const { t } = useI18n();
  const ids = PLACES.filter((k) => destinations?.[k]?.image?.url).slice(0, 3);
  const name = usePlaceNames(destinations, ids);
  const [a, b, c] = ids.map((id) => ({ id, d: destinations[id] }));
  const city = (p) => (p ? name(p.id, p.d.city) : '');
  const owes = t('vr.owesYou', { who: HE, amount: '\u0000' }).split('\u0000');
  return (
    <section className="fr-ex" aria-labelledby="fr-ex-h">
      <div className="fr-ex-head">
        <h2 className="fr-ex-h" id="fr-ex-h">{t('ng.examples')}</h2>
        <span className="fr-ex-tag">{t('ng.exampleTag')}</span>
      </div>
      <ul className="fr-ex-l">
        {a && (
          <li className="fr-ex-meet">
            <HeroImage url={a.d.image.url} image={a.d.image} className="fr-ex-img" maxWidth={960} ratio={[16, 7]} sizes="(min-width: 768px) 560px, 92vw" />
            <span className="fr-ex-pill">{t('vr.daysTogether', { n: 3 })}</span>
            <span className="fr-ex-meet-t">
              <small>{t('ng.exDates')}</small>
              <b>{t('vr.youAndIn', { who: SHE, city: city(a) })}</b>
            </span>
            <span className="fr-ex-duo" aria-hidden="true">
              <Face id={me} me={me} name={meName} size="s" />
              <span className="fr-face fr-face-s fr-tone-2"><span className="fr-face-i">{SHE[0]}</span></span>
            </span>
          </li>
        )}
        <li className="fr-ex-vote">
          <span className="fr-ex-grid" aria-hidden="true">
            {[b, c].map((p) => (p ? <HeroImage key={p.id} url={p.d.image.url} image={p.d.image} className="fr-ex-mini" maxWidth={120} ratio={[1, 1]} sizes="32px" /> : null))}
            <span className="fr-face fr-face-s fr-tone-3"><span className="fr-face-i">{HE[0]}</span></span>
            <span className="fr-face fr-face-s fr-tone-2"><span className="fr-face-i">{SHE[0]}</span></span>
          </span>
          <span className="fr-ex-vote-t">
            <b>{t('ng.exGroup')}</b>
            {b && <span>{t('vr.placeLeads', { place: city(b), n: 3 })}</span>}
          </span>
          <span className="fr-ex-go" aria-hidden="true">{t('ng.exVote')}</span>
        </li>
        <li className="fr-ex-owe">
          <span className="fr-face fr-face-m fr-tone-3" aria-hidden="true"><span className="fr-face-i">{HE[0]}</span></span>
          <span className="fr-ex-owe-t">{owes[0]}<b className="num">{formatMoney(43, { precision: 'whole' })}</b>{owes[1] || ''}</span>
        </li>
      </ul>
    </section>
  );
}

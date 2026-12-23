import React, { useEffect, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { activeLocale } from '../../../lib/localeState.js';
import { Button } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import {
  BeachIcon, BootIcon, BulbIcon, CastleIcon, CityIcon, CompassIcon, DiamondIcon, DiningIcon, EuroIcon, FriendsIcon,
  LakeIcon, LotusIcon, MasksIcon, MuseumIcon, MusicIcon, ShoppingIcon, SnowIcon, SunIcon, TreeIcon,
} from '../../../components/Icons.jsx';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { nodeFacet, nodeLabel, parentsOf } from '../../../lib/taste/profile.js';
import { EvidenceAll, EvidenceLine } from '../../mytrips/TasteEvidence.jsx';
import { getTasteInputs, subscribeTasteInputs } from '../../mytrips/tasteInputs.js';
import { useTasteProfile } from '../../mytrips/useTasteProfile.js';
import { PictureTile } from './PictureTile.jsx';

/** What the grid offers before Viantra has read anything: one of each kind
 *  of trip people make, all nodes of the app's own taxonomy. */
const STARTERS = ['set.beach', 'act.food', 'act.hiking', 'set.mountains', 'set.big-city', 'set.heritage', 'act.art', 'act.nightlife'];

const ICONS = {
  'set.beach': BeachIcon, 'set.coast': BeachIcon, 'set.island': BeachIcon, 'set.freshwater': LakeIcon,
  'set.green': TreeIcon, 'set.heritage': CastleIcon, 'set.mountains': HouseIcon.mountains, 'set.urban': CityIcon,
  'act.adventure': CompassIcon, 'act.cycling': HouseIcon.cycling, 'act.food': DiningIcon, 'act.hiking': BootIcon,
  'act.nightlife': MusicIcon, 'act.shopping': ShoppingIcon, 'act.art': MuseumIcon, 'act.performing-arts': MasksIcon,
  'act.live-music': MusicIcon, 'act.sightseeing': MuseumIcon, 'act.water': LakeIcon, 'act.wellness': LotusIcon,
  'act.winter': SnowIcon, 'trav.who': FriendsIcon, 'trav.style': FriendsIcon, 'prac.season': SunIcon, 'prac.cost': EuroIcon,
  'vibe.fame': DiamondIcon,
};
const FACET_ICONS = { activity: CompassIcon, setting: CityIcon, vibe: BulbIcon, traveller: FriendsIcon, practical: SunIcon };
const iconOf = (node) => ICONS[[node, ...parentsOf(node)].find((n) => ICONS[n])] || FACET_ICONS[nodeFacet(node)] || CompassIcon;

const GROUNDS = ['bunk', 'hotel', 'boot', 'cottage', 'passport', 'table'].map((g) => `var(--clay-${g})`);

/**
 * Interesses: what the traveller goes for, as pictures, several at once. The
 * ones Viantra read from their saves and trips come first and can be turned
 * down ("Niet ik"); the rest are there to say yes to. The verdicts are the
 * taste chips' own (lib/taste/store.js), which rank the trip finder and the
 * place pages.
 */
export function InterestsChoice({ close }) {
  const { t } = useI18n();
  const destinations = useSettings()?.data?.destinations;
  const locale = activeLocale();
  const [inputs, setInputs] = useState(getTasteInputs);
  useEffect(() => subscribeTasteInputs(setInputs), []);
  const { profile, verdicts, onVerdict, clear } = useTasteProfile({
    saves: inputs.saves, trips: inputs.trips, destinations, userId: inputs.userId, all: true,
  });
  const read = [...profile.shown, ...profile.held, ...profile.hidden];
  const yes = Object.keys(verdicts).filter((n) => verdicts[n].v === 'accept');
  // The order is settled when the sheet opens: a yes sorts first in the
  // profile, and a tile that jumps away under the finger reads as a mistake.
  const [order] = useState(() => {
    const first = [...yes, ...profile.shown.map((c) => c.node), ...profile.hidden.map((c) => c.node)];
    return [...new Set([...first, ...STARTERS])].filter((n) => nodeFacet(n)).slice(0, Math.max(STARTERS.length, new Set(first).size));
  });
  const [whyOpen, setWhyOpen] = useState(false);
  const rest = read.filter((c) => c.evidence.all.length > 0);
  return (
    <>
      <div className="cho-grid is-low" role="group" aria-label={t('choice.interests')}>
        {order.map((node, i) => {
          const v = verdicts[node]?.v || null;
          const label = nodeLabel(node, locale);
          const facet = nodeFacet(node);
          // "Niet ik" answers a guess, so it stands only where Viantra made one.
          const guessed = v === 'reject' || read.some((c) => c.node === node);
          return (
            <PictureTile
              key={node}
              Icon={iconOf(node)}
              ground={GROUNDS[i % GROUNDS.length]}
              label={label}
              on={v === 'accept'}
              className={v === 'reject' ? 'is-no' : ''}
              onClick={() => onVerdict({ node, facet }, v === 'accept' ? null : 'accept')}
            >
              {guessed && (
                <Pressable
                  className="cho-no"
                  aria-pressed={v === 'reject'}
                  aria-label={t('taste.profile.noAria', { label })}
                  haptic="tick"
                  onClick={() => onVerdict({ node, facet }, v === 'reject' ? null : 'reject')}
                >
                  <span>{t('taste.profile.no')}</span>
                </Pressable>
              )}
            </PictureTile>
          );
        })}
      </div>
      {rest.length > 0 && (
        <section className="cho-why">
          <Pressable className="cho-fold" aria-expanded={whyOpen} aria-controls="cho-why" onClick={() => setWhyOpen(!whyOpen)}>
            <span>{t('choice.why')}</span>
            <HouseIcon.next size={18} className="cho-fold-chev" />
          </Pressable>
          {whyOpen && (
            <ul className="cho-why-list tp" id="cho-why">
              {rest.map((c) => (
                <li key={c.node}>
                  <b>{nodeLabel(c.node, locale)}</b>
                  <EvidenceLine ev={c.evidence} />
                  <EvidenceAll node={c.node} label={nodeLabel(c.node, locale)} ev={c.evidence} locale={locale} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {Object.keys(verdicts).length > 0 && (
        <Button variant="quiet" block className="cho-clear" onClick={clear}>{t('taste.profile.clear')}</Button>
      )}
      <Button variant="primary" block className="cho-done" onClick={close}>{t('settings.done')}</Button>
    </>
  );
}

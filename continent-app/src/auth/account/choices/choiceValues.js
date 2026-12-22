import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { startPlace } from '../../../lib/settings/summary.js';
import { matchProfile, PROFILE_LABEL_KEYS } from '../../../browse/styles/spendBits.jsx';
import { partyOf, partyText } from '../../../lib/party.js';
import { passportFlag, usePassport } from '../../../lib/passport.js';
import { useTasteVerdicts } from '../../../lib/taste/store.js';
import { activeLocale } from '../../../lib/localeState.js';
import { sleepLabel, sleepPick } from './sleepPicks.js';
import house from '../../../assets/clay/house.webp';
import table from '../../../assets/clay/table.webp';
import coffee from '../../../assets/clay/coffee.webp';
import boot from '../../../assets/clay/boot.webp';
import passport from '../../../assets/clay/passport.webp';

/** The six tiles of "Zo reis je", in the comp's order. */
export const CHOICE_IDS = Object.freeze(['home', 'party', 'sleep', 'eat', 'interests', 'passport']);

const LOOK = {
  home: { picture: house, ground: 'var(--clay-house)', light: false },
  party: { picture: table, ground: 'var(--clay-table)', light: true },
  eat: { picture: coffee, ground: 'var(--clay-coffee)', light: false },
  interests: { picture: boot, ground: 'var(--clay-boot)', light: true },
  passport: { picture: passport, ground: 'var(--clay-passport)', light: false },
};

/**
 * What a tile says about one choice, live from the shared settings:
 *   name     the choice's one name, "Slapen"
 *   label    what is set now, "Hele woning"; "Kies" when nothing is
 *   set      false while the traveller has not answered
 *   picture  the clay picture's url (decorative, alt="")
 *   ground   the tile's ground colour, as a CSS value
 *   light    true when words on that ground are cream
 *   flag     an ISO2 code (or 'EU') for the passport's round flag, else null
 */
export function useChoiceValue(id) {
  const { t, lang } = useI18n();
  const s = useSettings();
  const pass = usePassport();
  const interests = useInterestNames(id === 'interests');
  return useMemo(() => {
    const base = { id, name: t(`choice.${id}`), flag: null, set: true, ...LOOK[id] };
    const unset = { ...base, label: t('choice.pick'), set: false };
    if (id === 'passport') {
      return pass ? { ...base, label: t(`passport.short.${pass.group}`), flag: passportFlag(pass.group) } : unset;
    }
    if (id === 'interests') {
      return interests.length ? { ...base, label: wordList(interests, lang) } : unset;
    }
    if (id === 'sleep') {
      const pick = sleepPick(s?.stayTier);
      return { ...base, picture: pick.picture, ground: pick.ground, light: pick.light, label: sleepLabel(t, s?.stayTier) };
    }
    if (!s) return unset;
    if (id === 'home') {
      const from = s.model ? startPlace(s.model, s.data, lang) : '';
      return from ? { ...base, label: from } : unset;
    }
    if (id === 'party') {
      return { ...base, label: partyText(t, partyOf({ group_size: s.party, children: s.children, babies: s.babies })) };
    }
    const profile = matchProfile(s.lifestyle || {});
    return { ...base, label: profile ? t(PROFILE_LABEL_KEYS[profile]) : t('lifestyle.custom') };
  }, [id, t, lang, s, pass, interests]);
}

const NONE = [];

/**
 * The names of the interests the traveller said yes to, newest first. The
 * taxonomy is large, so it loads only once there is a yes to name.
 */
function useInterestNames(on) {
  const { verdicts } = useTasteVerdicts();
  const { lang } = useI18n();
  const [names, setNames] = useState(NONE);
  useEffect(() => {
    const yes = on ? Object.keys(verdicts).filter((k) => verdicts[k].v === 'accept') : NONE;
    if (!yes.length) { setNames(NONE); return undefined; }
    let live = true;
    yes.sort((a, b) => verdicts[b].at - verdicts[a].at);
    import('../../../lib/taste/profile.js').then(({ nodeLabel, isNode }) => {
      if (live) setNames(yes.filter(isNode).map((n) => nodeLabel(n, activeLocale())));
    }, () => {});
    return () => { live = false; };
  }, [on, verdicts, lang]);
  return names;
}

/** "Stranden, eten": the first two, the second in a sentence's lower case
 *  (German nouns and names in capitals keep theirs). */
function wordList(names, lang) {
  return names.slice(0, 2).map((n, i) => (
    i && lang !== 'de' && /^\p{Lu}\p{Ll}/u.test(n) ? n.charAt(0).toLowerCase() + n.slice(1) : n
  )).join(', ');
}

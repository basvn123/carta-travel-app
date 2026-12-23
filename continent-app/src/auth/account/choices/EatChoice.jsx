import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { RadioGroup } from '../../../browse/styles/studioKit.jsx';
import { LifestyleCounts } from '../../../browse/styles/StaySpendFields.jsx';
import { PROFILES, PROFILE_ICONS, PROFILE_LABEL_KEYS, matchProfile } from '../../../browse/styles/spendBits.jsx';
import { PictureTile, useCloseAfter } from './PictureTile.jsx';
import '../../../styles/79-style-page.css';

const GROUNDS = {
  Backpacker: 'var(--clay-boot)',
  Easygoing: 'var(--clay-bunk)',
  Foodie: 'var(--clay-hotel)',
  'Cafe & culture': 'var(--clay-table)',
  Nightlife: 'var(--clay-cottage)',
  Family: 'var(--clay-passport)',
};

/** Eten en tempo: the six presets as pictures, and the seven counts behind
 *  them for whoever wants their own. */
export function EatChoice({ labelId, close }) {
  const { t } = useI18n();
  const s = useSettings();
  const closeAfter = useCloseAfter(close);
  if (!s) return null;
  const now = matchProfile(s.lifestyle || {});
  return (
    <>
      <RadioGroup labelledBy={labelId} className="cho-grid is-low">
        {Object.keys(PROFILES).map((name) => (
          <PictureTile
            key={name}
            radio
            Icon={PROFILE_ICONS[name]}
            ground={GROUNDS[name]}
            label={t(PROFILE_LABEL_KEYS[name])}
            on={name === now}
            onClick={(e) => { s.set.setLifestyle(PROFILES[name]); closeAfter(e, 560); }}
          />
        ))}
      </RadioGroup>
      <LifestyleCounts lifestyle={s.lifestyle} onLifestyle={s.set.setLifestyle} />
    </>
  );
}

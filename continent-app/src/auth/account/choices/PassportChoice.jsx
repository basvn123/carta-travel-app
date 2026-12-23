import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { CountryFlag } from '../../../components/CountryFlag.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { RadioGroup } from '../../../browse/styles/studioKit.jsx';
import { ENTRY_GROUPS } from '../../../lib/entryRules.js';
import { PASSPORT_FLAGS, setPassportGroup, usePassport } from '../../../lib/passport.js';
import { useCloseAfter } from './PictureTile.jsx';

const STAR = 'M12 2.5l2.9 6.2 6.7.8-5 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.3-6.7-5-4.6 6.7-.8z';

/** The gold emblem of each cover, drawn for Viantra: a ring of stars, a
 *  crowned shield, a globe, a stamp. No state's own arms. */
const EMBLEMS = {
  eu: Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return (
      <path key={i} fill="currentColor" stroke="none" d={STAR}
        transform={`translate(${(31 + 26 * Math.sin(a)).toFixed(1)} ${(31 - 26 * Math.cos(a)).toFixed(1)}) scale(.5)`} />
    );
  }),
  uk: (
    <>
      <path strokeWidth="2.2" d="M37 9l24 9v17c0 15-10 25-24 30C23 60 13 50 13 35V18z" />
      <path strokeWidth="1.6" d="M22 45l3-17 7 8 5-12 5 12 7-8 3 17z" />
      <path strokeWidth="1.6" d="M22 51h30" />
    </>
  ),
  visa_free: (
    <>
      <circle cx="37" cy="37" r="28" strokeWidth="2.2" />
      <path strokeWidth="1.7" d="M9 37h56M37 9c9 8 13 17 13 28s-4 20-13 28c-9-8-13-17-13-28s4-20 13-28z" />
    </>
  ),
  visa: (
    <>
      <circle cx="37" cy="37" r="28" strokeWidth="2.2" />
      <circle cx="37" cy="37" r="21" strokeWidth="1.3" strokeDasharray="2.5 3" />
      <path strokeWidth="3" d="M27 38l7 7 14-16" />
    </>
  ),
};

/** Paspoort (comp phone 02): four passports to pick up, each with its own
 *  cover, emblem and flags. The group is all that is asked or kept. */
export function PassportChoice({ labelId, close }) {
  const { t } = useI18n();
  const now = usePassport()?.group || null;
  const closeAfter = useCloseAfter(close);
  return (
    <RadioGroup labelledBy={labelId} className="cho-passes">
      {ENTRY_GROUPS.map((group) => (
        <Pressable
          key={group}
          className={`cho-pass is-${group}`}
          role="radio"
          aria-checked={group === now}
          haptic="tick"
          onClick={(e) => { setPassportGroup(group); closeAfter(e, 620); }}
        >
          <svg className="cho-pass-em" viewBox="0 0 74 74" fill="none" stroke="currentColor" aria-hidden="true">{EMBLEMS[group]}</svg>
          <span className="cho-pass-fl" aria-hidden="true">
            {PASSPORT_FLAGS[group].map((c) => <span key={c}><CountryFlag country={c} /></span>)}
          </span>
          <b>{t(`passport.${group}`)}</b>
          <span className="cho-tick" aria-hidden="true"><HouseIcon.check size={17} /></span>
        </Pressable>
      ))}
    </RadioGroup>
  );
}

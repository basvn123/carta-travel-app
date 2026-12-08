import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { MenuSheet, MenuRow } from './MenuSheet.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { CheckIcon } from '../../components/Icons.jsx';
import { FAV_KIND_LABEL } from '../../lib/favorites.js';

/**
 * Saved's "More" (K1, reel tabs v2, checkpoint E, commit 6,
 * `mytrips-saved-states.png`): the filters that do not fit the chip row and
 * the price view, one row each with what it holds now under its name.
 *
 *   kinds     [[kind, n]] the kinds not in the row
 *   kind      the chosen kind ('all' or one of them)
 *   countries [[cc, name, n]] the countries the list holds
 *   cc        the chosen country ('' is all)
 *   fell      { on, n, show } Price fell: on, how many fell, whether it shows
 *   unit      the price view in words ("a day, a person")
 *   onKind, onCc, onFell, onUnit   the same setters the row and the head use
 *
 * Country opens its list in the same sheet; a choice closes the sheet.
 */
export function SavedMore({ kinds = [], kind = 'all', countries = [], cc = '', fell = null, unit = '', onKind, onCc, onFell, onUnit, onClose }) {
  const { t } = useI18n();
  const [step, setStep] = useState('main');
  const n = (k) => t(k === 1 ? 'mt.saves1' : 'mt.savesN', { n: k });
  const ccName = countries.find(([c]) => c === cc)?.[1] || '';
  const tick = (on) => (on ? <CheckIcon size={18} /> : null);
  return (
    <MenuSheet title={t(step === 'country' ? 'mte.country' : 'mte.more')} labelId="mte-saved-more-title" onClose={onClose}>
      {(close) => (step === 'country' ? (
        <>
          <MenuRow icon={<HouseIcon.map size={20} />} aria-current={!cc || undefined} onClick={() => { onCc(''); close(); }}>
            {t('mte.allCountries')}{tick(!cc)}
          </MenuRow>
          {countries.map(([c, name, k]) => (
            <MenuRow key={c} icon={<CountryFlag country={c} size={20} />} aria-current={cc === c || undefined} onClick={() => { onCc(c); close(); }}>
              {name}<small>{n(k)}</small>{tick(cc === c)}
            </MenuRow>
          ))}
        </>
      ) : (
        <>
          {kinds.map(([k, count]) => (
            <MenuRow key={k} icon={<HouseIcon.pinSolid size={20} />} aria-current={kind === k || undefined}
              onClick={() => { onKind(kind === k ? 'all' : k); close(); }}>
              {t(FAV_KIND_LABEL[k])}<small>{n(count)}</small>{tick(kind === k)}
            </MenuRow>
          ))}
          {countries.length > 1 && (
            <MenuRow icon={<HouseIcon.dockExplore size={20} />} aria-haspopup="menu" onClick={() => setStep('country')}>
              {t('mte.country')}<small>{ccName || t('mte.allCountries')}</small>
            </MenuRow>
          )}
          {fell?.show && (
            <MenuRow icon={<HouseIcon.coin size={20} />} aria-current={fell.on || undefined} onClick={() => { onFell(); close(); }}>
              {t('mt.priceFell')}<small>{n(fell.n)}</small>{tick(fell.on)}
            </MenuRow>
          )}
          <MenuRow icon={<HouseIcon.edit size={18} />} onClick={() => { close(); onUnit(); }}>
            {t('mte.howPrices')}<small>{unit}</small>
          </MenuRow>
        </>
      ))}
    </MenuSheet>
  );
}

/** The kinds the chip row holds itself: places and walks, else the two largest. */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper of this sheet
export function rowKinds(kinds) {
  const have = kinds.map(([k]) => k);
  const fixed = ['dest', 'trail'].filter((k) => have.includes(k));
  return fixed.length ? fixed : [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
}

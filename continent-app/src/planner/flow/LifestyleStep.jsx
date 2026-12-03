import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { DEFAULT_LIFESTYLE, offeredStayTiers } from '../../lib/runtime_pricing.js';
import { offeredStayTypes, stayTypeOf } from '../../lib/sleepGroups.js';
import { StayTypes } from './StayTypes.jsx';
import {
  PROFILES, PROFILE_LABEL_KEYS, matchProfile,
  PERIOD_FIELDS, COFFEE_MAX, toCadence,
} from '../../browse/styles/spendBits.jsx';
import { Stepper } from '../../components/FilterControls.jsx';
import { Button, Segmented, Tile, TileGroup } from '../../components/ui/index.js';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { styleName } from '../../browse/styles/styleBits.jsx';
import { openStudioAt } from '../../browse/styles/studioDoors.js';
import { useSettings } from '../../components/SettingsLine.jsx';

// The seven counts in the order the studio's spend step shows them; coffee is a
// day count whatever the cadence.
const COUNTS = [
  ['dinners_per_week', 'lifestyle.dinnersOut'],
  ['lunches_per_week', 'lifestyle.casualMeals'],
  ['fastfood_per_week', 'lifestyle.fastFood'],
  ['self_catered_days_per_week', 'lifestyle.cookAtHome'],
  ['drinks_per_week', 'lifestyle.drinksAtBars'],
  ['coffees_per_day', 'lifestyle.coffeesPerDay'],
  ['club_nights_per_week', 'lifestyle.clubNights'],
];

// K1 (checkpoint D1; judgement plan A2): each profile's glyph as the approved
// question draws it (HouseIcons.jsx), and the tiles in its order.
const PROFILE_GLYPHS = {
  Backpacker: 'profileBackpacker',
  'Cafe & culture': 'profileCafe',
  Easygoing: 'profileEasygoing',
  Family: 'whoFamily',
  Foodie: 'goalFood',
  Nightlife: 'profileNightlife',
};
const PROFILE_ORDER = Object.keys(PROFILE_GLYPHS);
// A profile the rules add later still shows, after the drawn six.
const profileNames = (all) => [...PROFILE_ORDER.filter((n) => all.includes(n)), ...all.filter((n) => !PROFILE_ORDER.includes(n))];

/**
 * The planner's "How do you like to travel?" step (T750; K1, reel tabs v2,
 * checkpoint D1): six profile tiles first, each with its drawn glyph, then
 * two rows that open sheets: "Where you sleep" (three stay types, the stars
 * for a hotel; StayTypes.jsx) and "Fine tune the counts" (per week or per
 * day, the seven counts behind the spend, and the row into the Style
 * Studio). Getting there is its own question since T860. Not a second
 * setting: it reads and writes the same choices.stay_tier and
 * choices.lifestyle every price reads, for this trip (the style is held,
 * not rewritten). The style itself, and how it explores, is edited in the
 * Style Studio only. One quiet line says it can all be changed later.
 */
export function LifestyleStep() {
  const { t } = useI18n();
  const ctx = useFirstRun();
  const choices = ctx?.choices || {};
  // The planner's bed and table are this trip's: the travel style is held,
  // not rewritten (hooks/useTravelStyles.js), as the trip's party is.
  const styles = useSettings()?.travelStyles;
  const setChoices = ctx?.setChoices && ((fn) => { styles?.hold?.(); ctx.setChoices(fn); });
  const [sheet, setSheet] = useState(''); // '' | 'sleep' | 'counts'
  const sleepRef = useRef(null);
  const countsRef = useRef(null);
  const meta = ctx?.data?.meta;
  const stayTier = choices.stay_tier || 'home';
  // The bed chosen now, in words, on the row that opens it.
  const stayLabel = useMemo(() => {
    const ty = offeredStayTypes(offeredStayTiers(meta)).find((x) => x.key === stayTypeOf(stayTier));
    return ty ? t(ty.labelKey) : '';
  }, [meta, stayTier, t]);
  if (!setChoices) return null;

  const ls = choices.lifestyle || DEFAULT_LIFESTYLE;
  const cadence = ls.cadence || 'week';
  const activeProfile = matchProfile(ls);

  const set = (patch) => setChoices((prev) => ({ ...prev, ...patch(prev) }));
  const pickProfile = (name) => set(() => ({ lifestyle: { ...PROFILES[name] } }));
  const setCadence = (c) => set((p) => ({ lifestyle: toCadence(p.lifestyle || DEFAULT_LIFESTYLE, c) }));
  const setCount = (key, v) => set((p) => ({ lifestyle: { ...(p.lifestyle || DEFAULT_LIFESTYLE), [key]: v } }));
  const maxFor = (key) => (key === 'coffees_per_day' ? COFFEE_MAX : PERIOD_FIELDS.find((f) => f.key === key).max[cadence]);
  const close = () => setSheet('');

  return (
    <div className="pf-ls">
      <TileGroup label={t('journey.spendLabel')} kind="choice" columns={3} className="pf-ls-tiles is-spend">
        {profileNames(Object.keys(PROFILES)).map((name) => {
          const Glyph = HouseIcon[PROFILE_GLYPHS[name]];
          return (
            <Tile key={name} kind="choice" selected={activeProfile === name}
              icon={Glyph ? <Glyph size={28} /> : null} onClick={() => pickProfile(name)}>
              {t(PROFILE_LABEL_KEYS[name])}
            </Tile>
          );
        })}
      </TileGroup>
      {!activeProfile && <p className="pf-ls-note">{t('lifestyle.customNote')}</p>}

      <div className="pf-ls-rows">
        <Button ref={sleepRef} variant="quiet" block className="pf-style-row" aria-haspopup="dialog" haptic="tick"
          onClick={() => setSheet('sleep')}>
          <HouseIcon.bed size={20} className="pf-style-row-icon" />
          <span className="pf-style-row-label">{t('lifestyle.stay')}</span>
          <span className="pf-style-row-v">{stayLabel}</span>
          <ChevronRightIcon size={16} className="pf-style-row-chev" />
        </Button>
        <Button ref={countsRef} variant="quiet" block className="pf-style-row" aria-haspopup="dialog" haptic="tick"
          onClick={() => setSheet('counts')}>
          <HouseIcon.tune size={20} className="pf-style-row-icon" />
          <span className="pf-style-row-label">{t('lifestyle.fineTune')}</span>
          <span className="pf-style-row-v">{activeProfile ? t(PROFILE_LABEL_KEYS[activeProfile]) : ''}</span>
          <ChevronRightIcon size={16} className="pf-style-row-chev" />
        </Button>
      </div>

      <p className="pf-ls-later">
        <HouseIcon.tune size={16} />
        <span>{t('pf.sleep.later')}</span>
      </p>

      {sheet === 'sleep' && (
        <SheetShell title={t('lifestyle.stay')} onClose={close} anchorRef={sleepRef} width={440} className="pf-settings pf-ls-sheet">
          <div className="pf-set-edit pf-q">
            <StayTypes />
            <div className="pf-foot">
              <Button variant="primary" block onClick={close}>{t('pf.go.done')}</Button>
            </div>
          </div>
        </SheetShell>
      )}
      {sheet === 'counts' && (
        <SheetShell title={t('lifestyle.fineTune')} onClose={close} anchorRef={countsRef} width={440} className="pf-settings pf-ls-sheet">
          <div className="pf-set-edit pf-q">
            <div className="pf-ls-counts" id="pf-ls-counts">
              <Segmented
                label={t('lifestyle.fineTune')}
                size="sm"
                block
                value={cadence}
                onChange={setCadence}
                options={[{ value: 'week', label: t('lifestyle.perWeek') }, { value: 'day', label: t('lifestyle.perDay') }]}
              />
              {COUNTS.map(([key, labelKey]) => {
                const label = t(labelKey);
                const value = ls[key] ?? 0;
                const max = maxFor(key);
                // A count can be fractional right after a week to day switch
                // (0.4 dinners a day); a step lands on the next whole number.
                const step = (next) => setCount(key, next > value
                  ? Math.min(max, Math.floor(value) + 1)
                  : Math.max(0, Math.ceil(value) - 1));
                return (
                  <div key={key} className="pf-ls-count">
                    <span className="pf-ls-count-label">{label}</span>
                    <Stepper value={value} min={0} max={max} onChange={step} ariaLabel={label}
                      decLabel={t('lifestyle.decrease', { label })} incLabel={t('lifestyle.increase', { label })} />
                  </div>
                );
              })}
            </div>
            {/* Style Studio (G12): how the traveller explores lives in the style,
                so this row opens the studio at that part, never a second editor. */}
            {styles && (
              <Button variant="quiet" block className="pf-style-row" aria-haspopup="dialog"
                onClick={() => { close(); openStudioAt(styles, 'shapes'); }}>
                <HouseIcon.pack size={20} className="pf-style-row-icon" />
                <span className="pf-style-row-label">{t('styles.exploreHalf')}</span>
                <span className="pf-style-row-v">{styles.active ? styleName(t, styles.active) : t('styles.choose')}</span>
                <ChevronRightIcon size={16} className="pf-style-row-chev" />
              </Button>
            )}
            <div className="pf-foot">
              <Button variant="primary" block onClick={close}>{t('pf.go.done')}</Button>
            </div>
          </div>
        </SheetShell>
      )}
    </div>
  );
}

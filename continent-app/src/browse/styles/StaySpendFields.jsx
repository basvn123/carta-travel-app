import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Stepper as CountStepper } from '../../components/FilterControls.jsx';
import NotYet from '../../components/NotYet.jsx';
import { offeredSleepGroups, optionsFor, sleepGroupOf, tierForGroup } from '../../lib/sleepGroups.js';
import { formatMoney } from '../../lib/money.js';
import { styleDayParts } from '../../lib/price/styleDay.js';
import { useStaysVersion } from '../../lib/staysData.js';
import { fitWhole } from '../../lib/price/extras.js';
import {
  COFFEE_MAX, PERIOD_FIELDS, PROFILES, PROFILE_ICONS, PROFILE_LABEL_KEYS, SLEEP_ICONS, matchProfile, toCadence,
} from './spendBits.jsx';
import { Head, RadioGroup, Tile, Track } from './studioKit.jsx';

/**
 * Slapen en eten, screen 2 of the travel style wizard (G12, K1 round 4):
 * the one Lifestyle control (carta-design "Lifestyle control: there is
 * one"). It edits a draft, not the app's choices: nothing reaches a price
 * until the wizard saves.
 *
 *   <StaySpendFields stay={d.stay} lifestyle={d.lifestyle} stayTiers={tiers}
 *     onStay={(tier) => ...} onLifestyle={(ls) => ...} />
 *
 * Ways to sleep are three picture tiles (hostel, home, hotel) with the
 * chosen kind's second question on a sand track under them; eating is the
 * six presets; the seven counts behind a preset sit in a closed fold.
 */
export function StaySpendFields({ stay, lifestyle, stayTiers, onStay, onLifestyle }) {
  const { t } = useI18n();
  const ls = lifestyle || {};
  const tiles = React.useMemo(() => offeredSleepGroups(stayTiers).map((g) => ({ ...g, Icon: SLEEP_ICONS[g.key] })), [stayTiers]);
  const group = sleepGroupOf(stay);
  const tile = tiles.find((g) => g.key === group) || null;
  const kinds = tile ? optionsFor(tile) : [];
  const preset = matchProfile(ls);

  return (
    <>
      {tiles.length > 1 && (
        <section className="stp-sec">
          <Head id="stp-sleep">{t('studio.sleep')}</Head>
          <RadioGroup labelledBy="stp-sleep" className="stp-tiles">
            {tiles.map((g) => (
              <Tile key={g.key} radio on={group === g.key} Icon={g.Icon} label={t(g.labelKey)}
                onClick={() => { if (!g.offered.includes(stay)) onStay(tierForGroup(g, stay)); }} />
            ))}
          </RadioGroup>
          {kinds.length > 1 && (
            <Track
              label={t(tile.askKey)}
              value={stay === 'hotel' ? 'hotel3' : stay}
              onChange={onStay}
              options={kinds.map((o) => ({ value: o.tier, label: t(o.labelKey) }))}
            />
          )}
        </section>
      )}

      <section className="stp-sec">
        <Head id="stp-eat">{t('studio.eat')}</Head>
        <RadioGroup labelledBy="stp-eat" className="stp-tiles">
          {Object.keys(PROFILES).map((name) => (
            <Tile key={name} radio on={preset === name} Icon={PROFILE_ICONS[name]} label={t(PROFILE_LABEL_KEYS[name] || name)}
              onClick={() => onLifestyle({ ...PROFILES[name] })} />
          ))}
        </RadioGroup>
      </section>

      <LifestyleCounts lifestyle={ls} onLifestyle={onLifestyle} />
    </>
  );
}

/** The seven counts behind a preset, closed until asked for. Account's Eten
 *  en tempo draws the same fold on the live settings (auth/account/choices). */
export function LifestyleCounts({ lifestyle, onLifestyle }) {
  const { t } = useI18n();
  const ls = lifestyle || {};
  const cadence = ls.cadence || 'week';
  const [tuned, setTuned] = React.useState(false);
  const setCount = (key, v) => onLifestyle({ ...ls, [key]: v });
  const maxFor = (key) => PERIOD_FIELDS.find((f) => f.key === key).max[cadence];
  return (
    <section className="stp-sec">
      <Pressable className="stp-fold" aria-expanded={tuned} aria-controls="stp-tune" onClick={() => setTuned(!tuned)}>
        <HouseIcon.tune size={20} className="stp-fold-ic" />
        <span className="stp-fold-word">{t('lifestyle.fineTune')}</span>
        <HouseIcon.next size={18} className="stp-fold-chev" />
      </Pressable>
      {tuned && (
        <div className="stp-tune" id="stp-tune">
          <Track
            label={t('studio.cadence')}
            small
            value={cadence}
            onChange={(c) => onLifestyle(toCadence(ls, c))}
            options={[{ value: 'week', label: t('lifestyle.perWeek') }, { value: 'day', label: t('lifestyle.perDay') }]}
          />
          <Count label={t('lifestyle.dinnersOut')} value={ls.dinners_per_week ?? 0} max={maxFor('dinners_per_week')} onChange={(v) => setCount('dinners_per_week', v)} />
          <Count label={t('lifestyle.casualMeals')} value={ls.lunches_per_week ?? 0} max={maxFor('lunches_per_week')} onChange={(v) => setCount('lunches_per_week', v)} />
          <Count label={t('lifestyle.fastFood')} value={ls.fastfood_per_week ?? 0} max={maxFor('fastfood_per_week')} onChange={(v) => setCount('fastfood_per_week', v)} />
          <Count label={t('lifestyle.cookAtHome')} value={ls.self_catered_days_per_week ?? 0} max={maxFor('self_catered_days_per_week')} onChange={(v) => setCount('self_catered_days_per_week', v)} />
          <Count label={t('lifestyle.drinksAtBars')} value={ls.drinks_per_week ?? 0} max={maxFor('drinks_per_week')} onChange={(v) => setCount('drinks_per_week', v)} />
          {/* Always a day count, whatever the cadence: nobody plans coffee by the week. */}
          <Count label={t('lifestyle.coffeesPerDay')} value={ls.coffees_per_day ?? 0} max={COFFEE_MAX} onChange={(v) => setCount('coffees_per_day', v)} />
          <Count label={t('lifestyle.clubNights')} value={ls.club_nights_per_week ?? 0} max={maxFor('club_nights_per_week')} onChange={(v) => setCount('club_nights_per_week', v)} />
        </div>
      )}
    </section>
  );
}

// One count with the shared Stepper (two 44 px buttons, T401). A count can be
// fractional right after a week to day switch (0.4 dinners a day); a step
// lands on the next whole number in that direction.
export function Count({ label, value, min = 0, max, onChange }) {
  const { t } = useI18n();
  const step = (next) => onChange(next > value ? Math.min(max, Math.floor(value) + 1) : Math.max(min, Math.ceil(value) - 1));
  return (
    <div className="stp-count">
      <span className="stp-count-label">{label}</span>
      <CountStepper value={value} min={min} max={max} onChange={step} ariaLabel={label}
        decLabel={t('lifestyle.decrease', { label })} incLabel={t('lifestyle.increase', { label })} />
    </div>
  );
}

const PART_KEYS = [
  ['bed', 'studio.partBed'],
  ['food', 'studio.partFood'],
  ['souvenirs', 'price.item.souvenirs'],
  ['margin', 'price.item.margin'],
];

/**
 * A day's parts as rows that add up to its figure (styleDayParts): Bed and
 * Eten always, Souvenirs and Marge only above 0, each in whole euros with
 * the rounding rest in the largest part (fitWhole), so the rows sum to the
 * figure exactly. [{ key, labelKey, eur }]; [] with no parts.
 */
// eslint-disable-next-line react-refresh/only-export-components -- shared with the wizard's result
export function dayPartRows(parts) {
  if (!parts) return [];
  const rows = PART_KEYS.filter(([k]) => k === 'bed' || k === 'food' || parts[k] > 0);
  const whole = fitWhole(rows.map(([k]) => parts[k]), parts.total);
  return rows.map(([key, labelKey], i) => ({ key, labelKey, eur: whole[i] }));
}

/**
 * The draft's day figure, pinned under every screen (decision-b.md
 * section 2, note 64): a person's day, large, then its parts as a quiet
 * line of figures that add up to it (fitWhole: the rounding rest sits in
 * the largest part). No split bar (note 64). Souvenirs and Marge show only
 * when set. The figure rolls to a new value once when a tap moves it; with
 * no figure it says Not yet, never a guess.
 *
 *   <DayFigure draft={draft} destinations={dests} />
 */
// K1 round 4, lane G: `dayEur`, when given, is the figure to print: a trip
// made from a group prints its own place and month (groupPricer tripDayEur),
// the same as the group's page, not the catalogue's middle place.
export function DayFigure({ draft, destinations, compact = false, dayEur = null }) {
  const { t } = useI18n();
  const fixed = Number.isFinite(dayEur) ? dayEur : null;
  const key = JSON.stringify([draft.who, draft.stay, draft.lifestyle, draft.extras]);
  const staysVersion = useStaysVersion();
  const parts = React.useMemo(() => (fixed == null ? styleDayParts(draft, destinations) : null), [key, destinations, fixed, staysVersion]); // eslint-disable-line react-hooks/exhaustive-deps -- key stands for the priced parts, staysVersion for the beds
  const total = fixed ?? parts?.total ?? null;
  const shown = useRoll(total);
  const rows = dayPartRows(parts);
  const ghost = total != null ? formatMoney(total, { precision: 'whole' }) : '';
  return (
    <div className={`stp-fig${compact ? ' is-compact' : ''}`}>
      <p className="stp-fig-top">
        {total != null ? (
          <span className="stp-fig-num">
            <span className="stp-fig-ghost" aria-hidden="true">{ghost}</span>
            <span className="stp-fig-val" aria-hidden="true">{formatMoney(shown, { precision: 'whole' })}</span>
            <span className="sr-only">{ghost}</span>
          </span>
        ) : (
          <NotYet className="stp-fig-none" />
        )}
        <span className="stp-fig-unit">{t('studio.perDayPerson')}</span>
      </p>
      {/* From 1024 px the card beside the questions carries the figure, so
          this head names the parts instead (comp v8 desktop). */}
      {!compact && rows.length > 0 && (
        <p className="stp-parts-head" aria-hidden="true">
          <span>{t('studio.parts')}</span>
          <span>{t('studio.perDayPerson')}</span>
        </p>
      )}
      {!compact && rows.length > 0 && (
        <ul className="stp-parts" aria-label={t('studio.parts')}>
          {rows.map(({ key, labelKey, eur }) => (
            <li key={key} className={`stp-part is-${key}`}>
              <span className="stp-part-word">{t(labelKey)}</span>
              <span className="stp-part-num">{formatMoney(eur, { precision: 'whole' })}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A figure that rolls from where it was to its new value, once; the new
 *  value at once under reduced motion. */
// eslint-disable-next-line react-refresh/only-export-components -- shared by the cards' figure
export function useRoll(value) {
  const [shown, setShown] = React.useState(value);
  const from = React.useRef(value);
  React.useEffect(() => {
    if (value == null) { setShown(value); from.current = value; return undefined; }
    const start = from.current;
    from.current = value;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (start == null || reduce || start === value) { setShown(value); return undefined; }
    let raf = 0;
    const t0 = performance.now();
    const ms = 320;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      setShown(start + (value - start) * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown ?? value;
}

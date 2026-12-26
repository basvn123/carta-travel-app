import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { clay } from '../../../components/ui/clay.js';
import { useI18n } from '../../../i18n/index.jsx';
import { notYet } from '../../../components/NotYet.jsx';
import { formatMoney } from '../../../lib/money.js';
import { isOn } from '../../../lib/flags.js';
import { partsAfter } from '../../../lib/partyParts.js';
import { rule } from '../../../lib/price/config.js';
import { BUFFER_STEPS, SOUVENIR_MAX, SOUVENIR_STEPS, normalizeExtras } from '../../../lib/price/extras.js';
import { offeredSleepGroups, optionsFor, sleepGroupOf, tierForGroup } from '../../../lib/sleepGroups.js';
import {
  AROUND, AVOID, LIKES, MORNINGS, PACE, PRIORITIES, QUIET, SHAPES, SIZES, TRADEOFF_DEFAULTS, WHO_KINDS, draftFromTemplate,
} from '../../../lib/travelStyles.js';
import { TRAVEL_MODES } from '../../../lib/travelWay.js';
import { COFFEE_MAX, PERIOD_FIELDS, PROFILES, PROFILE_LABEL_KEYS, matchProfile, toCadence } from '../spendBits.jsx';
import { optLabel } from '../styleBits.jsx';
import { HOSTEL_TIERS, togglePick, toggleWay } from '../studioSteps.js';
import { withExplore, withParty, withPriority } from './sheetDraft.js';
import { ClayTiles, ManyPicks, RadioRows, Radios, Sec, StepRow, SwitchRow, Track } from './sheetKit.jsx';
import { Ico, Skyline } from './SheetIcons.jsx';
import { EAT_ORDER, bedWord, eatClayOf, faceOf, whoClay } from './styleWords.jsx';

/*
 * The style sheet's five tabs (K1, final round): every answer of the Style
 * Studio in the comp's dress. Each takes the draft and `set(key, next)`;
 * key 'priced' reprices the app at the tap, the others are the style's own.
 */

const LIMITS = rule('party.limits');
const whole = (n) => formatMoney(n, { precision: 'whole' });

/** 1. Wie: the name, who comes, how many. */
export function WhoTab({ draft, set, name, onName, namePlaceholder, nameRef }) {
  const { t } = useI18n();
  const id = useId();
  const face = faceOf(draft);
  const { kids, babies } = draft.who;
  // E2 (G-8): the draft counts teens inside the adults, the rows show them apart (partsAfter adds them back).
  const withTeens = isOn('E2');
  const teens = withTeens ? draft.who.teens || 0 : 0;
  const adults = draft.who.adults - teens;
  const room = Math.max(0, LIMITS.max_seats - draft.who.adults - kids - babies);
  const put = (patch) => set('priced', withParty(draft, patch));
  const pick = (k) => {
    if (k === face) return;
    const w = draftFromTemplate(k).who;
    put({ adults: w.adults, kids: w.kids, babies: w.babies, teens: 0 });
  };
  const grown = (key, n) => {
    const p = partsAfter({ adults, teens, children: kids, babies }, key, n, withTeens);
    put({ adults: p.adults, teens: p.teens });
  };
  return (
    <>
      <Sec full title={t('studio.nameShort')} id={`${id}-n`}>
        <label className="xs2-field">
          <input ref={nameRef} type="text" maxLength={40} autoComplete="off" enterKeyHint="done" aria-labelledby={`${id}-n`}
            value={name} placeholder={namePlaceholder} onChange={(e) => onName(e.target.value)} />
          <Ico k="edit" size={20} w={2.1} />
        </label>
      </Sec>
      <Sec full title={t('studio.whoHead')} id={`${id}-w`}>
        <Radios labelledBy={`${id}-w`} className="xs2-who">
          {WHO_KINDS.map((k) => (
            <Pressable key={k} role="radio" aria-checked={k === face} className={`xs-${k}`} haptic="tick" onClick={() => pick(k)}>
              <img src={whoClay(k)} alt="" draggable="false" />
              <span>{t(`pf.who.${k}`)}</span>
            </Pressable>
          ))}
        </Radios>
      </Sec>
      <Sec full title={t('studio.howMany')}>
        <StepRow icon="people" label={t('plan.adults')} note={withTeens ? t('plan.adultsOverSub') : null} value={adults} min={1} max={adults + room} onChange={(n) => grown('adults', n)} />
        {withTeens && <StepRow icon="people" label={t('party.teens')} note={t('party.teensSub')} value={teens} max={teens + room} onChange={(n) => grown('teens', n)} />}
        <StepRow icon="kid" label={t('plan.children')} value={kids} max={kids + room} onChange={(n) => put({ kids: n })} />
        <StepRow icon="heart" label={t('plan.babies')} value={babies} max={Math.min(LIMITS.max_babies, babies + room)} onChange={(n) => put({ babies: n })} />
      </Sec>
    </>
  );
}

const COUNTS = [
  ['dinners_per_week', 'cloche'], ['lunches_per_week', 'bowl'], ['fastfood_per_week', 'fries'], ['self_catered_days_per_week', 'pot'],
  ['drinks_per_week', 'beer'], ['coffees_per_day', 'cup'], ['club_nights_per_week', 'note'],
];
const NOTE_KEY = { self_catered_days_per_week: 'price.perDay', club_nights_per_week: 'xst.evening' };
const BED_PICTURE = { hostel: 'bunk', home: 'house', hotel: 'hotel' };

/** 2. Slapen en eten. `prices` (a place on top): { bed(tier), eat(name), each(key) }. */
export function StayTab({ draft, set, stayTiers, prices }) {
  const { t } = useI18n();
  const id = useId();
  const [tuned, setTuned] = useState(false);
  const ls = draft.lifestyle;
  const own = ls.cadence === 'day' ? 'day' : 'week';
  // Counted by the week or by the day is how the counts are read, so turning
  // it moves no price. The style keeps the cadence it was made with.
  const [per, setPer] = useState(own);
  const seen = useMemo(() => toCadence(ls, per), [ls, per]);
  const groups = useMemo(() => offeredSleepGroups(stayTiers), [stayTiers]);
  const group = groups.find((g) => g.key === sleepGroupOf(draft.stay)) || null;
  const beds = group ? optionsFor(group) : [];
  const stay = draft.stay === 'hotel' ? 'hotel3' : draft.stay;
  const setStay = (tier) => set('priced', { ...draft, stay: tier });
  const pickGroup = (k) => {
    const g = groups.find((x) => x.key === k);
    let tier = tierForGroup(g, draft.stay);
    // On a place without a price for that bed, the first one it does price.
    if (prices && prices.bed(tier) == null) tier = g.offered.find((x) => prices.bed(x) != null) || tier;
    setStay(tier);
  };
  const bedNote = (tier) => {
    if (!prices) return null;
    const v = prices.bed(tier);
    return v == null ? notYet(t) : whole(v);
  };
  const setCount = (key, v) => set('priced', { ...draft, lifestyle: { ...ls, cadence: own, [key]: toCadence({ cadence: per, [key]: v }, own)[key] } });
  return (
    <>
      {groups.length > 0 && (
        <Sec title={t('studio.sleep')} id={`${id}-s`}>
          <ClayTiles labelledBy={`${id}-s`} value={group?.key} onPick={pickGroup}
            items={groups.map((g) => ({
              id: g.key, src: clay(BED_PICTURE[g.key]), label: t(g.labelKey),
              off: Boolean(prices) && g.key !== group?.key && g.offered.every((x) => prices.bed(x) == null),
            }))} />
          {beds.length > 1 && (
            <Track label={t(group.askKey)} value={stay} onChange={setStay}
              options={beds.map((o) => ({ value: o.tier, label: bedWord(t, o.tier), note: bedNote(o.tier), off: Boolean(prices) && prices.bed(o.tier) == null }))} />
          )}
        </Sec>
      )}
      <Sec title={t('xst.eat')} id={`${id}-e`}>
        <ClayTiles labelledBy={`${id}-e`} value={matchProfile(ls)} onPick={(k) => set('priced', { ...draft, lifestyle: { ...PROFILES[k] } })}
          items={EAT_ORDER.map((k) => {
            const v = prices ? prices.eat(k) : null;
            return { id: k, src: eatClayOf(k), label: t(PROFILE_LABEL_KEYS[k]), note: v == null ? null : whole(v) };
          })} />
        <Pressable className="xs2-own" aria-expanded={tuned} aria-controls={`${id}-tune`} haptic="tick" onClick={() => setTuned(!tuned)}>
          <Ico k="sliders" size={21} w={2.2} /><span>{t('xst.tune')}</span><Ico k="chev" size={18} w={2.8} />
        </Pressable>
        <div className={`xs2-fold${tuned ? ' is-open' : ''}`} id={`${id}-tune`} inert={tuned ? undefined : ''}>
          <div>
            <Track className="is-wk" label={t('studio.cadence')} value={per} onChange={setPer}
              options={[{ value: 'week', label: t('lifestyle.perWeek') }, { value: 'day', label: t('lifestyle.perDay') }]} />
            {COUNTS.map(([key, icon]) => {
              const each = prices?.each(key);
              const max = key === 'coffees_per_day' ? COFFEE_MAX : PERIOD_FIELDS.find((f) => f.key === key).max[per];
              return (
                <StepRow key={key} icon={icon} label={t(`xst.n.${key}`)} value={seen[key] ?? 0} max={max}
                  note={each > 0 ? t(NOTE_KEY[key] || 'xst.each', { price: whole(each) }) : null} onChange={(v) => setCount(key, v)} />
              );
            })}
          </div>
        </div>
      </Sec>
    </>
  );
}

/** 3. Onderweg: the ways there, the one Explore prices, getting around,
 *  what counts most and its three trade-offs. */
export function WayTab({ draft, set }) {
  const { t } = useI18n();
  const id = useId();
  const ways = draft.ways || [];
  const modes = TRAVEL_MODES.filter((m) => m !== 'any');
  const trade = draft.tradeoffs || TRADEOFF_DEFAULTS[draft.priority] || TRADEOFF_DEFAULTS.balance;
  const rows = ['early', 'stops', ...(HOSTEL_TIERS.includes(draft.stay) ? [] : ['hostel'])];
  return (
    <>
      <Sec title={t('studio.wayThere')} id={`${id}-w`}>
        <ClayTiles multi cols="is-four" labelledBy={`${id}-w`} value={ways} onPick={(m) => set('way', toggleWay(draft, m))}
          items={modes.map((m) => ({ id: m, src: clay(m), label: t(`way.${m}`) }))} />
        {ways.length > 1 && (
          <>
            <p className="xs2-sub" id={`${id}-m`}>{t('studio.wayShown')}</p>
            <Track labelledBy={`${id}-m`} value={draft.way} onChange={(m) => set('way', { ...draft, way: m })}
              options={modes.filter((m) => ways.includes(m)).map((m) => ({ value: m, label: t(`way.${m}`) }))} />
          </>
        )}
      </Sec>
      <Sec title={t('studio.aroundHead')} id={`${id}-a`}>
        <ClayTiles cols="is-two" labelledBy={`${id}-a`} value={draft.explore.around} onPick={(v) => set('explore', withExplore(draft, { around: v }))}
          items={AROUND.map((v) => ({ id: v, src: clay({ public: 'tram', taxi: 'taxi', car: 'key', mix: 'map' }[v]), label: optLabel(t, 'g:around', v) }))} />
      </Sec>
      <Sec title={t('studio.countsMost')} id={`${id}-p`}>
        <RadioRows labelledBy={`${id}-p`} value={draft.priority} onChange={(p) => set('priority', withPriority(draft, p))}
          options={PRIORITIES.map((p) => ({ value: p, label: optLabel(t, 'priority', p) }))} />
      </Sec>
      <Sec title={t('studio.saveHead')}>
        {rows.map((k) => (
          <SwitchRow key={k} on={Boolean(trade[k])} label={t(`studio.trade.${k}`)} onChange={(v) => set('priority', { ...draft, tradeoffs: { ...trade, [k]: v } })} />
        ))}
      </Sec>
    </>
  );
}

// The sign money is written with here, from the app's one formatter.
const sign = () => whole(0).replace(/[0-9\s.,]/g, '');

/** 4. Extra's: souvenirs a person a trip, and room for the unexpected. */
export function ExtrasTab({ draft, set }) {
  const { t } = useI18n();
  const id = useId();
  const ex = normalizeExtras(draft.extras);
  const own = !SOUVENIR_STEPS.includes(ex.souvenirs);
  const [typing, setTyping] = useState(own);
  const [text, setText] = useState(own ? String(ex.souvenirs) : '');
  const inputRef = useRef(null);
  const asked = useRef(false);
  useEffect(() => { if (typing && asked.current) inputRef.current?.focus({ preventScroll: true }); }, [typing]);
  const put = (patch) => set('priced', { ...draft, extras: normalizeExtras({ ...ex, ...patch }) });
  const type = (raw) => {
    const v = raw.replace(/[^0-9]/g, '').slice(0, 4);
    setText(v);
    put({ souvenirs: Math.min(SOUVENIR_MAX, Number(v) || 0) });
  };
  return (
    <>
      <div className="xs2-gift" aria-hidden="true"><img src={clay('gift')} alt="" draggable="false" /></div>
      <Sec title={t('studio.souvenirs')} aside={t('studio.perPersonTrip')} id={`${id}-s`}>
        <Radios labelledBy={`${id}-s`} className="xs2-chips">
          {SOUVENIR_STEPS.map((n) => (
            <Pressable key={n} role="radio" aria-checked={!typing && ex.souvenirs === n} haptic="tick" onClick={() => { setTyping(false); put({ souvenirs: n }); }}>
              {n ? whole(n) : t('studio.none')}
            </Pressable>
          ))}
          <Pressable role="radio" aria-checked={typing} haptic="tick" onClick={() => { asked.current = true; setText(ex.souvenirs ? String(ex.souvenirs) : ''); setTyping(true); }}>
            {t('studio.ownAmount')}
          </Pressable>
        </Radios>
        {typing && (
          <label className="xs2-field is-amount">
            <b aria-hidden="true">{sign()}</b>
            <input ref={inputRef} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={4}
              aria-label={t('studio.ownAmountLabel')} value={text} onChange={(e) => type(e.target.value)} />
          </label>
        )}
      </Sec>
      <Sec title={t('studio.buffer')} id={`${id}-b`}>
        <Track labelledBy={`${id}-b`} value={ex.buffer_pct} onChange={(n) => put({ buffer_pct: n })}
          options={BUFFER_STEPS.map((n) => ({ value: n, label: t('studio.pct', { n }) }))} />
      </Sec>
    </>
  );
}

const PACE_KEY = { slow: 'pf.o.slowPace', balanced: 'pf.o.balanced', packed: 'pf.o.packed' };

/** 5. Smaak: likes, the trip's shape, what to avoid, the kind of place, the days. */
export function TasteTab({ draft, set }) {
  const { t } = useI18n();
  const id = useId();
  const ex = draft.explore;
  const put = (patch) => set('explore', withExplore(draft, patch));
  const days = (patch) => set('days', { ...draft, days: { ...draft.days, ...patch } });
  return (
    <>
      <Sec full title={t('studio.likesHead')} aside={t('studio.maxN', { n: 3 })} id={`${id}-l`}>
        <ManyPicks labelledBy={`${id}-l`} max={3} picked={ex.likes} onToggle={(v) => put({ likes: togglePick(ex.likes, v, 3) })}
          options={LIKES.map((v) => ({ value: v, icon: v, label: t(`pf.like.${v}`) }))} />
      </Sec>
      <Sec title={t('studio.shapesHead')} id={`${id}-h`}>
        <ManyPicks labelledBy={`${id}-h`} picked={ex.shapes} onToggle={(v) => put({ shapes: togglePick(ex.shapes, v) })}
          options={SHAPES.map((v) => ({ value: v, label: optLabel(t, 'g:shape', v) }))} />
      </Sec>
      <Sec title={t('studio.avoidHead')} id={`${id}-a`}>
        <ManyPicks labelledBy={`${id}-a`} picked={ex.avoid} onToggle={(v) => put({ avoid: togglePick(ex.avoid, v) })}
          options={AVOID.map((v) => ({ value: v, icon: v, label: optLabel(t, 'g:avoid', v) }))} />
      </Sec>
      <Sec title={t('studio.placeSize')} id={`${id}-z`}>
        <Radios labelledBy={`${id}-z`} className="xs2-sizes">
          {SIZES.map((v) => (
            <Pressable key={v} role="radio" aria-checked={ex.size === v} haptic="tick" onClick={() => { if (ex.size !== v) put({ size: v }); }}>
              <Skyline k={v} /><span>{t(`taste.opt.${v}`)}</span>
            </Pressable>
          ))}
        </Radios>
      </Sec>
      <Sec title={t('studio.placeFeel')} id={`${id}-f`}>
        <Track labelledBy={`${id}-f`} value={ex.quiet} onChange={(v) => put({ quiet: v })}
          options={QUIET.map((v) => ({ value: v, label: v === 'mix' ? t('studio.feelMix') : t(`taste.opt.${v}`) }))} />
      </Sec>
      <Sec title={t('studio.mornings')} id={`${id}-m`}>
        <RadioRows labelledBy={`${id}-m`} value={draft.days.mornings} onChange={(v) => days({ mornings: v })}
          options={MORNINGS.map((v) => ({ value: v, label: optLabel(t, 'r:mornings', v) }))} />
      </Sec>
      <Sec title={t('studio.pace')} id={`${id}-t`}>
        <RadioRows labelledBy={`${id}-t`} value={draft.days.pace} onChange={(v) => days({ pace: v })}
          options={PACE.map((v) => ({ value: v, label: t(PACE_KEY[v]) }))} />
      </Sec>
    </>
  );
}

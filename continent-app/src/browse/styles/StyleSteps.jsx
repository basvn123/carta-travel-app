import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { PencilIcon } from '../../components/Icons.jsx';
import { PartyEditor } from '../../planner/PartyEditor.jsx';
import { isOn } from '../../lib/flags.js';
import { formatMoney } from '../../lib/money.js';
import { BUFFER_STEPS, SOUVENIR_MAX, SOUVENIR_STEPS, normalizeExtras } from '../../lib/price/extras.js';
import {
  AROUND, AVOID, LIKES, MORNINGS, PACE, PRIORITIES, QUIET, SHAPES, SIZES, TRADEOFF_DEFAULTS, WHO_KINDS,
} from '../../lib/travelStyles.js';
import { TRAVEL_MODES } from '../../lib/travelWay.js';
import { styleDayParts } from '../../lib/price/styleDay.js';
import { useStaysVersion } from '../../lib/staysData.js';
import NotYet from '../../components/NotYet.jsx';
import { optLabel, styleName } from './styleBits.jsx';
import { StaySpendFields, dayPartRows } from './StaySpendFields.jsx';
import { ExtrasArt, StyleCover } from './StyleCover.jsx';
import { styleMeta, useCountUp } from './StyleCards.jsx';
import { Chip, Head, RadioGroup, Tile, Track } from './studioKit.jsx';
import { HOSTEL_TIERS, togglePick, toggleWay } from './studioSteps.js';

/*
 * The five screens of the travel style wizard (K1 round 4, decision-b.md
 * section 2, comp v8): Wie, Slapen en eten, Onderweg, Extra's, Smaak. The
 * ten steps of G12 live on as sections, nothing removed. Each takes the
 * draft and a `set(step, nextDraft)` that also marks that step answered,
 * so a template picked later on Wie never overwrites it.
 */

const WHO_ICONS = {
  solo: HouseIcon.whoSolo, couple: HouseIcon.whoCouple, friends: HouseIcon.whoFriends,
  family: HouseIcon.whoFamily, group: HouseIcon.whoGroup,
};
const WAY_ICONS = { plane: HouseIcon.flight, train: HouseIcon.train, bus: HouseIcon.bus, car: HouseIcon.car };
const AROUND_ICONS = { public: HouseIcon.aroundTransit, taxi: HouseIcon.aroundTaxi, car: HouseIcon.aroundRent, mix: HouseIcon.aroundAny };
const PRIORITY_ICONS = { price: HouseIcon.prioPrice, balance: HouseIcon.prioBalance, comfort: HouseIcon.prioComfort };
/** The kinds of company that count heads beyond a fixed one or two. */
const COUNTED = ['friends', 'family', 'group'];

/** The screen's heading: it takes focus when the screen arrives, so a
 *  screen reader hears where it is and Tab starts from it. Hidden on the
 *  screens whose waymark already names them. */
export function ScreenTitle({ children, focus, shown = false }) {
  const ref = React.useRef(null);
  // A frame later, so the page's focus trap (which focuses its first
  // control on open) has run first and the screen wins.
  React.useEffect(() => {
    if (!focus) return undefined;
    const id = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [focus]);
  return <h2 ref={ref} className={shown ? 'stp-title' : 'sr-only'} tabIndex={-1}>{children}</h2>;
}

/** 1. Wie: the name, who goes, and how many. A group's style (mode
 *  'group') has the head count from the group, locked. */
export function WhoScreen({ draft, set, onWho, autoName, group = false }) {
  const { t } = useI18n();
  const nameRef = React.useRef(null);
  // The name takes focus on a desktop only: on a phone the keyboard would
  // cover the answers under it.
  React.useEffect(() => {
    if (autoName && window.matchMedia?.('(min-width: 769px) and (pointer: fine)').matches) nameRef.current?.focus();
  }, [autoName]);
  const kind = draft.who.kind;
  return (
    <>
      <section className="stp-sec">
        <label className="stp-name-label" htmlFor="stp-name">{t('studio.nameShort')}</label>
        <span className="stp-name-field">
          <input
            ref={nameRef}
            id="stp-name"
            className="stp-name"
            value={draft.name || ''}
            placeholder={t(`styles.t.${kind}`)}
            maxLength={40}
            autoComplete="off"
            onChange={(e) => set('name', { ...draft, name: e.target.value })}
          />
          <PencilIcon size={20} className="stp-name-ic" />
        </span>
      </section>
      {group ? (
        <section className="stp-sec">
          <Head id="stp-who">{t('studio.groupWho')}</Head>
          <p className="stp-locked">
            <HouseIcon.people size={20} />
            {t('studio.groupCount', { n: draft.who.adults + draft.who.kids + draft.who.babies })}
          </p>
        </section>
      ) : (
        <>
          <section className="stp-sec">
            <Head id="stp-who">{t('studio.whoHead')}</Head>
            <RadioGroup labelledBy="stp-who" className="stp-tiles is-who">
              {WHO_KINDS.map((k) => (
                <Tile key={k} radio on={k === kind} Icon={WHO_ICONS[k]} label={t(`pf.who.${k}`)}
                  onClick={() => { if (k !== kind) onWho(k); }} />
              ))}
            </RadioGroup>
          </section>
          {COUNTED.includes(kind) && (
            <section className="stp-sec">
              <Head id="stp-many">{t('studio.howMany')}</Head>
              <div className="stp-party">
                <PartyEditor
                  compact
                  withTeens={isOn('E2')}
                  value={{ adults: draft.who.adults, teens: draft.who.teens || 0, children: draft.who.kids, babies: draft.who.babies }}
                  onChange={(v) => set('name', { ...draft, who: { ...draft.who, adults: v.adults, kids: v.children, babies: v.babies, ...(v.teens ? { teens: v.teens } : { teens: undefined }) } })}
                />
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}

/** 2. Slapen en eten. */
export function StayScreen({ draft, set, stayTiers }) {
  return (
    <StaySpendFields
      stay={draft.stay}
      lifestyle={draft.lifestyle}
      stayTiers={stayTiers}
      onStay={(tier) => set('spend', { ...draft, stay: tier })}
      onLifestyle={(ls) => set('spend', { ...draft, lifestyle: ls })}
    />
  );
}

/** 3. Onderweg: the ways there (several; the first is the one Explore
 *  prices), getting around, what counts most and the three trade-offs it
 *  sets, each flippable. */
export function WayScreen({ draft, set }) {
  const { t } = useI18n();
  const ways = draft.ways || [];
  const modes = TRAVEL_MODES.filter((m) => m !== 'any');
  const trade = draft.tradeoffs || TRADEOFF_DEFAULTS[draft.priority] || TRADEOFF_DEFAULTS.balance;
  const rows = ['early', 'stops', ...(HOSTEL_TIERS.includes(draft.stay) ? [] : ['hostel'])];
  return (
    <>
      <section className="stp-sec">
        <Head id="stp-there">{t('studio.wayThere')}</Head>
        <div className="stp-tiles is-four" role="group" aria-labelledby="stp-there">
          {modes.map((m) => (
            <Tile key={m} on={ways.includes(m)} Icon={WAY_ICONS[m]} label={t(`way.${m}`)}
              onClick={() => set('way', toggleWay(draft, m))} />
          ))}
        </div>
        {/* One control, only when there is a choice to make: which of the
            ways picked Explore prices with. */}
        {ways.length > 1 && (
          <div className="stp-pair">
            <span className="stp-pair-word" id="stp-shown">{t('studio.wayShown')}</span>
            <Track labelledBy="stp-shown" value={draft.way} onChange={(m) => set('way', { ...draft, way: m })}
              options={ways.map((m) => ({ value: m, label: t(`way.${m}`) }))} />
          </div>
        )}
      </section>

      <section className="stp-sec">
        <Head id="stp-around">{t('studio.aroundHead')}</Head>
        <RadioGroup labelledBy="stp-around" className="stp-tiles is-two">
          {AROUND.map((v) => (
            <Tile key={v} row radio on={draft.explore.around === v} Icon={AROUND_ICONS[v]} label={optLabel(t, 'g:around', v)}
              onClick={() => set('around', { ...draft, explore: { ...draft.explore, around: v } })} />
          ))}
        </RadioGroup>
      </section>

      <section className="stp-sec">
        <Head id="stp-prio">{t('studio.countsMost')}</Head>
        <RadioGroup labelledBy="stp-prio" className="stp-rows">
          {PRIORITIES.map((p) => {
            const on = draft.priority === p;
            return (
              <Tile key={p} row radio on={on} Icon={PRIORITY_ICONS[p]} label={optLabel(t, 'priority', p)}
                onClick={() => { if (!on) set('priority', { ...draft, priority: p, tradeoffs: { ...TRADEOFF_DEFAULTS[p] } }); }} />
            );
          })}
        </RadioGroup>
      </section>

      <section className="stp-sec">
        <Head id="stp-save">{t('studio.saveHead')}</Head>
        <div className="stp-lines">
          {rows.map((k) => (
            <div key={k} className="stp-pair is-line">
              <span className="stp-pair-word" id={`stp-trade-${k}`}>{t(`studio.trade.${k}`)}</span>
              <Track labelledBy={`stp-trade-${k}`} small value={trade[k] ? 'yes' : 'no'}
                onChange={(v) => set('priority', { ...draft, tradeoffs: { ...trade, [k]: v === 'yes' } })}
                options={[{ value: 'yes', label: t('studio.yes') }, { value: 'no', label: t('studio.no') }]} />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/** 4. Extra's: souvenirs a person a trip and the room for the unexpected,
 *  both the traveller's own figures (decision-b.md section 3). */
export function ExtrasScreen({ draft, set }) {
  const { t } = useI18n();
  const ex = normalizeExtras(draft.extras);
  const own = !SOUVENIR_STEPS.includes(ex.souvenirs);
  const [typing, setTyping] = React.useState(own);
  const [text, setText] = React.useState(own ? String(ex.souvenirs) : '');
  const inputRef = React.useRef(null);
  React.useEffect(() => { if (typing) inputRef.current?.focus(); }, [typing]);
  const put = (patch) => set('extras', { ...draft, extras: normalizeExtras({ ...ex, ...patch }) });
  const money = (n) => formatMoney(n, { precision: 'whole' });
  return (
    <>
      <div className="stp-art"><ExtrasArt /></div>
      <section className="stp-sec">
        <Head id="stp-souv" aside={t('studio.perPersonTrip')}>{t('studio.souvenirs')}</Head>
        <RadioGroup labelledBy="stp-souv" className="stp-chips">
          {SOUVENIR_STEPS.map((n) => (
            <Chip key={n} radio on={!typing && ex.souvenirs === n} label={n === 0 ? t('studio.none') : money(n)}
              onClick={() => { setTyping(false); put({ souvenirs: n }); }} />
          ))}
          <Chip radio on={typing} Icon={PencilIcon}
            label={typing && ex.souvenirs > 0 ? money(ex.souvenirs) : t('studio.ownAmount')}
            onClick={() => setTyping(true)} />
        </RadioGroup>
        {typing && (
          <label className="stp-amount">
            <span className="stp-amount-word">{t('studio.ownAmountLabel')}</span>
            <input
              ref={inputRef}
              id="stp-amount"
              className="stp-amount-input"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              maxLength={4}
              value={text}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                setText(v);
                put({ souvenirs: Math.min(SOUVENIR_MAX, Number(v) || 0) });
              }}
            />
          </label>
        )}
      </section>
      <section className="stp-sec">
        <Head id="stp-buffer" why={t('studio.why.extras')}>{t('studio.buffer')}</Head>
        <RadioGroup labelledBy="stp-buffer" className="stp-chips is-even">
          {BUFFER_STEPS.map((n) => (
            <Chip key={n} radio on={ex.buffer_pct === n} label={t('studio.pct', { n })}
              onClick={() => put({ buffer_pct: n })} />
          ))}
        </RadioGroup>
      </section>
    </>
  );
}

/** A group of pills: several (toggles, with an optional cap) or one. */
function Pills({ id, values, picked, onPick, labelOf, multi = false, max = Infinity }) {
  const set = new Set(multi ? picked : picked ? [picked] : []);
  const full = multi && set.size >= max;
  const chips = values.map((v) => (
    <Chip key={v} radio={!multi} on={set.has(v)} label={labelOf(v)} disabled={full && !set.has(v)}
      onClick={() => onPick(multi ? togglePick(picked, v, max) : v)} />
  ));
  return multi
    ? <div className="stp-chips" role="group" aria-labelledby={id}>{chips}</div>
    : <RadioGroup labelledBy={id} className="stp-chips">{chips}</RadioGroup>;
}

/** 5. Jouw smaak: shapes, likes (max 3), avoid, the kind of place and the
 *  days, on one page. It moves no price, so it says none. */
export function TasteScreen({ draft, set }) {
  const { t } = useI18n();
  const ex = draft.explore;
  const setEx = (step, patch) => set(step, { ...draft, explore: { ...ex, ...patch } });
  const setDays = (patch) => set('days', { ...draft, days: { ...draft.days, ...patch } });
  const feel = (v) => (v === 'mix' ? t('studio.feelMix') : t(`taste.opt.${v}`));
  return (
    <>
      <section className="stp-sec">
        <Head id="stp-shapes" why={t('studio.why.shapes')}>{t('studio.shapesHead')}</Head>
        <Pills id="stp-shapes" multi values={SHAPES} picked={ex.shapes}
          labelOf={(v) => optLabel(t, 'g:shape', v)} onPick={(v) => setEx('shapes', { shapes: v })} />
      </section>
      <section className="stp-sec">
        <Head id="stp-likes" why={t('studio.why.likes')} aside={t('studio.maxN', { n: 3 })}>{t('studio.likesHead')}</Head>
        <p className="sr-only" aria-live="polite">{t('studio.picked', { n: ex.likes.length, max: 3 })}</p>
        <Pills id="stp-likes" multi max={3} values={LIKES} picked={ex.likes}
          labelOf={(v) => t(`pf.like.${v}`)} onPick={(v) => setEx('likes', { likes: v })} />
      </section>
      <section className="stp-sec">
        <Head id="stp-avoid" why={t('studio.why.avoid')}>{t('studio.avoidHead')}</Head>
        <Pills id="stp-avoid" multi values={AVOID} picked={ex.avoid}
          labelOf={(v) => optLabel(t, 'g:avoid', v)} onPick={(v) => setEx('avoid', { avoid: v })} />
      </section>
      <section className="stp-sec">
        <Head id="stp-place" why={t('studio.why.place')}>{t('studio.placeHead')}</Head>
        <p className="stp-sub" id="stp-size">{t('studio.placeSize')}</p>
        <Pills id="stp-size" values={SIZES} picked={ex.size}
          labelOf={(v) => t(`taste.opt.${v}`)} onPick={(v) => setEx('place', { size: v })} />
        <p className="stp-sub" id="stp-feel">{t('studio.placeFeel')}</p>
        {/* K1 round 4 (note 64): a middle on a two-ended question. */}
        <Track labelledBy="stp-feel" value={ex.quiet} onChange={(v) => setEx('place', { quiet: v })}
          options={QUIET.map((v) => ({ value: v, label: feel(v) }))} />
      </section>
      <section className="stp-sec">
        <Head id="stp-days" why={t('studio.why.days')}>{t('studio.daysHead')}</Head>
        <p className="stp-sub" id="stp-mornings">{t('studio.mornings')}</p>
        <Pills id="stp-mornings" values={MORNINGS} picked={draft.days.mornings}
          labelOf={(v) => optLabel(t, 'r:mornings', v)} onPick={(v) => setDays({ mornings: v })} />
        <p className="stp-sub" id="stp-pace">{t('studio.pace')}</p>
        <Track labelledBy="stp-pace" value={draft.days.pace} onChange={(v) => setDays({ pace: v })}
          options={PACE.map((v) => ({ value: v, label: optLabel(t, 'r:pace', v) }))} />
      </section>
    </>
  );
}

/** The Smaak screen's top: the big title with Overslaan beside it. */
export function TasteTop({ focus, onSkip }) {
  const { t } = useI18n();
  return (
    <div className="stp-taste-top">
      <ScreenTitle focus={focus} shown>{t('studio.tasteTitle')}</ScreenTitle>
      {onSkip && <Pressable className="stp-skip" onClick={onSkip}>{t('studio.skip')}</Pressable>}
    </div>
  );
}

const PART_ICONS = { bed: HouseIcon.bed, food: HouseIcon.food, souvenirs: HouseIcon.souvenirs, margin: HouseIcon.margin };

/**
 * After Smaak: the style as it will be (comp v9 E, owner note 66). Choosing
 * came first, so the day figure arrives here, once: the cover with the
 * name, the figure big with "per dag, per persoon", the four part tiles
 * (Souvenirs and Marge only above 0; they add up to the figure exactly)
 * and the facts. The figure counts up once on arrival; under reduced
 * motion it stands at its end value.
 */
export function ResultScreen({ draft, destinations, focus }) {
  const { t } = useI18n();
  const key = JSON.stringify([draft.who, draft.stay, draft.lifestyle, draft.extras]);
  const staysVersion = useStaysVersion();
  const parts = React.useMemo(() => styleDayParts(draft, destinations), [key, destinations, staysVersion]); // eslint-disable-line react-hooks/exhaustive-deps -- key stands for the priced parts, staysVersion for the beds
  const total = parts?.total ?? null;
  const shown = useCountUp(total, true);
  const rows = dayPartRows(parts);
  const money = (n) => formatMoney(n, { precision: 'whole' });
  return (
    <div className="stp-result">
      <ScreenTitle focus={focus}>{styleName(t, draft)}</ScreenTitle>
      <div className="stp-result-card">
        <div className="stp-result-art">
          <StyleCover style={draft} tone={draft.tone} />
          <span className="stp-result-name" aria-hidden="true">{styleName(t, draft)}</span>
        </div>
        <div className="stp-result-body">
          <p className="stp-result-fig">
            {total != null ? (
              <span className="stp-result-num">
                <span className="stp-card-ghost" aria-hidden="true">{money(total)}</span>
                <span className="stp-card-val" aria-hidden="true">{money(shown ?? total)}</span>
                <span className="sr-only">{money(total)}</span>
              </span>
            ) : <NotYet className="stp-fig-none" />}
            <span className="stp-result-unit">{t('studio.perDayPerson')}</span>
          </p>
          {rows.length > 0 && (
            <ul className="stp-tiles-parts" aria-label={t('studio.parts')}>
              {rows.map(({ key: k, labelKey, eur }) => {
                const Icon = PART_ICONS[k];
                return (
                  <li key={k} className="stp-ptile">
                    <span className="stp-ptile-top"><Icon size={16} /><b>{money(eur)}</b></span>
                    <span className="stp-ptile-word">{t(labelKey)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="stp-card-facts is-result">
            {styleMeta(t, draft).map(({ key: k, Icon, text }) => (
              <span key={k} className="stp-card-fact"><Icon size={18} />{text}</span>
            ))}
          </p>
        </div>
      </div>
    </div>
  );
}

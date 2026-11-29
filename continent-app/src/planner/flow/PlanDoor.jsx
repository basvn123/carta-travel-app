import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { Button, Chip, Field, Segmented, Switch } from '../../components/ui/index.js';
import {
  ArrowRightIcon, FriendsIcon, HeartIcon, SuitcaseIcon, MapPinIcon, PiggyIcon, RouteIcon, SearchIcon, TicketIcon,
} from '../../components/Icons.jsx';
import { partyText } from '../../lib/party.js';
import { styleName } from '../../browse/styles/styleBits.jsx';

/** The greeting by the device's hour: before 12, before 18, else evening. */
function greetKey(hour = new Date().getHours()) {
  if (hour < 12) return 'pf.home.greet.morning';
  if (hour < 18) return 'pf.home.greet.afternoon';
  return 'pf.home.greet.evening';
}

/**
 * The question with the terracotta stroke painted under its last word (the
 * page's one hand-made element, decision 0019). Split on the last space, so
 * it works in every language; a one-word question takes the stroke whole.
 */
function Question({ text }) {
  const cut = text.lastIndexOf(' ');
  const head = cut > 0 ? text.slice(0, cut + 1) : '';
  const last = cut > 0 ? text.slice(cut + 1) : text;
  return (
    <h2 className="pf-door-q" id="pf-door-h">
      {head}
      <span className="pf-door-stroke">
        {last}
        <svg viewBox="0 0 120 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M3 10 C 30 4, 70 3, 117 8" />
        </svg>
      </span>
    </h2>
  );
}

/**
 * The door on Plan home (G12 plan rethink lane L5, decision §3.1; K1 step D
 * gave it the comp's look): a greeting, the question big with its stroke,
 * one lifted field with Surprise me (or Show trips with text) inside it,
 * then one row of quick picks: a place, a budget, something booked, and the
 * context picks only when something stands behind them. Then what Viantra
 * knows from the style. No chat, no replies.
 *
 *   onStart({ text, seed, tell })  a new trip; `seed` a PlanSeed (the budget
 *                                  chip pins its amount), `tell` opens Tell
 *                                  (a typed line, or the booked chip's upload)
 *   kept                           kept trips (hearts on found trips)
 *   onOpenKept()                   My trips on them
 *   past                           the latest past trip ({ name, nights }) or null
 *   group                          G12: the most recently active Vrienden group
 *                                  with a place or dates in play ({ title,
 *                                  onPlan, onAll }), or null; onAll only when
 *                                  there are more groups
 *   after                          a node drawn under the knows line (Plan
 *                                  home's "Cheaper since you kept it")
 */
export function PlanDoor({ onStart, kept = [], onOpenKept = null, past = null, group = null, after = null }) {
  const { t } = useI18n();
  const app = useSettings();
  const ts = app?.travelStyles || null;
  const [text, setText] = useState('');
  const [hint, setHint] = useState('');
  const [budget, setBudget] = useState(null); // null | { eur, per, cap }
  const fieldRef = useRef(null);
  const line = text.trim();
  const st = ts?.active || null;
  const budgetSeed = budget && Number(budget.eur) > 0
    ? { source: 'door', budget: { eur: Number(budget.eur), kind: 'total', per: budget.per, mode: budget.cap ? 'cap' : 'soft' }, pins: ['budget'] }
    : null;
  const go = () => onStart({ text: line, seed: budgetSeed, tell: Boolean(line) });
  const hasCards = kept.length > 0 || past || group;
  return (
    <section className="pf-door" aria-labelledby="pf-door-h">
      <p className="pf-door-hello pfa" style={{ '--t': 40 }}>{t(greetKey())}</p>
      <div className="pfa" style={{ '--t': 60 }}>
        <Question text={t('pf.door.title')} />
      </div>
      <div className="pf-door-line pfa is-lift" style={{ '--t': 180 }}>
        <SearchIcon size={20} className="pf-door-search" />
        <label className="sr-only" htmlFor="pf-door-field">{t('pf.door.title')}</label>
        <textarea
          id="pf-door-field"
          ref={fieldRef}
          className="pf-prompt-field"
          rows={1}
          maxLength={600}
          value={text}
          placeholder={hint || t('pf.door.placeholder')}
          onChange={(e) => setText(e.target.value)}
        />
        <Button variant="primary" className="pf-door-go" iconEnd={<ArrowRightIcon size={18} />} onClick={go}>
          {t(line ? 'pf.door.show' : 'pf.door.surprise')}
        </Button>
      </div>
      {/* One swipeable row: the three chips, then the context picks. Two
          lists side by side, so each keeps its own name and count. */}
      <div className="pf-door-picks">
        <ul className="pf-door-chips" aria-label={t('pf.door.chips')}>
          <li className="pfa is-lift" style={{ '--t': 240 }}>
            <Chip kind="filter" className="pf-door-pick" icon={<MapPinIcon size={16} />}
              selected={hint === t('pf.door.placeHint')}
              onClick={() => { setHint(t('pf.door.placeHint')); fieldRef.current?.focus(); }}>
              {t('pf.door.place')}
            </Chip>
          </li>
          <li className="pfa is-lift" style={{ '--t': 280 }}>
            <Chip kind="filter" className="pf-door-pick" icon={<PiggyIcon size={16} />} selected={Boolean(budget)}
              onClick={() => setBudget(budget ? null : { eur: '', per: 'person', cap: false })}>
              {t('pf.door.budget')}
            </Chip>
          </li>
          <li className="pfa is-lift" style={{ '--t': 320 }}>
            <Chip kind="filter" className="pf-door-pick" icon={<TicketIcon size={16} />} selected={false}
              onClick={() => onStart({ text: line, seed: budgetSeed, tell: true })}>
              {t('pf.door.booked')}
            </Chip>
          </li>
        </ul>
        {hasCards && (
          <ul className="pf-door-cards">
            {group && (
              <li className="pfa is-lift" style={{ '--t': 360 }}>
                <Button variant="secondary" size="sm" className="pf-door-pick" iconStart={<FriendsIcon size={16} />} onClick={group.onPlan}>
                  {t('pf.door.group', { name: group.title })}
                </Button>
              </li>
            )}
            {group?.onAll && (
              <li className="pfa is-lift" style={{ '--t': 360 }}>
                <Button variant="quiet" size="sm" className="pf-door-pick" onClick={group.onAll}>{t('pf.door.groups')}</Button>
              </li>
            )}
            {kept.length > 0 && onOpenKept && (
              <li className="pfa is-lift" style={{ '--t': 400 }}>
                <Button variant="secondary" size="sm" className="pf-door-pick" iconStart={<HeartIcon size={16} />} onClick={onOpenKept}>
                  {t('pf.door.saved', { n: kept.length })}
                </Button>
              </li>
            )}
            {past && (
              <li className="pfa is-lift" style={{ '--t': 360 }}>
                <Button variant="secondary" size="sm" className="pf-door-pick" iconStart={<RouteIcon size={16} />}
                  onClick={() => (past.onPlan ? past.onPlan() : onStart({ seed: { source: 'past', label: past.name, when: past.nights ? { mode: 'any', nights: past.nights } : null } }))}>
                  {t('pf.door.like', { name: past.name })}
                </Button>
              </li>
            )}
          </ul>
        )}
      </div>
      {budget && (
        <div className="pf-door-budget">
          <Field label={t('pf.door.amount')} type="number" inputMode="numeric" min={1} value={budget.eur}
            onChange={(e) => setBudget({ ...budget, eur: e.target.value.replace(/[^0-9]/g, '') })} />
          <Segmented label={t('pf.door.per')} size="sm" value={budget.per} onChange={(v) => setBudget({ ...budget, per: v })}
            options={[{ value: 'person', label: t('pf.door.perPerson') }, { value: 'group', label: t('pf.door.perGroup') }]} />
          <Switch label={t('pf.door.cap')} checked={budget.cap} onChange={(v) => setBudget({ ...budget, cap: v })} />
        </div>
      )}
      {/* The style line (owner 2026-11-28, "make this better"): one glass
          pill, what Viantra plans with, then the action with its arrow. */}
      {st && (
        <p className="pf-door-knows pfa" style={{ '--t': 300 }}>
          <SuitcaseIcon size={16} className="pf-door-knows-icon" />
          <span className="pf-door-knows-text">
            {t('pf.door.knows', { style: styleName(t, st), who: partyText(t, { adults: st.who.adults, children: st.who.kids, babies: st.who.babies }) })}
          </span>
          <Button variant="quiet" size="sm" className="pf-door-knows-go" iconEnd={<ArrowRightIcon size={14} />}
            onClick={() => ts.setOpen({ view: 'overview' })}>{t('pf.door.styleChange')}</Button>
        </p>
      )}
      {/* G12 L16: the style control stands on every step, the door too; with
          no style it says so and opens the Style Studio to pick one. */}
      {!st && ts && (
        <p className="pf-door-knows is-none pfa" style={{ '--t': 300 }}>
          <SuitcaseIcon size={16} className="pf-door-knows-icon" />
          <span className="pf-door-knows-text">{t('pf.style.none')}</span>
          <Button variant="quiet" size="sm" className="pf-door-knows-go" iconEnd={<ArrowRightIcon size={14} />}
            onClick={() => ts.setOpen({ view: 'overview' })}>{t('pf.door.styleChoose')}</Button>
        </p>
      )}
      {after}
    </section>
  );
}

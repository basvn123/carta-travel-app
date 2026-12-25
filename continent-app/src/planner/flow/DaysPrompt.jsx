import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Chip, ChipGroup, Segmented } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { fmtDate } from '../../lib/dates.js';
import { localToday } from '../../lib/myTrips.js';
import { useTripSettings } from './flowHooks.js';
import { RHYTHM, markAnswered, normalizeSettings } from './tripSettings.js';
import { daysPrefill } from './daysPrefill.js';
import { useHoldApp } from './StyleBar.jsx';
import '../days/DayFlow.css';

/**
 * Plan your days (T658; T896, the owner's plan days board 2026-10-30): how
 * the days are planned comes first, because two of the three ways need
 * nothing more (Iyengar: the easy, path-setting choice first keeps people
 * in). Viantra plans every day asks once more, on one screen already filled
 * from the trip: what the days should hold more of, the pace, when the
 * days start and what to keep in mind. The seven rhythm screens before it
 * (mornings, pace, how planned, the goal, food, getting around, then who
 * plans) are gone: how planned is a view on the day, food a goal, getting
 * around the trip's own answer.
 *
 * G12 plan rethink (lane L7, decision §12, the question rule): mornings and
 * pace live in the travel style, so they show as chips filled from it and
 * are not asked again; detail, the goal (what more of) and food are not in
 * the style, so they are asked, the goal and food opening prefilled
 * (daysPrefill.js). How the days are planned stays the first question.
 *
 * K1 step D, page 5, stage 6 (the approved flow comp): the three ways are
 * answer cards with their own drawn icon and a line on what happens for
 * the traveller, and the pace sits right under them, in the one pace
 * vocabulary (Relaxed, Balanced, Packed). The pace is saved with every
 * way, since every way plans days at that pace; it left the second screen.
 *
 * K1 Reizen round 2 (L9, comp v6 PlanStart): the ONE start for planning a
 * day. Reisplan's "Add a stop", an empty day's "Add a stop" and the card's
 * "Plan your day" open it for that day (`day`): the title names the day and
 * the town, and a quiet pill turns it to every day (the calendar's old job
 * on Reisplan's bar, which went). Filling every day still asks the second
 * screen; filling one day plans it at once with the trip's answers.
 *
 *   day                 { n, date, town } the day it opened for, or null (every day)
 *   onPlan(how, scope[, apply])  how 'carta' | 'bot' | 'self', scope 'day' | 'all'
 *   defer               save nothing here; onPlan gets apply(settings) -> settings
 *                       to run on the trip's own settings once it is open
 */
const WAYS = [
  { value: 'carta', Icon: DaysDrawn, name: { day: 'pf.ds.fill', all: 'pf.dh.forMe' }, sub: { day: 'pf.ds.fillSub', all: 'pf.ds.fillAllSub' }, go: { day: 'pf.ds.goFill', all: 'pf.dh.goFill' } },
  { value: 'bot', Icon: AskDrawn, name: { day: 'pf.ds.bot', all: 'pf.dh.together' }, sub: { day: 'pf.ds.botSub', all: 'pf.ds.botSub' }, go: { day: 'pf.dh.goBot', all: 'pf.dh.goBot' } },
  { value: 'self', Icon: SelfDrawn, name: { day: 'pf.ds.self', all: 'pf.dh.self' }, sub: { day: 'pf.ds.selfSub', all: 'pf.ds.selfAllSub' }, go: { day: 'pf.ds.goSelf', all: 'pf.dh.goSelf' } },
];
// The trip's rhythm keeps 'slow'; the words are the one pace set (tp.pace).
const PACES = [['slow', 'relaxed'], ['balanced', 'balanced'], ['packed', 'packed']];

export function DaysPrompt({ onClose, onPlan, day = null, defer = false }) {
  const { t } = useI18n();
  const [settings, save] = useTripSettings();
  const r = settings.rhythm;
  const app = useHoldApp();
  const style = (app?.travelStyles?.list || []).find((x) => x.id === settings.style) || null;
  const [first] = useState(() => daysPrefill(settings, style));
  const [way, setWay] = useState(settings.daysHow === 'self' ? 'self' : settings.daysHow === 'bot' ? 'bot' : 'carta');
  const [view, setView] = useState('how');
  const [goals, setGoals] = useState(first.goals);
  const [pace, setPace] = useState(first.pace);
  const [mornings, setMornings] = useState(first.mornings);
  const [detail, setDetail] = useState(first.detail);
  const [food, setFood] = useState(first.food);
  const [keep, setKeep] = useState(r.keep);
  const [scope, setScope] = useState(day ? 'day' : 'all');
  const flip = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  // `base` is the settings the answers land on: this sheet's own, or (defer)
  // the trip's once its day page has opened it.
  const answer = (how, base) => {
    const settings = base;
    let next = { ...settings, daysHow: how, rhythm: { ...settings.rhythm, pace: pace || settings.rhythm.pace } };
    const ids = ['r:pace'];
    if (how === 'carta') {
      next = { ...next, rhythm: { ...next.rhythm, goals, mornings, keep, detail, food } };
      ids.push('r:mornings', 'r:goal', 'r:detail', 'r:food');
    }
    // An answer the travel style gave and left as it was stays the style's,
    // so switching the trip's style later still moves it; one the
    // traveller changed here is theirs.
    const kept = { 'r:pace': pace === settings.rhythm.pace, 'r:mornings': mornings === settings.rhythm.mornings };
    for (const id of ids) {
      if (kept[id] && settings.sources?.[id] === 'style') continue;
      if (id === 'r:pace' && how !== 'carta' && kept[id]) continue;
      next = markAnswered(next, id);
    }
    return normalizeSettings(next);
  };
  const finish = (how) => {
    // K1 round 3 (V2): opened over the Reizen list, the planner may hold
    // another trip, so the answers travel with the hand-off and land on the
    // trip when its day opens.
    if (defer) { onPlan(how, scope, (base) => answer(how, base)); return; }
    save(answer(how, settings));
    onPlan(how, scope);
  };

  // The button takes the choice's name; filling every day goes through the
  // second screen, filling one day plans it at once.
  const chosen = WAYS.find((w) => w.value === way) || WAYS[0];
  const goLabel = t(chosen.go[scope]);
  const question = scope === 'day' ? t('pf.ds.title') : t('pf.dh.title');
  // K1 round 3 (comp v8, owner W2): no dots: "Vandaag, dag 4 in Lissabon",
  // or the date first ("di 8 dec, dag 4 in Lissabon").
  const kicker = scope === 'day' && day ? (() => {
    const dayPart = day.town ? t('pf.ds.dayIn', { n: day.n, town: day.town }) : t('pf.ds.dayLc', { n: day.n });
    const lead = day.date ? (day.date === localToday() ? t('pf.ds.today') : fmtDate(day.date, true)) : '';
    return lead ? `${lead}, ${dayPart}` : dayPart.charAt(0).toLocaleUpperCase() + dayPart.slice(1);
  })() : '';
  const title = view === 'how'
    ? <>{kicker && <span className="pds-kicker">{kicker}</span>}<span className="pds-q">{question}</span></>
    : t('pf.dh.prefsTitle');
  const toPrefs = way === 'carta' && scope === 'all';
  return (
    <SheetShell title={title} onClose={onClose} width={560} className={`pf-days pdh pds is-${view}`}>
      {view === 'how' ? (
        <div className="pdh-body pds-body">
          <div className="pds-ways" role="radiogroup" aria-label={question}>
            {WAYS.map(({ value, Icon, name, sub }) => (
              <Pressable key={value} role="radio" aria-checked={way === value}
                className={`pds-way${way === value ? ' is-on' : ''}`} haptic="tick" onClick={() => setWay(value)}>
                <span className="pds-way-ic" aria-hidden="true"><Icon /></span>
                <span className="pds-way-txt">
                  <b>{t(name[scope])}</b>
                  <small>{t(sub[scope])}</small>
                </span>
              </Pressable>
            ))}
          </div>
          {/* K1 round 3 (comp v8, owner V3/W3): the pace as the house switch
              under a plain "Tempo", no "from your style" tag (the style still
              preselects it); "I plan it myself" sets no pace, so it hides. */}
          {way !== 'self' && (
            <div className="pds-pace">
              <p className="pds-pace-h" id="pds-pace-h">{t('pf.dh.pace')}</p>
              <Segmented block label={t('pf.dh.pace')} value={pace} onChange={setPace} className="pds-seg"
                options={PACES.map(([v, k]) => ({ value: v, label: t(`tp.pace.${k}`) }))} />
            </div>
          )}
          <div className="pds-foot">
            <Button variant="primary" block className="pds-go" data-foot="main" haptic={toPrefs ? 'tick' : 'confirm'}
              onClick={() => (toPrefs ? setView('prefs') : finish(way))}>{goLabel}</Button>
            {day && (
              <Button variant="quiet" block className="pds-scope" haptic="tick" aria-pressed={scope === 'all'}
                onClick={() => setScope((s) => (s === 'day' ? 'all' : 'day'))}>
                {scope === 'day' ? t('pf.ds.allDays') : t('pf.ds.oneDay', { n: day.n })}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="pdh-body">
          <div className="pdh-prefs">
            <div className="pdh-group is-wide">
              <p className="pdh-q" id="pdh-goals">{t('pf.dh.more')}</p>
              <div className="pdh-chips" role="group" aria-labelledby="pdh-goals">
                {RHYTHM.goals.map((g) => (
                  <Chip key={g} kind="filter" selected={goals.includes(g)} onClick={() => setGoals((cur) => flip(cur, g))}>{t(`pf.dh.g.${g}`)}</Chip>
                ))}
              </div>
            </div>
            <OneChips id="pdh-start" label={t('pf.dh.start')} value={mornings} onChange={setMornings}
              options={['early', 'onthego', 'slow'].map((v) => ({ value: v, label: t(`pf.dh.start.${v}`) }))} />
            <div className="pdh-group is-wide">
              <p className="pdh-q">{t('pf.q.detail')}</p>
              <Segmented block label={t('pf.q.detail')} value={detail} onChange={setDetail}
                options={RHYTHM.detail.map((v) => ({ value: v, label: t(`pf.o.${v}`) }))} />
            </div>
            <OneChips id="pdh-food" label={t('pf.q.food')} value={food} onChange={setFood}
              options={RHYTHM.food.map((v) => ({ value: v, label: t(`pf.o.${v}`) }))} />
            <div className="pdh-group is-wide">
              <p className="pdh-q" id="pdh-keep">{t('pf.dh.keep')}</p>
              <div className="pdh-chips" role="group" aria-labelledby="pdh-keep">
                {RHYTHM.keep.map((k) => (
                  <Chip key={k} kind="filter" selected={keep.includes(k)} onClick={() => setKeep((cur) => flip(cur, k))}>{t(`pf.dh.k.${k}`)}</Chip>
                ))}
              </div>
            </div>
          </div>
          <div className="pdh-foot">
            <Button variant="secondary" onClick={() => setView('how')}>{t('pf.back')}</Button>
            <Button variant="primary" go data-foot="main" haptic="confirm" disabled={!goals.length} onClick={() => finish('carta')}>{t('pf.dh.go')}</Button>
          </div>
        </div>
      )}
    </SheetShell>
  );
}

/**
 * One answer as chips (G12 L7): mornings, pace and food read at a glance
 * and change with one tap. The style still preselects them; the "From
 * your style" tag went (K1 round 3, owner V3: not understood).
 */
function OneChips({ id, label, value, onChange, options }) {
  return (
    <div className="pdh-group is-wide">
      <p className="pdh-q" id={id}>{label}</p>
      <ChipGroup label={label} className="pdh-chips">
        {options.map((o) => (
          <Chip key={o.value} kind="choice" selected={value === o.value} onClick={() => onChange(o.value)}>{o.label}</Chip>
        ))}
      </ChipGroup>
    </div>
  );
}

/* The three ways, drawn in the house icon style (32 grid, 2.2 stroke, round
   ends; the flow comp's icDays, icAsk and icSelf): a calendar with a tick,
   a speech mark with two lines, a list with a pen. */
const DRAWN = { viewBox: '0 0 32 32', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' };
function DaysDrawn() {
  return (
    <svg {...DRAWN}>
      <rect x="5" y="7" width="22" height="20" rx="4" />
      <path d="M5 13h22M11 4v5M21 4v5" />
      <path d="m10.5 19 2.5 2.5 4.5-4.5" />
      <circle cx="22" cy="20" r="1.4" fill="currentColor" />
    </svg>
  );
}
function AskDrawn() {
  // A speech mark with two lines (owner note 13: no "AI" logo; the name
  // and the words say what Ask Viantra does).
  return (
    <svg {...DRAWN}>
      <path d="M6 8.5A3.5 3.5 0 0 1 9.5 5h13A3.5 3.5 0 0 1 26 8.5v9a3.5 3.5 0 0 1-3.5 3.5H14l-6 5v-5.2A3.5 3.5 0 0 1 6 17.5Z" />
      <path d="M11 11h10M11 15h6" />
    </svg>
  );
}
function SelfDrawn() {
  return (
    <svg {...DRAWN}>
      <path d="M7 9h9M7 15h7M7 21h5" />
      <path d="M17.5 24.5 18 20 25.5 12.5a2.1 2.1 0 0 1 3 3L21 23Z" />
    </svg>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { fromName } from '../../components/FromPicker.jsx';
import { Button } from '../../components/ui/index.js';
import { ArrowLeftIcon, ChevronRightIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { useLifestyleLabel } from '../planHooks.js';
import { QUESTIONS } from './questions.js';
import { QuestionBody } from './QuestionScreen.jsx';
import { useBcp47, useMonths, useTripSettings, whenText } from './flowHooks.js';
import { normalizeSettings } from './tripSettings.js';
import { checkWalk } from './assumptions.js';
import { VisibilityChoice } from './VisibilityChoice.jsx';
import { styleName } from '../../browse/styles/styleBits.jsx';
import { openStudio } from '../../browse/styles/studioDoors.js';
import { holdForTrip } from './styleSeed.js';
import { useHoldApp } from './StyleBar.jsx';
import { setTripStyleDoor, tripStyleDoor } from './tripStyleDoor.js';
import { formatMoney } from '../../lib/money.js';
import { LockIcon } from '../../components/Icons.jsx';
import { TripStyleCard } from './TripStyleCard.jsx';

/**
 * Trip settings (T655), behind the gear on the planner's map: every answer
 * the planner asked, grouped, each row the answer in a few words. A row opens
 * the same question it was asked with, on this sheet, with Save; changing an
 * answer re-prices the trip, because the trip reads these settings and the
 * app-wide values the questions also write. A planned trip, which keeps its
 * own party and dates, takes each saved answer through `onSaved(next, prev)`.
 *
 * K1 (reel tabs v2, checkpoint D1): the pill "Trip settings" opens this on
 * every question, so it also opens before the trip exists. The name, who
 * can see it and the days group then wait until the trip is made. The
 * travel style is one row that opens the Style Studio, where a pick is for
 * this trip (tripStyleDoor), with "Without a style" under it; the
 * children's ages have their own row.
 */
// K1 round 4 (lane G): `groupStyle` is useTripPlanner's styleOverride for a
// trip made from a group: Wie and the style show locked (comp v8 V8Plan);
// `groupAt` is that trip's place and dates, where its style card prices.
export function TripSettingsSheet({ onClose, anchorRef, onSaved = null, planned = false, groupStyle = null, groupAt = null }) {
  const { t } = useI18n();
  const app = useSettings();
  // G12 B3: the hold carries the app's choices setter (holdForTrip 'sleep').
  const holdApp = useHoldApp();
  const [settings, save] = useTripSettings();
  const [editing, setEditing] = useState('');
  // Judgement plan A2: the sheet opens short, as the approved picture (four
  // rows with "Change", then the trip's name and who can see it once the
  // trip exists); "All settings" opens every answer as before.
  const [all, setAll] = useState(false);
  // G12 L7 "Check what Viantra filled in", the walk the trips list's pencil
  // sheet held until 48603fd8a7: the guessed answers in checkWalk's order,
  // one question at a time; each Save opens the next and the walk ends by
  // itself. The approved picture merges "Check" into Trip settings (P23).
  const [walk, setWalk] = useState([]);
  // T731: what a saved answer did to a planned trip, in one line, with the
  // next move when there is one ({ text, actionLabel?, onAction? }).
  const [notice, setNotice] = useState(null);
  const lifestyle = useLifestyleLabel();
  const months = useMonths();
  const bcp47 = useBcp47();

  const optLabel = (id, v) => {
    const o = QUESTIONS[id]?.options?.find((x) => x.value === v);
    return o ? t(o.labelKey) : '';
  };
  const many = (id, list) => list.map((v) => optLabel(id, v)).filter(Boolean).join(', ');
  const s = settings;
  const p = s.party;
  const w = whenText(t, s.when, months, bcp47);
  const toCheck = checkWalk(s);
  const booked = Object.entries(s.booked).filter(([, on]) => on).map(([k]) => k);

  // The travel style this trip was started from. A trip's own answers stay
  // the trip's: a style is edited only in the Style Studio (G12, judge 1).
  const ts = app?.travelStyles;
  const tripStyle = ts?.list?.find((x) => x.id === s.style) || null;
  // A Studio pick is for this trip while this sheet is open. A question sets
  // the door itself (PlanFlow, TripFlow); from the trips, the trip's home or
  // a planned trip this sheet sets it, and takes only its own door away.
  const live = useRef(null);
  live.current = { s, save, holdApp, onSaved };
  useEffect(() => {
    if (s.kind === 'now' || tripStyleDoor()) return undefined;
    const own = {
      styleId: s.style || '',
      pick: (id) => {
        const cur = live.current;
        const next = holdForTrip(cur.s, 'style', id, cur.holdApp);
        if (next === cur.s) return;
        cur.save(next);
        setNotice(cur.onSaved ? cur.onSaved(normalizeSettings(next), cur.s) || null : null);
      },
    };
    setTripStyleDoor(own);
    return () => { if (tripStyleDoor() === own) setTripStyleDoor(null); };
  }, [s.style, s.kind]);
  /** "Without a style": this trip only, the app's style held (the pill's old sheet had it). */
  const noStyle = () => {
    const next = holdForTrip(s, 'style', null, holdApp);
    save(next);
    setNotice(onSaved ? onSaved(normalizeSettings(next), s) || null : null);
  };
  const ages = (p.kidAges || []).filter((a) => a !== '' && a != null);
  const fromStyle = (id) => s.answered.includes(id) && s.sources?.[id] === 'style';
  const budget = s.guide.budget;
  const budgetText = budget.eur > 0
    // Who the figure is for, said in words (honest numbers): the group's own
    // total as typed, else a person's, for the trip or a day.
    ? (budget.per === 'group' && budget.groupEur
      ? t('styles.budgetGroup', { price: formatMoney(budget.groupEur) })
      : t(budget.kind === 'total' ? 'styles.budgetPerson' : 'styles.budgetDay', { price: formatMoney(budget.eur) }))
    : '';

  // K1 round 4 (lane G): a group trip's Wie is the group's, locked.
  const whoValue = groupStyle
    ? t('pf.set.whoValue', { kind: groupStyle.label?.group?.name || t(`pf.who.${p.kind}`), n: groupStyle.groupSize || p.adults + p.kids + p.babies })
    : '';
  const styleCard = (groupStyle || (ts && s.kind !== 'now')) ? (
    <TripStyleCard style={tripStyle} group={groupStyle} onOpen={() => openStudio(ts)} destinations={app?.data?.destinations || null} at={groupAt} />
  ) : null;

  const groups = [
    {
      key: 'basics',
      title: t('pf.set.basics'),
      rows: [
        { id: 'booked', label: t('pf.set.booked'), value: booked.length ? many('booked', booked) : t('pf.o.nothing') },
        { id: 'who', label: t('pf.set.who'), value: t('pf.set.whoValue', { kind: t(`pf.who.${p.kind}`), n: p.adults + p.kids + p.babies }) },
        // The children's ages, asked on their own step since Who no longer guesses them.
        p.kids > 0 && { id: 'ages', label: t('pf.step.ages'), value: ages.join(', ') },
        { id: 'sleep', label: t('pf.set.sleep'), value: lifestyle },
        { id: 'priority', label: t('pf.set.priority'), value: optLabel('priority', s.priority) },
        { id: 'when', label: t('pf.set.when'), value: [w.start, w.end].filter(Boolean).join(', ') || t('pf.when.unsure') },
        { id: 'from', label: t('pf.set.from'), value: s.from?.name || fromName(app) || t('pf.set.notSet') },
        // T860: the way there and the home airports in reach (the app's own choices).
        { id: 'way', label: t('pf.set.way'), value: t(`pf.way.${s.way || (app?.transportMode === 'bus' ? 'train' : ['plane', 'train', 'car'].includes(app?.transportMode) ? app.transportMode : 'any')}`) },
        { id: 'airports', label: t('pf.set.airports'), value: app?.airports?.length ? app.airports.join(', ') : t('pf.set.notSet') },
      ].filter(Boolean),
    },
    {
      key: 'guide',
      title: t('pf.set.guide'),
      rows: [
        // T753 left one shape behind: several picked read as their list.
        { id: 'g:shape', label: t('pf.set.shape'), value: many('g:shape', s.guide.shapes) },
        { id: 'g:likes', label: t('pf.set.likes'), value: many('g:likes', s.guide.likes) },
        { id: 'g:around', label: t('styles.around'), value: optLabel('g:around', s.guide.around) },
        { id: 'g:weather', label: t('pf.set.weather'), value: optLabel('g:weather', s.guide.weather) },
        { id: 'g:reach', label: t('pf.set.reach'), value: optLabel('g:reach', s.guide.reach) },
        { id: 'g:avoid', label: t('pf.set.avoid'), value: many('g:avoid', s.guide.avoid) },
        { id: 'g:budget', label: t('styles.budget'), value: budgetText },
      ],
    },
    {
      key: 'days',
      title: t('pf.set.days'),
      // Getting around is asked once, in the guide (g:around); the one goal
      // gave way to the moods of Plan your days (tripSettings aroundOf,
      // goalOfGoals), so neither is a second row here.
      rows: ['r:mornings', 'r:pace', 'r:detail', 'r:food'].map((id) => ({
        id,
        label: t(`pf.set.${id.slice(2)}`),
        value: optLabel(id, s.rhythm[QUESTIONS[id].key]),
      })),
    },
    // The days are planned once the trip exists.
  ].filter((g) => g.key !== 'days' || s.trip.created);

  if (editing) {
    const q = QUESTIONS[editing];
    return (
      <SheetShell title={t(q.titleKey)} onClose={onClose} anchorRef={anchorRef} className="pf-settings">
        <div className="pf-set-edit pf-q">
          <Button variant="quiet" size="sm" className="pf-set-back" iconStart={<ArrowLeftIcon size={16} />} onClick={() => { setWalk([]); setEditing(''); }}>
            {all ? t('pf.set.all') : t('pf.settings')}
          </Button>
          <QuestionBody
            id={editing}
            key={editing}
            settings={s}
            doneLabel={t('pf.set.save')}
            commit={(next) => {
              save(next);
              setNotice(onSaved ? onSaved(normalizeSettings(next), s) || null : null);
              const [nextId, ...rest] = walk;
              setWalk(rest);
              setEditing(nextId || '');
            }}
          />
        </div>
      </SheetShell>
    );
  }

  const noticeBlock = notice && (
    <div className="pf-set-notice" role="status">
      <p className="pf-note">{notice.text}</p>
      {notice.actionLabel && (
        <Button variant="secondary" size="sm" onClick={notice.onAction}>{notice.actionLabel}</Button>
      )}
    </div>
  );
  // The trip's name and who can see it: once the trip exists.
  const tripBlock = Boolean(s.trip.created) && (
        <div className="pf-set-trip">
          <label className="pf-label" htmlFor="pf-set-name">{t('pf.create.name')}</label>
          <input
            id="pf-set-name"
            className="pf-input pf-set-input"
            value={s.trip.name}
            maxLength={80}
            onChange={(e) => save(normalizeSettings({ ...s, trip: { ...s.trip, name: e.target.value } }))}
          />
          {/* T847: who can see the trip lives in Share this trip on the
              trip page; the settings hold what the trip is made of. Before
              a trip exists (no page yet) it stays here. */}
          {!planned && (
            <>
              <span className="pf-label">{t('pf.create.visibility')}</span>
              <VisibilityChoice
                value={s.trip.visibility}
                onChange={(v) => save(normalizeSettings({ ...s, trip: { ...s.trip, visibility: v } }))}
              />
            </>
          )}
        </div>
  );

  if (!all) {
    const basics = groups[0].rows;
    const val = (id) => basics.find((r) => r.id === id)?.value || '';
    const short = [
      { id: 'who', Icon: HouseIcon.people, label: t('pf.set.who'), value: whoValue || val('who'), onClick: () => setEditing('who'), locked: Boolean(groupStyle) },
      { id: 'when', Icon: HouseIcon.whenDates, label: t('pf.set.when'), value: val('when'), onClick: () => setEditing('when') },
      { id: 'from', Icon: HouseIcon.pinSolid, label: t('pf.set.from'), value: val('from'), onClick: () => setEditing('from') },
    ].filter(Boolean);
    return (
      <SheetShell title={t('pf.settings')} onClose={onClose} anchorRef={anchorRef} className="pf-settings is-short">
        <div className="pf-set">
          {noticeBlock}
          <ul className="pf-set-rows pf-set-short" aria-label={t('pf.settings')}>
            {short.map((r) => (
              <li key={r.id}>
                {r.locked ? (
                  <div className="pf-set-row is-short is-locked" data-set={r.id}>
                    <span className="pf-set-main">
                      <span className="pf-set-icon" aria-hidden="true"><r.Icon size={20} /></span>
                      <span className="pf-set-text">
                        <span className="pf-set-label">{r.label}</span>
                        <span className="pf-set-value">{r.value}</span>
                      </span>
                    </span>
                    <LockIcon size={18} className="f4g-lock" />
                    <span className="sr-only">{t('f4g.locked')}</span>
                  </div>
                ) : (
                <Button variant="quiet" className="pf-set-row is-short" data-set={r.id} haptic="tick" onClick={r.onClick}
                  aria-haspopup={r.dialog ? 'dialog' : undefined} iconEnd={<span className="pf-set-change" aria-hidden="true">{t('from.change')}</span>}>
                  <span className="pf-set-main">
                    <span className="pf-set-icon" aria-hidden="true"><r.Icon size={20} /></span>
                    <span className="pf-set-text">
                      <span className="pf-set-label">{r.label}</span>
                      <span className={`pf-set-value${r.value ? '' : ' is-empty'}`}>{r.value || t('pf.set.notSet')}</span>
                    </span>
                  </span>
                </Button>
                )}
              </li>
            ))}
          </ul>
          {styleCard}
          {tripBlock}
          <ul className="pf-set-rows">
            {toCheck.length > 0 && (
              <li>
                <Button variant="quiet" className="pf-set-row pf-set-every pf-set-check" haptic="tick"
                  onClick={() => { const [first, ...rest] = toCheck; setWalk(rest); setEditing(first); }} iconEnd={<ChevronRightIcon size={16} className="pf-ico" />}>
                  <span className="pf-set-text"><span className="pf-set-label">{t(toCheck.length === 1 ? 'tp.bar.checkOne' : 'tp.bar.checkMany', { n: toCheck.length })}</span></span>
                </Button>
              </li>
            )}
            <li>
              <Button variant="quiet" className="pf-set-row pf-set-every" haptic="tick" onClick={() => setAll(true)} iconEnd={<ChevronRightIcon size={16} className="pf-ico" />}>
                <span className="pf-set-text"><span className="pf-set-label">{t('pf.set.all')}</span></span>
              </Button>
            </li>
          </ul>
        </div>
      </SheetShell>
    );
  }

  return (
    <SheetShell title={t('pf.settings')} onClose={onClose} anchorRef={anchorRef} className="pf-settings">
      <div className="pf-set">
        {noticeBlock}
        {tripBlock}
        {/* G12 plan rethink: this trip's style, the app's held, never switched
            from Plan. The Studio is the one place a style is picked or made.
            K1 round 4: a small card (TripStyleCard), locked for a group trip. */}
        {styleCard && (
          <section className="pf-set-group pf-style" aria-label={t('pf.set.style')}>
            {styleCard}
            {!groupStyle && s.style && (
              <Button variant="quiet" size="sm" className="pf-set-nostyle" haptic="tick" onClick={noStyle}>{t('pf.style.without')}</Button>
            )}
          </section>
        )}
        {groups.map((g) => (
          <section className="pf-set-group" key={g.key} aria-labelledby={`pf-set-${g.key}`}>
            <h3 className="pf-label" id={`pf-set-${g.key}`}>{g.title}</h3>
            {planned && g.key === 'guide' && <p className="pf-note pf-set-groupnote">{t('pf.set.guideNote')}</p>}
            <ul className="pf-set-rows">
              {g.rows.map((r) => (
                <li key={r.id}>
                  <Button variant="quiet" className="pf-set-row" disabled={Boolean(groupStyle) && r.id === 'who'} onClick={() => setEditing(r.id)}
                    iconEnd={groupStyle && r.id === 'who' ? <LockIcon size={16} className="f4g-lock" /> : <ChevronRightIcon size={16} className="pf-ico" />}>
                    <span className="pf-set-text">
                      <span className="pf-set-label">{r.label}</span>
                      <span className={`pf-set-value${r.value ? '' : ' is-empty'}`}>{r.value || t('pf.set.notSet')}</span>
                      {fromStyle(r.id) && tripStyle && <span className="pf-style-tag">{t('styles.fromStyle', { name: styleName(t, tripStyle) })}</span>}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </SheetShell>
  );
}

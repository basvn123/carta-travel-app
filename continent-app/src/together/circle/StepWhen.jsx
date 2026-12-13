import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { dayNumber, dayCounts } from '../../lib/circles/window.js';
import { togetherActions } from '../useTogether.js';
import { fmtShort, firstName, dateLocale } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { useSend } from '../ui/MiniButton.jsx';
import { StepIcon } from './stepIcons.jsx';
import { monthGrid, monthsSpan, heatSteps, notYet, addMonths as addMonth, daysIn as monthDays } from './whenGrid.js';

/**
 * Step 2 of a group, Wanneer (K1, Friends round 4, comp v7 V7Wanneer and
 * V7Data; round 5, comp v13 board D and owner note 67 j: the icon to give
 * your dates must be better, the part under the dates clearer and more
 * visual).
 *
 *   Jouw data         your periods, each as two calendar leaves with an
 *                     arrow in a sand pill, with a remove (saved at once)
 *   Data toevoegen    the terracotta button with a calendar plus: a
 *                     calendar sheet where you tap a first and a last day
 *                     for each period, "Nog een periode" for the next one,
 *                     Bewaar (setCircleDays replaces your rows, at most 20)
 *   Wie kan wanneer   the best window (bestWindow) as a terracotta bar with
 *                     its dates, the faces who can and "<k> van <n>"; then
 *                     the month as a heat grid (whenGrid.js), Monday first,
 *                     darker as more are free, the best window solid with
 *                     rounded ends; a legend and "<naam> nog niet" for the
 *                     joined members who gave no dates. Ranges over several
 *                     months step with the arrows by the month's name.
 *
 * Someone who has not joined reads the grid and gives no dates (078 lets
 * only a joined member write a range).
 */
const todayYm = () => new Date().toISOString().slice(0, 7);

export function StepWhen({ c, ids, win, me, isMember }) {
  const { t, lang } = useI18n();
  const j = t('friends.dateJoin');
  const [sheet, setSheet] = useState(false);
  const [fail, setFail] = useState('');
  const giveRef = useRef(null);
  const mineRanges = c.availability.filter((a) => a.user_id === me)
    .map((a) => ({ start: a.start_date, end: a.end_date }))
    .sort((a, b) => a.start.localeCompare(b.start));
  const joined = c.members.filter((m) => ids.includes(m.userId))
    .sort((a, b) => (a.userId === me ? -1 : b.userId === me ? 1 : 0));

  const remove = async (r) => {
    setFail('');
    const next = mineRanges.filter((x) => !(x.start === r.start && x.end === r.end));
    try { await togetherActions.setCircleDays(c.id, next); } catch { setFail(t('fr.failLine')); }
  };
  const leaf = (iso) => {
    const at = new Date(`${iso}T12:00:00Z`);
    const mon = new Intl.DateTimeFormat(dateLocale(lang), { month: 'short', timeZone: 'UTC' }).format(at).replace('.', '');
    return <span className="f4s-dt"><small>{mon}</small><b className="num">{at.getUTCDate()}</b></span>;
  };

  return (
    <>
      {isMember && mineRanges.length > 0 && (
        <section className="f5t-sect is-first" aria-labelledby="f5t-mine-h">
          <h2 className="f5t-sect-h" id="f5t-mine-h">{t('f4.yourDates')}</h2>
          <ul className="f5t-ranges">
            {mineRanges.map((r) => {
              const text = fmtShort(r.start, r.end, lang, j);
              return (
                <li key={`${r.start}:${r.end}`} className="f5t-range">
                  <span className="sr-only">{text}</span>
                  <span className="f5t-range-leaves" aria-hidden="true">
                    {leaf(r.start)}
                    {r.end !== r.start && <><HouseIcon.arrow size={16} />{leaf(r.end)}</>}
                  </span>
                  <Pressable className="f5t-range-x" haptic="tick" aria-label={`${t('tg2.remove')}, ${text}`} onClick={() => remove(r)}>
                    <HouseIcon.close size={18} />
                  </Pressable>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {fail && <p className="fr-line-fail" role="alert">{fail}</p>}
      {isMember && (
        <Button ref={giveRef} variant="primary" block haptic="tick" className="f5t-add" aria-haspopup="dialog"
          iconStart={<StepIcon.calPlus size={22} />} onClick={() => setSheet(true)}>
          {t('f5t.addDates')}
        </Button>
      )}

      <WhoCanWhen c={c} ids={ids} joined={joined} win={win} me={me} />

      {sheet && (
        <DatesSheet c={c} ranges={mineRanges} start={win?.start || mineRanges[0]?.start || null}
          onClose={() => { setSheet(false); giveRef.current?.focus?.(); }} />
      )}
    </>
  );
}

/**
 * Wie kan wanneer (comp v13 D): the best window's bar, the month's heat
 * grid, its legend and who has not answered. The grid is a picture
 * (aria-hidden); a screen reader reads the window and each person's dates.
 */
function WhoCanWhen({ c, ids, joined, win, me }) {
  const { t, lang } = useI18n();
  const j = t('friends.dateJoin');
  const span = useMemo(() => monthsSpan(c.availability, ids), [c.availability, ids]);
  const counts = useMemo(() => dayCounts(c.availability, ids), [c.availability, ids]);
  const home = win?.start?.slice(0, 7) || span[0] || todayYm();
  const [picked, setPicked] = useState('');
  // The month shown: the one picked with the arrows while it is still in the
  // span, else the best window's month.
  const ym = picked && span.includes(picked) ? picked : home;
  const at = span.indexOf(ym);
  const total = win?.total || ids.length;
  const grid = monthGrid(ym, counts, total, win);
  const steps = heatSteps(total);
  const missing = notYet(ids, c.availability).map((id) => joined.find((m) => m.userId === id)).filter(Boolean);
  const nameOf = (m) => (m.userId === me ? t('tg.you') : firstName(m.name));
  const list = (names) => { try { return new Intl.ListFormat(dateLocale(lang), { type: 'conjunction' }).format(names); } catch { return names.join(', '); } };
  const monthLabel = new Intl.DateTimeFormat(dateLocale(lang), { month: 'long', timeZone: 'UTC' }).format(new Date(`${ym}-15T12:00:00Z`))
    + (ym.slice(0, 4) !== todayYm().slice(0, 4) ? ` ${ym.slice(0, 4)}` : '');
  const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(dateLocale(lang), { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2027, 1, 1 + i))).replace('.', '').slice(0, 2));
  // Who can: the joined members whose dates cover every day of the window.
  const can = (p) => {
    if (!win) return false;
    const a = dayNumber(win.start);
    const b = dayNumber(win.end);
    const rows = c.availability.filter((r) => r.user_id === p.userId).map((r) => [dayNumber(r.start_date), dayNumber(r.end_date)]);
    for (let d = a; d <= b; d += 1) if (!rows.some(([x, y]) => x <= d && y >= d)) return false;
    return true;
  };
  const yes = joined.filter(can);

  return (
    <section className="f5t-sect" aria-labelledby="f5t-when-h">
      <div className="f5t-sect-row">
        <h2 className="f5t-sect-h" id="f5t-when-h">{t('f4.whoWhen')}</h2>
        <span className="f5t-month">
          {span.length > 1 && (
            <Pressable className="f5t-month-b" haptic="tick" aria-label={t('vr.prevMonth')} disabled={at <= 0}
              onClick={() => setPicked(addMonth(ym, -1))}><HouseIcon.prev size={16} /></Pressable>
          )}
          <b aria-live="polite">{monthLabel}</b>
          {span.length > 1 && (
            <Pressable className="f5t-month-b" haptic="tick" aria-label={t('vr.nextMonth')} disabled={at < 0 || at >= span.length - 1}
              onClick={() => setPicked(addMonth(ym, 1))}><HouseIcon.next size={16} /></Pressable>
          )}
        </span>
      </div>

      {win ? (
        <div className="f5t-best">
          <b className="f5t-best-d">{fmtShort(win.start, win.end, lang, j)}</b>
          <span className="f5t-best-faces" aria-hidden="true">
            {yes.map((p) => <Face key={p.userId} id={p.userId} me={me} name={p.name} emoji={p.emoji} size="xs" />)}
          </span>
          <span className="f5t-best-n num">
            <span className="sr-only">{`${t('fr.bestDays')}: `}</span>
            {win.count === win.total ? t('vr.everyone') : t('f5t.nOf', { n: win.count, total: win.total })}
          </span>
        </div>
      ) : <p className="f5t-best is-none">{t('fr.noWindow')}</p>}

      <div className="f5t-cal" aria-hidden="true">
        {wd.map((w, i) => <span key={`w${i}`} className="f5t-cal-wd">{w}</span>)}
        {Array.from({ length: grid.lead }, (_, i) => <span key={`b${i}`} />)}
        {grid.cells.map((d) => {
          const col = (grid.lead + d.day - 1) % 7;
          const cls = ['f5t-cal-d', `is-l${d.level}`, d.best && 'is-best', d.edge.includes('a') && 'is-a', d.edge.includes('b') && 'is-b',
            col === 0 && 'is-row-a', col === 6 && 'is-row-b'].filter(Boolean).join(' ');
          return <span key={d.iso} className={cls}>{d.day}</span>;
        })}
      </div>
      <ul className="sr-only">
        {joined.map((p) => {
          const rows = c.availability.filter((a) => a.user_id === p.userId && a.start_date.slice(0, 7) <= ym && a.end_date.slice(0, 7) >= ym);
          const said = rows.length ? rows.map((r) => fmtShort(r.start_date, r.end_date, lang, j)).join(', ') : t('f4.noDatesYet');
          return <li key={p.userId}>{`${nameOf(p)}: ${said}`}</li>;
        })}
      </ul>

      <div className="f5t-legend">
        <span className="f5t-legend-k" aria-hidden="true">
          {steps.map((s) => (
            <span key={s.level} className="f5t-legend-i"><i className={`is-l${s.level}`} />{s.from === s.to ? s.from : `${s.from}+`}</span>
          ))}
          {win && <span className="f5t-legend-i"><i className="is-best" />{t('f5t.best')}</span>}
        </span>
        {missing.length > 0 && (
          <span className="f5t-notyet">
            <span className="f5t-notyet-faces" aria-hidden="true">
              {missing.slice(0, 3).map((p) => <Face key={p.userId} id={p.userId} me={me} name={p.name} emoji={p.emoji} size="xs" state="open" />)}
            </span>
            {t('f5t.notYetWho', { names: list(missing.map(nameOf)) })}
          </span>
        )}
      </div>
    </section>
  );
}

/** "Jouw data": a month where each period is a ribbon from its first to its last day. */
function DatesSheet({ c, ranges, start, onClose }) {
  const { t, lang } = useI18n();
  const j = t('friends.dateJoin');
  const [ym, setYm] = useState(() => (start ? start.slice(0, 7) : todayYm()));
  const [draft, setDraft] = useState(ranges);
  const [pick, setPick] = useState('');
  const [hint, setHint] = useState('');
  const [state, run, reset] = useSend();
  const gridRef = useRef(null);
  const y = Number(ym.slice(0, 4)); const m = Number(ym.slice(5, 7));
  const days = monthDays(ym);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const monthLabel = new Intl.DateTimeFormat(dateLocale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 15)));
  const dayLabel = (iso) => new Intl.DateTimeFormat(dateLocale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
  const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(dateLocale(lang), { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2027, 1, 1 + i))).replace('.', '').slice(0, 2));
  const rangeOf = (iso) => draft.find((r) => r.start <= iso && r.end >= iso) || null;

  const tap = (iso) => {
    if (state) reset();
    if (!pick) {
      // A tap inside a period you have takes it away: one tap, said aloud.
      const r = rangeOf(iso);
      if (r) {
        setDraft((cur) => cur.filter((x) => x !== r));
        setHint(t('f4.periodGone', { dates: fmtShort(r.start, r.end, lang, j) }));
        return;
      }
      setPick(iso);
      setHint(t('vr.pickEnd'));
      return;
    }
    const [a, b] = pick <= iso ? [pick, iso] : [iso, pick];
    // A new period swallows the ones it covers, so ribbons never overlap.
    setDraft((cur) => [...cur.filter((r) => r.end < a || r.start > b), { start: a, end: b }]
      .sort((x, z) => x.start.localeCompare(z.start)).slice(0, 20));
    setPick('');
    setHint(t('f4.periodAdded', { dates: fmtShort(a, b, lang, j) }));
  };
  const another = () => {
    setPick('');
    setHint(t('f4.nextPeriod'));
    gridRef.current?.querySelector('button')?.focus();
  };
  const save = async () => {
    if (await run(() => togetherActions.setCircleDays(c.id, draft))) onClose();
  };

  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push(<span key={`e${i}`} className="f4s-cal-blank" />);
  for (let d = 1; d <= days; d += 1) {
    const iso = `${ym}-${String(d).padStart(2, '0')}`;
    const r = rangeOf(iso);
    const col = (lead + d - 1) % 7;
    const isA = r && r.start === iso;
    const isB = r && r.end === iso;
    const cls = ['f4s-cal-d', r && 'in', isA && 'is-a', isB && 'is-b', r && r.start !== r.end && 'has-band',
      col === 0 && 'row-a', col === 6 && 'row-b', pick === iso && 'is-pick'].filter(Boolean).join(' ');
    cells.push(
      <Pressable key={iso} className={cls} haptic="tick" aria-pressed={Boolean(r) || pick === iso} aria-label={dayLabel(iso)} onClick={() => tap(iso)}>
        <span>{d}</span>
      </Pressable>,
    );
  }
  return (
    <SheetShell title={t('f4.yourDates')} labelId="f4s-dates-h" width={480} className="f4s-dates" onClose={onClose}>
      <div className="f4s-cal-h">
        <Pressable className="fr-disc f4s-disc" haptic="tick" aria-label={t('vr.prevMonth')} onClick={() => setYm((v) => addMonth(v, -1))}><HouseIcon.prev size={18} /></Pressable>
        <b>{monthLabel}</b>
        <Pressable className="fr-disc f4s-disc" haptic="tick" aria-label={t('vr.nextMonth')} onClick={() => setYm((v) => addMonth(v, 1))}><HouseIcon.next size={18} /></Pressable>
      </div>
      <div className="f4s-cal-wd" aria-hidden="true">{wd.map((w, i) => <span key={i}>{w}</span>)}</div>
      <div className="f4s-cal-g" ref={gridRef} key={ym}>{cells}</div>
      <p className="f4s-cal-hint" role="status">{hint || (pick ? t('vr.pickEnd') : t('vr.pickStart'))}</p>
      <div className="f4s-cal-acts">
        <Pressable className="f4s-soft-pill" haptic="tick" disabled={!draft.length || Boolean(pick)} onClick={another}>
          <HouseIcon.plus size={20} />{t('f4.anotherPeriod')}
        </Pressable>
        <Button variant="primary" haptic="confirm" className="f4s-cal-save" loading={state === 'working'} state={state === 'failed' ? 'failed' : null} onClick={save}>
          {state === 'failed' ? t('fr.tryAgain') : t('f4.save')}
        </Button>
      </div>
      {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
    </SheetShell>
  );
}

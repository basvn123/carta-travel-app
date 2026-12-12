import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { dayNumber } from '../../lib/circles/window.js';
import { togetherActions } from '../useTogether.js';
import { fmtShort, firstName, dateLocale } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { useSend } from '../ui/MiniButton.jsx';

/**
 * Step 2 of a group, Wanneer (K1, Friends round 4, comp v7 V7Wanneer and
 * V7Data; owner note 62 g: no Herinner, a clear button for your dates,
 * several ranges a person, no "1 tot 25 december" line on top).
 *
 *   Geef je data      the one loud pill: a calendar sheet where you tap a
 *                     first and a last day for each period, the periods
 *                     drawn as ribbons, "Nog een periode" for the next one,
 *                     Bewaar (setCircleDays replaces your rows, at most 20)
 *   Jouw data         your periods as ribbons, each with a remove (saved at once)
 *   Wie kan wanneer   the best window first (comp v9 D, owner note 65): two
 *                     calendar leaves and who can; then one lane a joined
 *                     member over one month, their days as soft ribbons and
 *                     the best overlap (bestWindow) lit, its band behind
 *                     every lane
 *
 * Someone who has not joined reads the lanes and gives no dates (078 lets
 * only a joined member write a range).
 */
function addMonth(ym, k) {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + k, 1));
  return d.toISOString().slice(0, 7);
}
const monthDays = (ym) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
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
  const first = win?.start || c.availability.map((a) => a.start_date).sort()[0] || null;
  const [ym, setYm] = useState(() => (first ? first.slice(0, 7) : todayYm()));
  const joined = c.members.filter((m) => ids.includes(m.userId))
    .sort((a, b) => (a.userId === me ? -1 : b.userId === me ? 1 : 0));
  // The members who have not joined yet stand dimmed at the end, with no lane.
  const others = c.members.filter((m) => !ids.includes(m.userId));

  const remove = async (r) => {
    setFail('');
    const next = mineRanges.filter((x) => !(x.start === r.start && x.end === r.end));
    try { await togetherActions.setCircleDays(c.id, next); } catch { setFail(t('fr.failLine')); }
  };
  const monthLabel = new Intl.DateTimeFormat(dateLocale(lang), { month: 'long', timeZone: 'UTC' })
    .format(new Date(`${ym}-15T12:00:00Z`));
  const yearOf = ym.slice(0, 4) !== todayYm().slice(0, 4) ? ` ${ym.slice(0, 4)}` : '';

  return (
    <>
      {isMember && (
        <Button ref={giveRef} variant="primary" block haptic="tick" className="f4s-give" aria-haspopup="dialog"
          iconStart={<HouseIcon.whenDates size={22} />} onClick={() => setSheet(true)}>
          {t('f4.giveDates')}
        </Button>
      )}

      {isMember && mineRanges.length > 0 && (
        <section className="f4s-sect" aria-labelledby="f4s-mine-h">
          <h2 className="f4s-sect-h" id="f4s-mine-h">{t('f4.yourDates')}</h2>
          <ul className="f4s-ribbons">
            {mineRanges.map((r) => {
              const text = fmtShort(r.start, r.end, lang, j);
              return (
                <li key={`${r.start}:${r.end}`} className="f4s-ribbon">
                  <span className="f4s-ribbon-ic" aria-hidden="true"><HouseIcon.whenDates size={20} /></span>
                  <b className="num">{text}</b>
                  <Pressable className="f4s-ribbon-x" haptic="tick" aria-label={`${t('tg2.remove')}, ${text}`} onClick={() => remove(r)}>
                    <HouseIcon.close size={20} />
                  </Pressable>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {fail && <p className="fr-line-fail" role="alert">{fail}</p>}

      <section className="f4s-sect" aria-labelledby="f4s-lanes-h">
        <div className="f4s-sect-row">
          <h2 className="f4s-sect-h" id="f4s-lanes-h">{t('f4.whoWhen')}</h2>
          <span className="f4s-month">
            <Pressable className="f4s-month-b" haptic="tick" aria-label={t('vr.prevMonth')} onClick={() => setYm((v) => addMonth(v, -1))}><HouseIcon.prev size={16} /></Pressable>
            <b>{monthLabel}{yearOf}</b>
            <Pressable className="f4s-month-b" haptic="tick" aria-label={t('vr.nextMonth')} onClick={() => setYm((v) => addMonth(v, 1))}><HouseIcon.next size={16} /></Pressable>
          </span>
        </div>
        {win ? <BestWindow c={c} win={win} joined={joined} me={me} /> : <p className="f4s-best is-none">{t('fr.noWindow')}</p>}
        <Lanes c={c} ym={ym} joined={joined} others={others} win={win} me={me} />
      </section>

      {sheet && (
        <DatesSheet c={c} ranges={mineRanges} start={win?.start || mineRanges[0]?.start || null}
          onClose={() => { setSheet(false); giveRef.current?.focus?.(); }} />
      )}
    </>
  );
}

/**
 * The best window as two calendar leaves (month on a terracotta strip, the
 * day big) and who can: the faces of those whose dates cover every day of
 * it, then an empty ring for each joined member who cannot or gave none.
 */
function BestWindow({ c, win, joined, me }) {
  const { t, lang } = useI18n();
  const a = dayNumber(win.start);
  const b = dayNumber(win.end);
  const can = (p) => {
    const rows = c.availability.filter((r) => r.user_id === p.userId)
      .map((r) => [dayNumber(r.start_date), dayNumber(r.end_date)]);
    for (let d = a; d <= b; d += 1) if (!rows.some(([x, y]) => x <= d && y >= d)) return false;
    return true;
  };
  const yes = joined.filter(can);
  const no = joined.filter((p) => !yes.includes(p));
  const leaf = (iso) => {
    const at = new Date(`${iso}T12:00:00Z`);
    const mon = new Intl.DateTimeFormat(dateLocale(lang), { month: 'short', timeZone: 'UTC' }).format(at).replace('.', '');
    return (
      <span className="f4s-dt">
        <small>{mon}</small>
        <b className="num">{at.getUTCDate()}</b>
      </span>
    );
  };
  const said = win.count === win.total ? t('vr.everyone') : t('vr.nOfCan', { n: win.count, total: win.total });
  return (
    <div className="f4s-win">
      <p className="sr-only">{`${t('fr.bestDays')}: ${fmtShort(win.start, win.end, lang, t('friends.dateJoin'))}, ${said}`}</p>
      <span className="f4s-win-dates" aria-hidden="true">
        {leaf(win.start)}
        {win.end !== win.start && <><span className="f4s-win-link" />{leaf(win.end)}</>}
      </span>
      <span className="f4s-win-who" aria-hidden="true">
        <span className="f4s-win-faces">
          {yes.map((p) => <Face key={p.userId} id={p.userId} me={me} name={p.name} emoji={p.emoji} size="xs" />)}
          {no.map((p) => <Face key={p.userId} id={p.userId} me={me} name={p.name} size="xs" state="open" />)}
        </span>
        <b><em className="num">{win.count}</em> {t('studio.bestCan', { total: win.total })}</b>
      </span>
    </div>
  );
}

/** Who can when: one lane a person over one month, the best days lit. */
function Lanes({ c, ym, joined, others, win, me }) {
  const { t, lang } = useI18n();
  const n = monthDays(ym);
  const m0 = dayNumber(`${ym}-01`);
  const m1 = m0 + n - 1;
  const at = (dn) => (dn - m0) / n;
  const w0 = win ? Math.max(dayNumber(win.start), m0) : null;
  const w1 = win ? Math.min(dayNumber(win.end), m1) : null;
  const lit = win && w0 <= w1;
  const dayLabel = (iso) => new Intl.DateTimeFormat(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
  return (
    <div className="f4s-lanes" style={lit ? { '--l': at(w0), '--w': (w1 - w0 + 1) / n } : undefined}>
      {lit && <span className="f4s-lanes-best" aria-hidden="true" />}
      <div className="f4s-axis" aria-hidden="true">
        {[1, 8, 15, 22, 29].filter((d) => d <= n).map((d) => <span key={d} style={{ '--l': (d - 0.5) / n }}>{d}</span>)}
      </div>
      <ul className="f4s-lane-list">
        {joined.map((p) => {
          const rows = c.availability.filter((a) => a.user_id === p.userId)
            .map((a) => ({ a: Math.max(dayNumber(a.start_date), m0), b: Math.min(dayNumber(a.end_date), m1), s: a.start_date, e: a.end_date }))
            .filter((r) => r.a <= r.b);
          const said = rows.length
            ? rows.map((r) => fmtShort(r.s, r.e, lang, t('friends.dateJoin'))).join(', ')
            : t('f4.noDatesYet');
          return (
            <li key={p.userId} className="f4s-lane">
              <Face id={p.userId} me={me} name={p.name} emoji={p.emoji} size="s" />
              <span className="sr-only">{`${p.userId === me ? t('tg.you') : firstName(p.name)}: ${said}`}</span>
              <span className="f4s-lane-track" aria-hidden="true">
                {rows.map((r) => {
                  const lo = lit ? Math.max(r.a, w0) : null;
                  const hi = lit ? Math.min(r.b, w1) : null;
                  return (
                    <React.Fragment key={`${r.a}:${r.b}`}>
                      <i className="f4s-lane-bar" style={{ '--l': at(r.a), '--w': (r.b - r.a + 1) / n }} />
                      {lit && lo <= hi && <i className="f4s-lane-bar is-best" style={{ '--l': at(lo), '--w': (hi - lo + 1) / n }} />}
                    </React.Fragment>
                  );
                })}
              </span>
            </li>
          );
        })}
        {others.map((p) => (
          <li key={p.userId} className="f4s-lane is-out">
            <Face id={p.userId} me={me} name={p.name} emoji={p.emoji} size="s" />
            <span className="sr-only">{`${firstName(p.name)}: ${t('fr.whoAsked')}`}</span>
            <span className="f4s-lane-track" aria-hidden="true" />
          </li>
        ))}
      </ul>
      {lit && <span className="sr-only">{`${t('fr.bestDays')}: ${dayLabel(win.start)}`}</span>}
    </div>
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

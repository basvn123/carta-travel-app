import React, { useMemo, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { StrokeText } from '../../planner/flow/PlanStage.jsx';
import { dayCounts, dayNumber } from '../../lib/circles/window.js';
import { togetherActions } from '../useTogether.js';
import { fmtShort, firstName, dateLocale } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { useSend } from '../ui/MiniButton.jsx';

/**
 * Step 2 of a circle, When (K1, reel tabs v2, checkpoint E,
 * `friends-circle-2-when.png`): the best window as the large answer, the
 * month with each day tinted by how many are free and the best window as
 * one joined terracotta shape, then ONE row for that window with who can go
 * and "n of m can go"; a tap on it shows each person's days as ribbons.
 * "Edit my days" is the go pill: the month becomes a picker (first day, last
 * day), the ranges list with a remove each, Save with its states, Clear.
 *
 * Not drawn (owner NO): the ranked list of windows, who cannot, "Free of
 * your own trips", "None of these work for me". "Cheapest days to fly" is
 * left out: When comes before Where, so no place is fixed to price a day
 * against (see the progress log).
 */
const tint = (n, total) => {
  if (!n || !total) return 0;
  const r = n / total;
  return r >= 0.75 ? 2 : r >= 0.5 ? 1 : 0;
};
function monthOf(iso) { return iso ? iso.slice(0, 7) : new Date().toISOString().slice(0, 7); }
function addMonth(ym, k) {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + k, 1));
  return d.toISOString().slice(0, 7);
}

export function StepWhen({ c, ids, win, me }) {
  const { t, lang } = useI18n();
  const j = t('friends.dateJoin');
  const first = win?.start || c.availability.map((a) => a.start_date).sort()[0] || null;
  const [ym, setYm] = useState(() => monthOf(first));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState([]);
  const [draftStart, setDraftStart] = useState('');
  const [lanes, setLanes] = useState(false);
  const [state, run, reset] = useSend();
  const counts = useMemo(() => dayCounts(c.availability, ids), [c.availability, ids]);
  const total = ids.length;
  const y = Number(ym.slice(0, 4)); const m = Number(ym.slice(5, 7));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const monthLabel = new Intl.DateTimeFormat(dateLocale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 15)));
  const dayLabel = (iso) => new Intl.DateTimeFormat(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
  const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2027, 1, 1 + i))).slice(0, 2));
  const w0 = win ? dayNumber(win.start) : null;
  const w1 = win ? dayNumber(win.end) : null;
  const joined = c.members.filter((m2) => ids.includes(m2.userId));
  const covers = (uid) => win && c.availability.some((a) => a.user_id === uid && a.start_date <= win.start && a.end_date >= win.end);
  const can = joined.filter((p) => covers(p.userId));
  const inDraft = (iso) => draft.some((r) => r.start <= iso && r.end >= iso);

  const pickDay = (iso) => {
    if (state) reset();
    if (!draftStart) { setDraftStart(iso); return; }
    const [a, b] = draftStart <= iso ? [draftStart, iso] : [iso, draftStart];
    setDraft((cur) => [...cur, { start: a, end: b }].slice(0, 20));
    setDraftStart('');
  };
  const startEdit = () => {
    setDraft(c.availability.filter((a) => a.user_id === me).map((a) => ({ start: a.start_date, end: a.end_date })));
    setDraftStart('');
    reset();
    setEditing(true);
  };
  const save = async () => {
    if (await run(() => togetherActions.setCircleDays(c.id, draft))) { setEditing(false); setDraftStart(''); }
  };

  const cells = [];
  const shapes = [];
  for (let d = 1; d <= days; d += 1) {
    const iso = `${ym}-${String(d).padStart(2, '0')}`;
    const n = counts.get(iso) || 0;
    const slot = lead + d - 1;
    const pos = { gridRow: Math.floor(slot / 7) + 2, gridColumn: (slot % 7) + 1 };
    const dn = dayNumber(iso);
    const inWin = !editing && win && dn >= w0 && dn <= w1;
    const cls = ['fr-day', `t${editing ? 0 : tint(n, total)}`, inWin && 'is-win',
      editing && inDraft(iso) && 'is-mine', editing && draftStart === iso && 'is-start'].filter(Boolean).join(' ');
    const label = t('vr.dayLabel', { date: dayLabel(iso), n, total });
    cells.push(editing
      ? <Pressable key={iso} className={cls} style={pos} haptic="tick" aria-pressed={inDraft(iso)} aria-label={label} onClick={() => pickDay(iso)}>{d}</Pressable>
      : <span key={iso} className={cls} style={pos} role="img" aria-label={label}>{d}</span>);
  }
  if (win && !editing) {
    // The best window as one joined shape, a piece a week row, in this month.
    const m0 = dayNumber(`${ym}-01`); const m1 = dayNumber(`${ym}-${String(days).padStart(2, '0')}`);
    let a = Math.max(w0, m0);
    const b = Math.min(w1, m1);
    while (a <= b) {
      const slot = lead + (a - m0);
      const end = Math.min(b, a + (6 - (slot % 7)));
      const k = [a === w0 && 'is-a', end === w1 && 'is-b'].filter(Boolean).join(' ');
      shapes.push(<span key={a} className={`fr-win-shape ${k}`} aria-hidden="true"
        style={{ gridRow: Math.floor(slot / 7) + 2, gridColumn: `${(slot % 7) + 1} / ${(slot % 7) + 2 + (end - a)}` }} />);
      a = end + 1;
    }
  }
  const winText = win ? fmtShort(win.start, win.end, lang, j) : '';
  const nights = win ? t(win.nights === 1 ? 'fr.night1' : 'tg.nightsN', { n: win.nights }) : '';

  return (
    <>
      <h2 className="fr-when-h">
        {win ? <DaysStroke text={winText} /> : t('fr.noWindow')}
      </h2>
      <div className="fr-cal">
        <div className="fr-cal-h">
          <Pressable className="fr-disc fr-disc-q" haptic="tick" aria-label={t('vr.prevMonth')} onClick={() => setYm((v) => addMonth(v, -1))}><HouseIcon.prev size={18} /></Pressable>
          <b className="fr-cal-m">{monthLabel}</b>
          <Pressable className="fr-disc fr-disc-q" haptic="tick" aria-label={t('vr.nextMonth')} onClick={() => setYm((v) => addMonth(v, 1))}><HouseIcon.next size={18} /></Pressable>
        </div>
        <div className={`fr-cal-g${lead + days > 35 ? ' is-tall' : ''}`} key={ym}>
          {wd.map((w, i) => <span key={i} className="fr-wd" aria-hidden="true" style={{ gridRow: 1, gridColumn: i + 1 }}>{w}</span>)}
          {shapes}
          {cells}
        </div>
      </div>

      {editing ? (
        <div className="fr-mydays">
          <p className="fr-youin" role="status">{draftStart ? t('vr.pickEnd') : t('vr.pickStart')}</p>
          {draft.length > 0 && (
            <ul className="fr-ranges">
              {draft.map((r, i) => (
                <li key={`${r.start}:${r.end}`}>
                  <span className="num">{fmtShort(r.start, r.end, lang, j)}</span>
                  <Pressable className="fr-disc fr-disc-q" haptic="tick" aria-label={`${t('tg2.remove')}, ${fmtShort(r.start, r.end, lang, j)}`}
                    onClick={() => { if (state) reset(); setDraft(draft.filter((_, k) => k !== i)); }}><HouseIcon.close size={16} /></Pressable>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : win && (
        <section className="fr-best" aria-labelledby="fr-best-h">
          <h3 className="fr-fsect-h" id="fr-best-h">{t('fr.bestDays')}</h3>
          <Pressable className="fr-win" haptic="tick" aria-expanded={lanes} onClick={() => setLanes((v) => !v)}>
            <span className="fr-win-tx">
              <b className="num">{winText}</b>
              <small>{nights}, {win.count === win.total ? t('vr.everyone') : t('vr.nOfCan', { n: win.count, total: win.total })}</small>
            </span>
            <span className="fr-win-faces" aria-hidden="true">
              {can.map((p) => <Face key={p.userId} id={p.userId} me={me} name={p.name} emoji={p.emoji} size="s" />)}
            </span>
          </Pressable>
          {lanes && <Lanes c={c} joined={joined} me={me} />}
        </section>
      )}

      <div className="fr-circle-foot">
        {editing ? (
          <>
            <Button variant="primary" go block haptic="confirm" loading={state === 'working'} state={state === 'failed' ? 'failed' : null} onClick={save}>
              {state === 'failed' ? t('fr.tryAgain') : t('tg.save')}
            </Button>
            {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
            <Pressable className="fr-quiet-btn" haptic="tick" onClick={() => { if (state) reset(); setDraft([]); setDraftStart(''); }}>{t('vr.clearDays')}</Pressable>
          </>
        ) : (
          <Button variant="primary" go block haptic="tick" iconEnd={<HouseIcon.whenDates size={22} />} onClick={startEdit}>{t('fr.editMyDays')}</Button>
        )}
      </div>
    </>
  );
}

/** The answer with the stroke under its days ("15 to 18" of "15 to 18 September", friends-circle-2-when.png);
 *  a range that does not start that way (two months, two years) keeps the stroke under its last word. */
function DaysStroke({ text }) {
  const m = /^(\d+\.?\s+\S+\s+\d+\.?)(\s.+)$/.exec(text);
  if (!m) return <StrokeText text={text} />;
  return (
    <>
      <span className="pf-stroke">
        {m[1]}
        <svg viewBox="0 0 120 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path pathLength="1" d="M3 10 C 30 4, 70 3, 117 8" />
        </svg>
      </span>
      {m[2]}
    </>
  );
}

/** Each person's free days as ribbons over the same span. */
function Lanes({ c, joined, me }) {
  const all = c.availability.filter((a) => joined.some((p) => p.userId === a.user_id));
  if (!all.length) return null;
  const a0 = Math.min(...all.map((a) => dayNumber(a.start_date)));
  const b0 = Math.max(...all.map((a) => dayNumber(a.end_date)));
  const n = Math.max(1, b0 - a0 + 1);
  return (
    <ul className="fr-lanes">
      {joined.map((p) => (
        <li key={p.userId}>
          <Face id={p.userId} me={me} name={p.name} emoji={p.emoji} size="xs" />
          <span className="sr-only">{firstName(p.name)}</span>
          <span className="fr-lane">
            {all.filter((a) => a.user_id === p.userId).map((a) => (
              <i key={a.id || a.start_date} className={`fr-rib-bar ${p.userId === me ? 'fr-tone-you' : ''}`}
                style={{ '--l': (dayNumber(a.start_date) - a0) / n, '--w': (dayNumber(a.end_date) - dayNumber(a.start_date) + 1) / n }} />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

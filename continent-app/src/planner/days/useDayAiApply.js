import { splitAiPlan } from '../aiDayPlan.js';
import { persistAssignments, persistPrefs, loadAssignments, loadPrefs } from '../dayPlanStore.js';
import { useEffect } from 'react';
import { DAY_STYLES } from '../dayDraft.js';
import { layDraft, stillThere } from './layDraft.js';

export function useDayAiApply({
  activities, aiGroupSize, aiKey, applyDraft, autoBusy, autoQueue, dayIdx, days,
  entitlement, liveRef, plan, runAi, setAiOpen, setAssignments, setAutoQueue, setDayIdx,
  setOverview, setPrefs, setRouteMode, setStopIdx, stop, stopIdx, stops,
}) {
  // "Put it on the map": catalogue stops become the day's assignments in the
  // AI's optimized order (numbered pins + OSRM walking route redraw on their
  // own), discoveries become spark pins, and the schedule card is kept in
  // prefs. Route mode flips to manual so the AI's deliberate chronology
  // (indoor stops in the hot hours) is not instantly reshuffled.
  // T899: the chat stays open beside the day on a desktop after Add.
  // `items` is the list the answer was asked against (runAi's full list).
  // `before` is the plan as it was when the bot was asked: with it, what the traveller did to the
  // plan during the wait stays (layDraft). "Add to Day n" has none, it replaces the day and has Undo.
  // Returns how many places of the answer went on the day.
  const applyAiResult = (result, { keepOpen = false, items = null, before = null } = {}) => {
    const { orderedIdx } = splitAiPlan(result, items || activities.items);
    // The days and answers as they are now: the queue waits up to minutes for the bot.
    const { assignments, prefs } = liveRef.current;
    if (!stillThere(liveRef.current, { planId: plan?.id, stop, stopIdx, dayIdx })) return 0;
    const next = before
      ? layDraft({ now: assignments, before, stopIdx, lists: [[dayIdx, orderedIdx]] })
      : { ...assignments, [stopIdx]: { ...(assignments[stopIdx] || {}), [dayIdx]: orderedIdx } };
    const placed = orderedIdx.filter((i) => next[stopIdx][dayIdx].includes(i)).length;
    // Every place of the answer went to another day by hand meanwhile: there is no answer left to show.
    if (orderedIdx.length && !placed) return 0;
    if (orderedIdx.length) {
      setAssignments(next);
      persistAssignments(plan?.id, next);
    }
    setRouteMode('manual');
    const saved = {
      ...(prefs || {}),
      routeMode: 'manual',
      aiPlans: {
        ...(prefs?.aiPlans || {}),
        [aiKey]: {
          summary: result.summary || '',
          stops: result.stops || [],
          totals: result.totals || null,
          meta: result.meta || null,
          appliedAt: Date.now(),
        },
      },
    };
    setPrefs(saved);
    persistPrefs(plan?.id, saved);
    if (!keepOpen) setAiOpen(false);
    return placed;
  };

  // T823: the queue that plans every day. It moves the planner to each day
  // in turn (so the day's own closures, places and stay are the ones used),
  // asks the bot through the same runAi the form uses, puts the answer on
  // the map with applyAiResult, and goes on. A day that already has places
  // is left as it is. A failure stops the queue and says how far it got.
  useEffect(() => {
    if (!autoQueue) return;
    if (autoQueue.phase === 'init') {
      if (!stops.length) return;
      const have = loadAssignments(autoQueue.planKey) || {};
      const list = [];
      stops.forEach((st, si) => {
        for (let di = 0; di < st.nights; di++) {
          if (!(have?.[si]?.[di]?.length > 0)) list.push([si, di]);
        }
      });
      // K1 step D, stage 6: the run shows on the days overview, each row
      // filling in as its day is planned (no jump to a day page).
      setOverview(true);
      setAutoQueue((q) => ({ ...q, phase: list.length ? 'run' : 'done', list, total: stops.reduce((n, st) => n + st.nights, 0) }));
      return;
    }
    if (autoQueue.phase !== 'run' || autoBusy.current) return;
    // The queue was asked for one plan; the empty days of a plan opened since are not its to fill.
    if (plan?.id && String(autoQueue.planKey) !== String(plan.id)) { setAutoQueue(null); return; }
    const target = autoQueue.list[autoQueue.i];
    if (!target) { setAutoQueue((q) => ({ ...q, phase: 'done' })); setOverview(true); return; }
    const [si, di] = target;
    // Filled by hand while the queue was on the days before it.
    if (liveRef.current.assignments?.[si]?.[di]?.length) { setAutoQueue((q) => (q ? { ...q, i: autoQueue.i + 1 } : q)); return; }
    if (stopIdx !== si || dayIdx !== di) {
      if (stopIdx !== si) setStopIdx(si);
      if (dayIdx !== di) setDayIdx(di);
      return;
    }
    if (!stop?.dest) return;
    autoBusy.current = true;
    const p = autoQueue.preset || {};
    const before = liveRef.current.assignments;
    (async () => {
      let res;
      try {
        res = await runAi({
          // T851: the day's own pace (Days tab) before the trip's preset.
          vibe: p.vibe || 'mix', pace: (loadPrefs(autoQueue.planKey) || {}).dayPace?.[`${si}-${di}`] || p.pace || 'balanced', avoidHills: !!p.avoidHills, freeText: p.freeText || '',
          // T896: Plan your days' Keep in mind (events, short walks) reach every day.
          date: days[di] || null, groupSize: aiGroupSize(), wantEvents: !!p.wantEvents,
        });
      } catch {
        res = { ok: false, code: 'network' };
      }
      autoBusy.current = false;
      entitlement?.refresh?.();
      // K1 stage 7 fix: the first day of a town started on the render that
      // still held the town's placeholder list (no coordinates), so the
      // answer matched no place, the day stayed empty and the bar still
      // counted it as planned. The answer is now put on the map against the
      // list it was asked with, and a day that got no place is not counted.
      const placed = res.ok ? applyAiResult(res.plan, { items: res.items, before }) : 0;
      setAutoQueue((q) => {
        if (!q || q.phase !== 'run') return q;
        if (res.ok && placed > 0) return { ...q, i: q.i + 1, planned: q.planned + 1 };
        // Too few places in one town is that day's matter, not the trip's.
        if (res.ok || res.code === 'too_few') return { ...q, i: q.i + 1, skipped: (q.skipped || 0) + 1 };
        return { ...q, phase: 'fail', code: res.code || 'ai_error' };
      });
    })();
  }, [autoQueue, stops, stopIdx, dayIdx, stop]); // eslint-disable-line react-hooks/exhaustive-deps -- runAi and applyAiResult are rebuilt every render; the queue reads them on the render that lands on its day

  // Every AI failure path lands here: the deterministic built-in draft, fed
  // with the same answers, so the button always ends in a planned day.
  const fallbackAi = (answers) => {
    setAiOpen(false);
    const style = DAY_STYLES.find((s) => s.key === answers.vibe) || DAY_STYLES[4];
    applyDraft({
      scope: 'day',
      style: style.key,
      interests: style.interests,
      dayLen: 'full',
      walk: answers.avoidHills ? 'light' : 'moderate',
      fill: answers.pace === 'relaxed' ? 'light' : answers.pace === 'packed' ? 'packed' : 'balanced',
      visit: answers.pace === 'relaxed' ? 'deep' : answers.pace === 'packed' ? 'quick' : 'standard',
      areaKey: 'all',
      areaIdx: null,
    });
  };
  return { applyAiResult, fallbackAi };
}

/**
 * What this device sends of the traveller's settings (J-10, I5, migration 089).
 *
 * The whole blob used to go up on every change, so a laptop left open for a week put its week-old party, filters and
 * language back over what the phone had changed since, by touching one setting. Now only what changed here goes: the
 * account is read first and each changed key is merged with it (settingsMerge.js), `choices`, the lists and the styles by
 * part. Where both devices changed the same part the newer change stays: the account answers when each part last changed
 * and what time it is there, and this device knows how long ago its own change was, so no clock is compared with another.
 *
 * Known limit: the times are of the parts directly under a key. All taste answers share the time of `taste`, all travel
 * styles that of `travel_styles`, so a newer answer still loses when the other device gave another one after it.
 *
 * On a project without 089 the merged keys are written into the account's own blob. There is no age there, so the same
 * part changed on both sides goes to whoever sends last.
 *
 * A push that failed is kept as it was, with its time, and goes first the next time. The age is one per key, so sent
 * together with a later change of the dates, a party picked on a train two hours ago passed for the newest one.
 *
 * Pure but for what it is given:
 *   merge(changes, userId)  -> { settings, key_times, part_times, now } as they now stand; an empty list only reads
 *   read(userId)            -> the account's settings, or null
 *   save(userId, settings)
 *   clock()                 this device's own time, in ms
 */
import { always, isByPart, mergeSetting, same, textOf, withoutTakenBack } from './settingsMerge.js';

const NO_FUNCTION = ['PGRST202', '42883'];
// Too large or not a setting (migration 089): the same push fails every time, so it must not hold up the later ones.
const REFUSED = ['54000', '22023'];
// Another device can write between the read and the merge; then the key is merged again with what it left.
const ROUNDS = 3;
// A long day offline: past this many the oldest is left to the next one, which holds its changes with a later time.
const KEPT_MAX = 20;

const ms = (time) => new Date(time).getTime();

export function settingsPush({ merge, read, save, clock = Date.now }) {
  let base = {}; // key -> the value both sides had
  let since = new Map(); // key -> { at, json }: which change is waiting, and when it was made here
  let merges = true;
  let visit = 0; // a push that belongs to an earlier sign-in must not touch this one's base
  let queue = Promise.resolve();
  let kept = []; // the pushes that failed on this visit, oldest first: { settings, made }

  const changed = (settings) => Object.entries(settings).filter(([k, v]) => v !== undefined && !same(v, base[k]));

  /** The account's answer, and what its clock is ahead of this device's. */
  async function call(changes, userId) {
    const asked = clock();
    const there = await merge(changes, userId);
    return { ...there, ahead: ms(there.now) - asked };
  }

  async function account(userId) {
    if (merges) {
      try {
        return await call([], userId);
      } catch (err) {
        if (!NO_FUNCTION.includes(err?.code)) throw err;
        merges = false;
      }
    }
    return { settings: await read(userId) };
  }

  /** Is the change made here at `at` newer than the account's own of the same part? On a tie the account's stays. */
  const newerThan = (there, key, at) => (part) => {
    const theirs = there.part_times[key]?.[part] ?? there.key_times[key];
    return theirs === undefined || at + there.ahead > ms(theirs);
  };

  /** Writes the plan's results; answers the account as it stands after it. */
  async function write(userId, plan, there, made) {
    if (!merges) {
      const settings = { ...there?.settings, ...Object.fromEntries(plan.map(({ key, result }) => [key, result])) };
      await save(userId, settings);
      return { settings };
    }
    return call(plan.map(({ key, result }) => ({
      key,
      value: result,
      age_ms: Math.max(0, clock() - made.get(key)),
      // The copy this was merged with: when another device wrote in between, the account keeps that and answers it.
      seen_at: there.key_times[key] ?? null,
    })), userId);
  }

  /** One push, after the ones that failed before it. */
  async function run(mine, userId, push) {
    if (mine !== visit) return 0;
    kept = [...kept, push].slice(-KEPT_MAX);
    let done = 0;
    while (kept.length && mine === visit) {
      const [first] = kept;
      const settings = first === push ? push.settings : withoutTakenBack(first.settings, push.settings, base);
      let refusal = null;
      try {
        done += await send(mine, userId, settings, first.made);
      } catch (err) {
        if (!REFUSED.includes(err?.code)) throw err;
        refusal = err;
      }
      if (mine === visit) kept = kept.slice(1);
      if (refusal && first === push) throw refusal;
    }
    return done;
  }

  async function send(mine, userId, settings, made) {
    let todo = changed(settings);
    if (!todo.length) return 0;
    let done = 0;
    let there = await account(userId);
    for (let round = 0; todo.length && round < ROUNDS && mine === visit; round += 1) {
      const plan = todo.map(([key, value]) => {
        const theirs = there?.settings?.[key];
        const result = mergeSetting(key, base[key], value, theirs, merges ? newerThan(there, key, made.get(key)) : always);
        const news = !same(result, theirs);
        return { key, value, result, news, lost: !news && !isByPart(key) && !same(value, theirs) };
      });
      const news = plan.filter((x) => x.news);
      if (news.length) there = await write(userId, news, there, made);
      if (mine !== visit) return 0;
      todo = [];
      for (const { key, value, result, lost, news: sent } of plan) {
        if (lost) {
          // The account's value is newer. Not in sync, so going back to the old value here counts as a change again.
          delete base[key];
        } else if (!sent || same(there?.settings?.[key], result)) {
          base[key] = value;
          // A newer change made while this one was under way keeps waiting, with its own age.
          if (since.get(key)?.json === textOf(value)) since.delete(key);
          done += 1;
        } else {
          todo.push([key, value]);
        }
      }
    }
    return done;
  }

  return {
    /** What is in sync now: the account's own settings after a pull, or this device's when nothing was pulled. */
    start(settings) {
      visit += 1;
      base = { ...settings };
      since = new Map();
      kept = [];
    },
    /**
     * Send what changed since; answers how many keys are in sync now. A failed call keeps its changes, and their age,
     * for the next one. One push at a time: two at once were judged by each other's age, and the newest was lost.
     */
    push(userId, settings) {
      const at = clock();
      const now = new Map(changed(settings));
      for (const k of [...since.keys()]) if (!now.has(k)) since.delete(k);
      for (const [k, v] of now) if (since.get(k)?.json !== textOf(v)) since.set(k, { at, json: textOf(v) });
      const mine = visit;
      const made = new Map(Object.keys(settings).map((k) => [k, since.get(k)?.at ?? at]));
      const next = queue.catch(() => {}).then(() => run(mine, userId, { settings, made }));
      queue = next;
      return next;
    },
  };
}

/**
 * What this device sends of the traveller's settings (J-10, I5, migration 089).
 *
 * The whole blob used to go up on every change, so a laptop left open for a week put its week-old party, filters and
 * language back over what the phone had changed since, by touching one setting. Now only what changed here goes: the
 * account is read first and each changed key is merged with it (settingsMerge.js), `choices`, the lists and the styles by
 * part. Where both devices changed the same part the newer change stays, by its age (merge_user_settings).
 *
 * On a project without 089 the merged keys are written into the account's own blob. There is no age there, so the same
 * part changed on both sides goes to whoever sends last.
 *
 * Pure but for what it is given:
 *   merge(changes, userId)  -> { settings, key_times } as they now stand; an empty list only reads
 *   read(userId)            -> the account's settings, or null
 *   save(userId, settings)
 *   clock()                 this device's own time, in ms
 */
import { isByPart, mergeSetting, same, textOf } from './settingsMerge.js';

const NO_FUNCTION = ['PGRST202', '42883'];
// Another device can write between the read and the merge; then the key is merged again with what it left.
const ROUNDS = 3;

export function settingsPush({ merge, read, save, clock = Date.now }) {
  let base = {}; // key -> the value both sides had
  let since = new Map(); // key -> { at, json }: which change is waiting, and when it was made here
  let merges = true;
  let visit = 0; // a push that belongs to an earlier sign-in must not touch this one's base
  let queue = Promise.resolve();

  const changed = (settings) => Object.entries(settings).filter(([k, v]) => v !== undefined && !same(v, base[k]));

  async function account(userId) {
    if (merges) {
      try {
        return await merge([], userId);
      } catch (err) {
        if (!NO_FUNCTION.includes(err?.code)) throw err;
        merges = false;
      }
    }
    return { settings: await read(userId) };
  }

  /** Writes the plan's results; answers the account as it stands after it. */
  async function write(userId, plan, there, made) {
    if (!merges) {
      const settings = { ...there?.settings, ...Object.fromEntries(plan.map(({ key, result }) => [key, result])) };
      await save(userId, settings);
      return { settings };
    }
    return merge(plan.map(({ key, result, clash }) => ({
      key,
      value: result,
      age_ms: Math.max(0, clock() - made.get(key)),
      // Nobody else touched what changed here, so no clock is needed. In a clash the age decides.
      ...(clash ? {} : { seen_at: there?.key_times?.[key] ?? null }),
    })), userId);
  }

  async function run(mine, userId, settings, at) {
    let todo = mine === visit ? changed(settings) : [];
    if (!todo.length) return 0;
    const made = new Map(todo.map(([k, v]) => {
      const waits = since.get(k);
      return [k, waits?.json === textOf(v) ? waits.at : at];
    }));
    const older = new Set(); // keys where the account's own change of the same part is the newer one
    let done = 0;
    let there = await account(userId);
    for (let round = 0; todo.length && round < ROUNDS && mine === visit; round += 1) {
      const plan = todo.map(([key, value]) => {
        const theirs = there?.settings?.[key];
        const full = mergeSetting(key, base[key], value, theirs, true);
        const kept = mergeSetting(key, base[key], value, theirs, false);
        const result = older.has(key) ? kept : full;
        return { key, value, result, clash: !older.has(key) && !same(full, kept), news: !same(result, theirs) };
      });
      const news = plan.filter((x) => x.news);
      if (news.length) there = await write(userId, news, there, made);
      if (mine !== visit) return 0;
      todo = [];
      for (const { key, value, result, clash, news: sent } of plan) {
        if (!sent || same(there?.settings?.[key], result)) {
          base[key] = value;
          // A newer change made while this one was under way keeps waiting, with its own age.
          if (since.get(key)?.json === textOf(value)) since.delete(key);
          done += 1;
        } else if (clash && !isByPart(key)) {
          // The account's value is newer. Not in sync, so going back to the old value here counts as a change again.
          delete base[key];
        } else {
          if (clash) older.add(key);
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
      const next = queue.catch(() => {}).then(() => run(mine, userId, settings, at));
      queue = next;
      return next;
    },
  };
}

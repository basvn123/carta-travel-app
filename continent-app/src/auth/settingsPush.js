/**
 * What this device sends of the traveller's settings (J-10, I5, migration 089).
 *
 * The whole blob used to go up on every change, so a laptop left open for a week put its week-old party, filters and
 * language back over what the phone had changed since, by touching one setting. Now only the keys changed here go, each
 * with how long ago it changed, and the account decides (merge_user_settings). On a project without 089 the blob goes
 * up whole, as before.
 *
 * Pure but for the two calls it is given: merge(changes) and save(userId, settings).
 */
const NO_FUNCTION = ['PGRST202', '42883'];
const text = (v) => JSON.stringify(v);

export function settingsPush({ merge, save }) {
  let base = new Map(); // key -> the value both sides had, as text
  let since = new Map(); // key -> when it was first seen changed here
  let merges = true;
  return {
    /** What is in sync now: the account's own settings after a pull, or this device's when nothing was pulled. */
    start(settings) {
      base = new Map(Object.entries(settings || {}).map(([k, v]) => [k, text(v)]));
      since = new Map();
    },
    /** Send what changed since. A failed call keeps its changes, and their age, for the next one. */
    async push(userId, settings, now = Date.now()) {
      const sent = Object.entries(settings).filter(([k, v]) => v !== undefined && text(v) !== base.get(k)).map(([k, v]) => [k, v, text(v)]);
      for (const k of since.keys()) if (!sent.some(([x]) => x === k)) since.delete(k);
      if (!sent.length) return 0;
      for (const [k] of sent) if (!since.has(k)) since.set(k, now);
      if (merges) {
        try {
          await merge(sent.map(([key, value]) => ({ key, value, age_ms: Math.max(0, now - since.get(key)) })));
        } catch (err) {
          if (!NO_FUNCTION.includes(err?.code)) throw err;
          merges = false;
        }
      }
      if (!merges) await save(userId, settings);
      for (const [k, , json] of sent) { base.set(k, json); since.delete(k); }
      return sent.length;
    },
  };
}

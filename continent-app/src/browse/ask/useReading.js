import React from 'react';
import { loadFields, namesToLookUp, readFields, sameReading, unsure } from '../../lib/ask/fields.js';
import { loadAreas, loadTownsFor } from '../../lib/search/gazetteer.js';
import { isOptedIn } from '../../lib/ask/onDevice.js';
import { countReading } from '../../lib/ai/quality.js';
import { flag } from '../../lib/flags.js';

/**
 * A second reading for a question the rules are unsure of (ROADMAP E1, E7;
 * flag `ask-read`). A small model fills closed fields, code checks them and
 * makes the reading (lib/ask/fields.js). Every failure ends in the rules.
 *
 *   old      the rules' reading, and nothing is sent
 *   new      an unsure question waits for its fields, READ_MS at most
 *   shadow   the rules' reading is shown; whether the fields would have read
 *            it otherwise is counted, nothing else
 *
 * The fields are kept with the turn, so a chat opened again reads the same way
 * without asking twice.
 */

/** As long as the gazetteer and the search may take: past that the rules answer. */
export const READ_MS = 2500;

/** The question as fields.js wants it. */
const asked = (turn, lang) => ({ q: turn.q, lang, ref: turn.ref || null, on: turn.on || null, base: turn.base || [] });

/** Whether this turn may and should be sent. A traveller who chose the model on their own device sends no question. */
export function asksModel(turn, rules, { lang, mode = flag('ask-read'), private: own = isOptedIn() }) {
  return mode !== 'old' && !own && !!rules && !rules.lookUp && turn.fields === undefined && unsure(rules, asked(turn, lang));
}

/** The names only the gazetteer has, for one set of fields. */
async function gazFor(fields, vocab) {
  const names = namesToLookUp(fields, { vocab });
  if (!names.length) return null;
  const [areas, ...towns] = await Promise.all([loadAreas(), ...names.map(loadTownsFor)]);
  return { areas, towns: [...new Set(towns.flat())] };
}

/** One reading from the fields of a turn: { fields, read }, both null when there is nothing to use. */
export async function secondReading(turn, rules, { vocab, lang, rows, signal, load = loadFields, look = gazFor }) {
  const ctx = asked(turn, lang);
  const fields = turn.fields === undefined ? await load(ctx, { signal }) : turn.fields;
  if (!fields) return { fields: null, read: null };
  const gaz = await look(fields, vocab);
  return { fields, read: readFields(rules, fields, { ...ctx, now: new Date(turn.at), vocab, rows, gaz }) };
}

const NONE = { fields: null, read: null };

/** The reading a turn is answered from: undefined while the fields are awaited. */
export function useReading(turn, rules, { vocab, lang, rows, onKeep }) {
  const mode = flag('ask-read');
  const [got, setGot] = React.useState({ id: '', read: null });
  const run = !!rules && (asksModel(turn, rules, { lang, mode }) || (mode === 'new' && !!turn.fields));
  React.useEffect(() => {
    // Asked once: the kept fields come back as a changed turn while this one is answered.
    if (!run || got.id === turn.id) return undefined;
    let live = true;
    const ctl = new AbortController();
    let timer = 0;
    const late = new Promise((ok) => { timer = setTimeout(() => { ctl.abort(); ok(NONE); }, READ_MS); });
    Promise.race([secondReading(turn, rules, { vocab, lang, rows, signal: ctl.signal }).catch(() => NONE), late]).then(({ fields, read }) => {
      clearTimeout(timer);
      if (!live) return;
      if (turn.fields === undefined) {
        countReading(!read ? 'read_none' : sameReading(rules, read) ? 'read_same' : 'read_other');
        if (mode === 'new') onKeep?.(turn.id, { fields });
      }
      setGot({ id: turn.id, read });
    });
    return () => { live = false; clearTimeout(timer); ctl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a turn's question never changes, and `run` holds what its reading hangs on
  }, [run, turn.id, rules]);
  if (mode !== 'new') return rules;
  if (got.id === turn.id) return got.read || rules;
  return run ? undefined : rules;
}

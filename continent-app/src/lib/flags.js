/**
 * Engine flags (G7, ROADMAP G4): which path each logic engine runs, so a wave
 * can ship its engine beside the old code and flip it per engine.
 *
 *   flag('E6')   'old' | 'new' | 'shadow'
 *   isOn('E6')   true only for 'new'; 'shadow' still serves the old answer
 *   inShadow('E6')   true when the caller should compute both and log the diff
 *
 * The values come from config/flags.json and nowhere else: no address
 * parameter, no storage key, so a traveller cannot flip an engine. An engine
 * that is not in the file, or a value that is not one of the three, throws,
 * so a typo fails at the call and not as a silent "old".
 *
 * `switches` in the same file are single lines of a screen with a key of their
 * own ('day-home'), read the same way, so one can go on without its engine.
 */
import FLAGS from '../../config/flags.json' with { type: 'json' };

export const ENGINES = Object.freeze(Object.keys(FLAGS.engines));
/** The same switch for work that is no logic engine: 'ask-read' (ROADMAP E1). */
export const FEATURES = Object.freeze(Object.keys(FLAGS.features));
export const MODES = Object.freeze(['old', 'new', 'shadow']);

const VALUES = { ...FLAGS.engines, ...FLAGS.features, ...FLAGS.switches };
for (const [engine, mode] of Object.entries(VALUES)) {
  if (!MODES.includes(mode)) throw new Error(`config/flags.json: ${engine} is "${mode}", want one of ${MODES.join(', ')}`);
}

// Set only by withFlags, for tests and the eval harness, which run the old and
// the new path of one engine in one process. Not reachable from the address,
// storage or any component.
let override = null;

export function flag(engine) {
  const mode = override?.[engine] ?? VALUES[engine];
  if (!mode) throw new Error(`engine "${engine}" is not in config/flags.json`);
  if (!MODES.includes(mode)) throw new Error(`flag ${engine}: "${mode}" is not one of ${MODES.join(', ')}`);
  return mode;
}

/** Run `fn` with some engines forced, then put the file's values back. An async `fn` keeps them
 *  until it settles, so await it: without that a path that waits ran half of it on the old flags. */
export function withFlags(forced, fn) {
  const was = override;
  const back = () => { override = was; };
  override = { ...(was || {}), ...forced };
  let out;
  try { out = fn(); } catch (e) { back(); throw e; }
  if (typeof out?.then === 'function') return out.finally(back);
  back();
  return out;
}

export const isOn = (engine) => flag(engine) === 'new';
export const inShadow = (engine) => flag(engine) === 'shadow';

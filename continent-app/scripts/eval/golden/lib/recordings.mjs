/*
 * Recordings of the Gemini features (golden-labels program, wave 6, audit row t1).
 *
 * A recording is one file of answers the project's own functions (plan-day, parse-booking,
 * suggest-city) gave on a fixed set of requests, written once per prompt version by the owner:
 *
 *   evals/golden/recordings/<feature>/<prompt-id>@<version>-<prompt-sha12>/<date>.json
 *   { "_meta": { ... }, "answers": { "<case id>": ... } }
 *
 * The folder name carries the prompt it was recorded on. Replay never trusts the folder name: it
 * reads `_meta` (prompt_id, prompt_version, prompt_sha256) and compares it with
 * prompts/registry.json. A recording for an older prompt is stale.
 *
 * This file is the shared part: the three features, the current prompt, the paths, listing and
 * matching. No model, no network.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REPO } from '../../lib/results.mjs';
import { goldenDir } from './rows.mjs';

export const FORMAT = 'viantra-recording/1';
export const FEATURES = ['plan-day', 'parse-booking', 'suggest-city'];
/** Each feature's prompt id in prompts/registry.json is its own name. */
export const promptId = (feature) => feature;
export const FIXTURE_PROVIDER = 'fixture';
/**
 * The other registry prompts a feature sends to the model besides its own. All three send the shared
 * system rules (`systemRules(nonce)` of _shared/aiGuard.mjs is the registry's security-rules); plan-day's
 * prompt also pulls the traveller's style lines (`aiStyleLines` of _shared/aiStyle.mjs is travel-style).
 * A bump of one of these changes the model input, so it makes every recording that lists it stale.
 */
export const DEPENDS = {
  'plan-day': ['security-rules', 'travel-style'],
  'parse-booking': ['security-rules'],
  'suggest-city': ['security-rules'],
};

export const defaultRegistryPath = () => join(REPO, 'prompts', 'registry.json');

/** Where recordings live: CARTA_GOLDEN_RECORDINGS (the fixture, or a temp copy), else evals/golden/recordings. */
export function recordingsRoot() {
  return process.env.CARTA_GOLDEN_RECORDINGS ? resolve(process.env.CARTA_GOLDEN_RECORDINGS) : join(goldenDir(), 'recordings');
}

/**
 * The registry that says what "current" is: an explicit path, else the registry.json of a fixture
 * folder (never the committed folder: a stray file there must not redefine "current"), else
 * prompts/registry.json.
 */
export function registryFor(root = recordingsRoot(), explicit = null) {
  if (explicit) return explicit;
  const own = join(root, 'registry.json');
  return isFixtureRoot(root) && existsSync(own) ? own : defaultRegistryPath();
}

/**
 * The current prompt of a feature from the registry: { id, version, sha256, sha12, file, deps }, or null
 * when unlisted. deps is { <prompt id>: { version, sha256 } } for DEPENDS[feature]; a dependency the
 * registry does not list is { version: null, sha256: null }, which no recording matches.
 */
export function currentPrompt(feature, registryPath = defaultRegistryPath()) {
  const reg = JSON.parse(readFileSync(registryPath, 'utf8'));
  const e = reg.prompts?.[promptId(feature)];
  if (!e) return null;
  const deps = {};
  for (const d of DEPENDS[feature] || []) deps[d] = { version: reg.prompts?.[d]?.version ?? null, sha256: reg.prompts?.[d]?.sha256 ?? null };
  return { id: promptId(feature), version: e.version, sha256: e.sha256, sha12: String(e.sha256).slice(0, 12), file: e.file ?? null, deps };
}

/** What differs between a recording's prompts and the current ones, as short phrases; empty when they match. A recording without prompt_deps differs. */
export function mismatches(meta, current) {
  const out = [];
  if (meta.prompt_id !== current.id || meta.prompt_version !== current.version || meta.prompt_sha256 !== current.sha256) out.push(`${current.id} v${meta.prompt_version} ${String(meta.prompt_sha256 || '').slice(0, 12)} is now v${current.version} ${current.sha12}`);
  if (!meta.prompt_deps || typeof meta.prompt_deps !== 'object') out.push('no prompt_deps recorded (a recording made before the shared prompts were tracked)');
  else {
    for (const [id, d] of Object.entries(current.deps || {})) {
      const r = meta.prompt_deps[id];
      if (!r || r.version !== d.version || r.sha256 !== d.sha256 || d.sha256 == null) out.push(`${id} v${r?.version ?? '?'} ${String(r?.sha256 || '').slice(0, 12)} is now v${d.version} ${String(d.sha256 || '').slice(0, 12)}`);
    }
  }
  return out;
}

export const folderName = (p) => `${p.id}@${p.version}-${p.sha12}`;
export const recordingDir = (root, feature, p) => join(root, feature, folderName(p));

/** Every recording file of a feature, newest date first: [{ file, rel, meta, answers }]. A broken file is listed with `error`. */
export function listRecordings(root, feature) {
  const base = join(root, feature);
  if (!existsSync(base)) return [];
  const out = [];
  for (const d of readdirSync(base, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    for (const f of readdirSync(join(base, d.name)).filter((x) => x.endsWith('.json'))) {
      const file = join(base, d.name, f);
      const rel = `${feature}/${d.name}/${f}`;
      try {
        const data = JSON.parse(readFileSync(file, 'utf8'));
        out.push({ file, rel, meta: data._meta || {}, answers: data.answers || {} });
      } catch (e) { out.push({ file, rel, meta: {}, answers: {}, error: String(e.message || e) }); }
    }
  }
  return out.sort((a, b) => String(b.meta.date || '').localeCompare(String(a.meta.date || '')) || (a.rel < b.rel ? 1 : -1));
}

/**
 * The recording for the current prompt of one feature.
 *   status 'missing'  no recording of this feature at all
 *   status 'stale'    recordings exist, none for the current version and sha (a prompt changed without a new recording)
 *   status 'current'  the newest recording whose prompt id, version and sha256 are the current ones
 * A recording is current only when its own prompt and every dependency (DEPENDS) match the registry.
 * Fixture recordings (provider "fixture") count only when the folder is not the real one (allowFixture),
 * so a fixture can never stand in for a real recording.
 */
export function findRecording(root, feature, current, { allowFixture = false } = {}) {
  const all = listRecordings(root, feature);
  const real = all.filter((r) => !r.error && (allowFixture || r.meta.provider !== FIXTURE_PROVIDER));
  const broken = all.filter((r) => r.error);
  const skipped = all.length - real.length - broken.length;
  const match = real.find((r) => !mismatches(r.meta, current).length);
  if (match) return { status: 'current', recording: match, broken, skipped };
  if (real.length) return { status: 'stale', recording: null, newest: real[0], broken, skipped };
  return { status: 'missing', recording: null, broken, skipped };
}

/** True when the recordings folder is not the committed one: a fixture or a temp copy, where provider "fixture" is allowed. */
export const isFixtureRoot = (root) => resolve(root) !== resolve(join(goldenDir(), 'recordings'));

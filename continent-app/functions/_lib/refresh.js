// The four rules of the rolling price refresh, for the plane sweep: which question
// is worth most, how long a price is fresh, how many pages are left today, and what
// the last answers say about the next request.
//
// The Python twin is pipeline/refresh/engine.py. Both read config/refresh.json and
// both must pass tests/fixtures/refresh_vectors.json, so change them together.

const known = (x) => x !== null && x !== undefined;

function median(list) {
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** The value of the last [from, value] step at or below x. */
function step(table, x) {
  let out = table[0][1];
  for (const [from, value] of table) if (x >= from) out = value;
  return out;
}

/** 0 to 1. An unknown signal is left out and the others are weighed up, never guessed. */
export function demand(place, cfg) {
  const [lo, hi] = cfg.rating_range;
  const parts = {
    views: known(place.views)
      ? Math.min(1, Math.log1p(Math.max(0, place.views)) / Math.log1p(cfg.views_full)) : null,
    class: known(place.class) ? cfg.class_score[place.class] : null,
    rating: known(place.rating) ? Math.min(1, Math.max(0, (place.rating - lo) / (hi - lo))) : null,
    near: known(place.days_ahead) ? step(cfg.near_steps, place.days_ahead) : null,
  };
  let sum = 0;
  let weight = 0;
  for (const [name, value] of Object.entries(parts)) {
    if (!known(value)) continue;
    sum += cfg.weights[name] * value;
    weight += cfg.weights[name];
  }
  return weight ? sum / weight : cfg.unknown;
}

/** 0 to 1: 1 when never asked, 0 while the answer is still good. */
export function need(ageDays, limitDays, wasNone, cfg) {
  if (!known(ageDays)) return 1;
  if (wasNone) return ageDays >= cfg.none_days ? 1 : 0;
  const share = ageDays / limitDays;
  return share < cfg.fresh_share ? 0 : Math.min(1, share);
}

/** 0 to 1; 0 for a kind that is measured to win too little. */
export function gain(held, pointsPer1000, cfg) {
  if (!known(pointsPer1000)) return step(cfg.gain_by_n, held);
  if (pointsPer1000 < cfg.stop_below) return 0;
  return step(cfg.gain_by_n, held) * Math.min(1, pointsPer1000 / cfg.points_full);
}

/** What one page of this question is worth; cfg is the whole refresh.json. */
export function value(facts, cfg) {
  return demand(facts, cfg.demand)
    * need(facts.age_days, facts.limit_days, facts.was_none ?? false, cfg.need)
    * gain(facts.held ?? 0, facts.points_per_1000, cfg.gain)
    / facts.pages;
}

/** { days, measured }: the age where the median absolute change of the sampled
 *  [age, change] pairs leaves drift_band; cfg is refresh.json `drift`. */
export function ageLimit(pairs, startDays, cfg) {
  const start = { days: startDays, measured: false };
  if (pairs.length < cfg.drift_min_pairs) return start;
  const points = [];
  for (let i = 0; i + 1 < cfg.age_buckets.length; i += 1) {
    const inside = pairs.filter(([age]) => age >= cfg.age_buckets[i] && age < cfg.age_buckets[i + 1]);
    if (inside.length >= cfg.bucket_min_pairs) {
      points.push([median(inside.map(([age]) => age)), median(inside.map(([, change]) => Math.abs(change)))]);
    }
  }
  if (!points.length) return start;
  let age0 = 0;
  let change0 = 0;
  let days = null;
  for (const [age, change] of points) {
    if (change > cfg.drift_band) {
      days = age0 + ((age - age0) * (cfg.drift_band - change0)) / (change - change0);
      break;
    }
    age0 = age;
    change0 = change;
  }
  // No bucket leaves the band: grow to the oldest age that was measured, not further.
  if (days === null) days = Math.max(startDays, age0);
  const whole = Math.floor(days + 1e-9);
  return { days: Math.min(cfg.limit_max_days, Math.max(cfg.limit_min_days, whole)), measured: true };
}

/** Pages still allowed today; the margin is never touched. */
export function budgetLeft(pagesPerDay, margin, spent) {
  return Math.max(0, Math.floor(pagesPerDay * (1 - margin) + 1e-9) - spent);
}

/** { action: go | slow | ease | stop, factor, stop_days, reason }; signs as in
 *  engine.py back_off, cfg is refresh.json `back_off`. */
export function backOff(signs, cfg) {
  const answers = signs.answers.slice(-cfg.watch);
  const { factor } = signs;
  const full = answers.length >= cfg.watch;
  const stop = (reason) => {
    const recent = signs.blocks_days_ago.filter((d) => d <= cfg.block_memory_days).length;
    const days = Math.min(cfg.block_days_max, cfg.block_days * cfg.block_growth ** recent);
    return { action: 'stop', factor: Math.max(2, factor), stop_days: days, reason };
  };

  if (answers.length && answers[answers.length - 1].status === 'blocked') return stop('blocked');
  const odd = answers.filter((a) => a.status === 'odd').length / cfg.watch > cfg.odd_share;
  const times = answers.map((a) => a.seconds).filter(known);
  const slow = full && known(signs.normal_s) && times.length > 0
    && median(times) >= cfg.slow_factor * signs.normal_s;
  if (odd || slow) {
    const reason = odd ? 'odd' : 'slow';
    if (signs.pace_s[0] * factor >= cfg.pause_max_s) return stop(reason);
    return { action: 'slow', factor: factor * 2, stop_days: 0, reason };
  }
  if (full && factor > 1) {
    return { action: 'ease', factor: Math.max(1, factor / 2), stop_days: 0, reason: 'clean' };
  }
  return { action: 'go', factor, stop_days: 0, reason: '' };
}

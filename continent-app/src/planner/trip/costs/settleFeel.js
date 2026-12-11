/**
 * The feel of Verrekenen's slide to pay (K1 trip overview, phase 5a point 6,
 * comp v4's working reference): a light tick past halfway, a short coin on
 * a paid release, a chord when everyone is at zero. Web Audio, made inside
 * the pointer gesture (iOS starts a context only there), and a vibration
 * that follows the traveller's "Vibrate on tap" setting (lib/haptics.js).
 * Silent where neither exists.
 */
import { hapticsSetting } from '../../../lib/haptics.js';
import { prefersReducedMotion } from '../../../lib/motion.js';

let ctx = null;

/** Make (or wake) the audio context: call it from pointerdown. */
export function primeAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = AC ? new AC() : null;
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
  return ctx;
}

function tone(freq, at, len, type = 'triangle', gain = 0.18) {
  const a = ctx;
  if (!a) return;
  try {
    const o = a.createOscillator();
    const v = a.createGain();
    const t0 = a.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    v.gain.setValueAtTime(0, t0);
    v.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    v.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(v).connect(a.destination);
    o.start(t0);
    o.stop(t0 + len + 0.02);
  } catch { /* a closed context stays quiet */ }
}

function vibrate(pattern) {
  const s = hapticsSetting();
  if (s === 'off' || (s === 'auto' && prefersReducedMotion())) return;
  try { navigator.vibrate?.(pattern); } catch { /* no vibration */ }
}

/** Past halfway: one light tick. */
export function feelTick() { tone(1800, 0, 0.04, 'square', 0.04); vibrate(8); }
/** Released past the end: a coin and a firmer buzz. */
export function feelCoin() { tone(988, 0, 0.12); tone(1319, 0.08, 0.42); vibrate([12, 40, 18]); }
/** The last payment: a rising chord. */
export function feelChord() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.9, 'sine', 0.12)); vibrate([20, 60, 30]); }

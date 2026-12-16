/**
 * photoTone.js, the tone of a photo's top rows (K1, Plan round 1, owner
 * notes 72 d and 76, option 1): on a phone the status bar strip takes the
 * hero photo's top tone (lib/photoTop.js), and the photo's top fades into
 * it, so the photo seems to run up under the clock. The clock stays dark
 * (note 70), so the tone is lightened until ink on it reads at 4.5:1.
 *
 * The pure steps (averageTop, readableTone, toneCss) are tested in
 * tests/photoTone.test.mjs; sampleTopTone draws a small copy of the photo
 * on a canvas, which only works when the photo's host allows CORS
 * (Wikimedia does). Any failure gives '' and the caller's fallback holds.
 */

// The clock's colour on the strip: the ink token --text (neutral-900) as RGB.
const INK = [30, 36, 33];
const MIN_CONTRAST = 4.5;

const lin = (c) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
/** WCAG relative luminance of [r, g, b] in 0 to 255. */
export function luminance([r, g, b]) {
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
/** WCAG contrast of two colours. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The mean colour of the top `rows` rows of RGBA pixel data `width` wide,
 * skipping transparent pixels. null when there is nothing to read.
 */
export function averageTop(data, width, rows) {
  if (!data || !width || !rows) return null;
  let r = 0; let g = 0; let b = 0; let n = 0;
  const end = Math.min(data.length, width * rows * 4);
  for (let i = 0; i + 3 < end; i += 4) {
    if (data[i + 3] < 128) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n += 1;
  }
  return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : null;
}

/**
 * The tone itself when ink reads on it, else the least lightening of it
 * (mixed toward white in steps of 5 percent) that reaches 4.5:1.
 */
export function readableTone(rgb, ink = INK) {
  if (!rgb) return null;
  for (let k = 0; k <= 20; k += 1) {
    const f = k / 20;
    const c = rgb.map((v) => Math.round(v + (255 - v) * f));
    if (contrast(c, ink) >= MIN_CONTRAST) return c;
  }
  return [255, 255, 255];
}

/** 'rgb(r g b)' for CSS and theme-color, or ''. */
export function toneCss(rgb) {
  return rgb ? `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})` : '';
}

const SAMPLE_W = 24;
const SAMPLE_H = 16;
const TOP_ROWS = 3;
const cache = new Map();

/**
 * The readable top tone of the photo at `url` (a small copy is enough), or
 * '' when the host refuses CORS, the photo fails or there is no canvas.
 */
export function sampleTopTone(url) {
  if (!url || typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve('');
  if (cache.has(url)) return cache.get(url);
  const job = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE_W;
        canvas.height = SAMPLE_H;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) { resolve(''); return; }
        ctx.drawImage(img, 0, 0, SAMPLE_W, SAMPLE_H);
        const { data } = ctx.getImageData(0, 0, SAMPLE_W, TOP_ROWS);
        resolve(toneCss(readableTone(averageTop(data, SAMPLE_W, TOP_ROWS))));
      } catch {
        resolve(''); // a tainted canvas: the host sent no CORS header
      }
    };
    img.onerror = () => resolve('');
    img.src = url;
  });
  cache.set(url, job);
  return job;
}

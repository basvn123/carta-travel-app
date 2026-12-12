// iPhone launch screens for the installed app (ROADMAP I7, app feel; G5 and
// K1, the opening screen "A, De poort", 2026-12-12).
//
// iOS shows an apple-touch-startup-image while an installed web app starts
// cold; without one the traveller sees a blank white screen first. Android
// builds its own splash from the manifest (name, icon, background_color), so
// this is for iOS only. One portrait PNG per current iPhone screen, and each
// equals the first frame of the opening screen (index.html #boot-splash,
// src/styles/06-boot-splash.css): the terracotta ground (--brand-mark) with
// the cream Gate V (--brand-cream), 96 pt wide, its centre at 42% of the
// page's height, no words, as Apple's launch screen guidance asks.
//
// The installed app's page starts under the status bar (status-bar-style
// "default"), while the launch image covers the whole screen; so the mark's
// centre on the image is at sb + 0.42 x (h - sb), sb being that phone's
// status bar in points (the fourth number below; published sizes, a few
// points off on some models moves the mark by about half that).
//
// Writes public/splash/*.png and prints the <link> tags for index.html.
// Run after a change to the mark, the ground or the 42%:
//   node scripts/make_splash.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(app, 'public', 'splash');
export const GROUND = '#b5532c'; // --brand-mark
export const MARK = '#f5ede1'; // --brand-cream
export const MARK_PT = 96; // --boot-aw on a phone
export const MARK_Y = 0.42; // --boot-my
const GATE_V = 'M96 448V224A160 160 0 0 1 416 224V448ZM178 448L256 236L334 448Z';

// CSS width x height at a pixel ratio, and the status bar: every iPhone screen since the SE 2.
export const SCREENS = [
  [375, 667, 2, 20], // SE 2 and 3, 8
  [414, 896, 2, 48], // XR, 11
  [375, 812, 3, 44], // X, XS, 11 Pro, 12 and 13 mini
  [414, 896, 3, 44], // XS Max, 11 Pro Max
  [390, 844, 3, 47], // 12, 13, 14, 12 and 13 Pro
  [428, 926, 3, 47], // 12 and 13 Pro Max, 14 Plus
  [393, 852, 3, 54], // 14 Pro, 15, 15 Pro, 16
  [430, 932, 3, 54], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [402, 874, 3, 62], // 16 Pro, 17, 17 Pro
  [440, 956, 3, 62], // 16 Pro Max, 17 Pro Max
];

/** The mark's centre on the launch image, in points from the top. */
export const markCentre = ([, h, , sb]) => sb + MARK_Y * (h - sb);

export const fileName = ([w, h, r]) => `splash-${w * r}x${h * r}.png`;
export const linkTag = ([w, h, r]) =>
  `<link rel="apple-touch-startup-image" href="/splash/${fileName([w, h, r])}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" />`;

async function main() {
  const { chromium } = await import('playwright');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const sc of SCREENS) {
      const [w, h, r] = sc;
      const ah = MARK_PT * 1.2;
      const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: r });
      await page.setContent(`<!doctype html><html><body style="margin:0;height:100vh;background:${GROUND}">
        <svg viewBox="96 64 320 384" style="position:absolute;left:${(w - MARK_PT) / 2}px;top:${markCentre(sc) - ah / 2}px;width:${MARK_PT}px;height:${ah}px">
          <path fill="${MARK}" fill-rule="evenodd" d="${GATE_V}"/></svg>
      </body></html>`);
      await page.screenshot({ path: path.join(out, fileName(sc)) });
      await page.close();
    }
  } finally {
    await browser.close();
  }
  console.log(SCREENS.map(linkTag).join('\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

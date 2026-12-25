import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import browserslist from 'browserslist';
import { browserslistToTargets } from 'lightningcss';
import { fileURLToPath } from 'node:url';
import { buildNumbersPage, dataPresent, NUMBERS_PATH } from './scripts/explainer/numbers.mjs';
import { englishSplit } from './scripts/i18n/enSplit.mjs';

// Vite 8 minifies CSS with Lightning CSS, and with no targets configured it
// decided `-webkit-backdrop-filter` alone covered everything it was aiming at
// and dropped the standard `backdrop-filter` from the build. Chromium does NOT
// honour the prefixed alias (verified at pixel level: the -webkit- spelling on
// its own renders byte-identical to no blur), so every blurred surface in the
// app - the header, the modals, the day map's filter card - shipped with the
// blur silently dead while dev looked correct. Naming real browsers makes
// Lightning CSS emit both spellings.
const CSS_TARGETS = browserslistToTargets(
  browserslist('>0.3%, last 2 versions, Firefox ESR, not dead'),
);

// T318: the explainer page at /about/numbers, a static file built from the
// catalogue files (scripts/explainer/numbers.mjs). Emitted as about/numbers.html
// so Pages serves it at the clean path; the dev server answers the
// same path from memory.
const APP_ROOT = fileURLToPath(new URL('.', import.meta.url));
function numbersPage() {
  return {
    name: 'carta-numbers-page',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url.split('?')[0].replace(/\/$/, '') !== NUMBERS_PATH) return next();
        try {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(await buildNumbersPage(APP_ROOT));
        } catch (e) { next(e); }
      });
    },
    async generateBundle() {
      if (!dataPresent(APP_ROOT)) {
        this.warn('numbers page skipped: public/boot.json or coverage.json is missing');
        return;
      }
      this.emitFile({
        type: 'asset',
        fileName: NUMBERS_PATH.slice(1) + '.html',
        source: await buildNumbersPage(APP_ROOT),
      });
    },
  };
}

// T483: the dev server answers /api/forecast with the same Pages Function
// the deploy runs, so the forecast works on localhost too.
function forecastProxy() {
  return {
    name: 'carta-forecast-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/forecast')) return next();
        try {
          const { onRequestGet } = await import('./functions/api/forecast.js');
          const out = await onRequestGet({ request: new Request(new URL(req.url, 'http://localhost')) });
          res.statusCode = out.status;
          out.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await out.arrayBuffer()));
        } catch (e) { next(e); }
      });
    },
  };
}

export default defineConfig({
  // T480: English in a first-paint part and a lazy rest (scripts/i18n/enSplit.mjs).
  plugins: [react(), numbersPage(), englishSplit(APP_ROOT), forecastProxy()],
  // T569: Ask Viantra's two Functions (/api/ask, /api/ask/answer) need the
  // Workers AI and KV bindings, which only a Pages deploy has; the dev server
  // hands them to one (the preview by default, ASK_PROXY to choose another),
  // so the written answer works on localhost on the same free daily cap.
  server: {
    port: 5173,
    // Only this computer. An open dev server is a way in (CVE-2026-140097, exploited in
    // December 2026). For a phone on the same wifi: npm run dev -- --host
    host: '127.0.0.1',
    // The node tests start this server only to load modules. Its watcher
    // walked public/ (thousands of synced data files, one fs.watch each on
    // Windows) and every module load queued behind that walk until Vite's
    // 60 s transport timeout (K1 reel tabs v2). Dev keeps watching public/.
    ...(process.env.NODE_TEST_CONTEXT ? { watch: { ignored: ['**/public/**'] } } : {}),
    proxy: {
      '/api/ask': { target: process.env.ASK_PROXY || 'https://preview.carta-app.pages.dev', changeOrigin: true },
      // T576: live bed prices (Xotelo via /api/stays, read-only, cached 12 h
      // at the edge) from production, which has the Function; STAYS_PROXY
      // to choose another deploy.
      '/api/stays': { target: process.env.STAYS_PROXY || 'https://carta-app.pages.dev', changeOrigin: true },
      // G12 (D10): a day's live flights (a read-only GET, held an hour at the
      // edge) from production, so localhost lists them instead of failing;
      // FLIGHTS_PROXY to choose another deploy.
      '/api/flights': { target: process.env.FLIGHTS_PROXY || 'https://www.carta-europetravel.com', changeOrigin: true },
    },
  },
  css: { lightningcss: { targets: CSS_TARGETS } },
  build: { cssMinify: 'lightningcss' },
});

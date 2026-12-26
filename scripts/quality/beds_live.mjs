// One line that says whether the bed prices on the live site are the new ones (D10): node scripts/quality/beds_live.mjs
// It reads four public files, the way a visitor's browser does, and prices a stay with the app's own code. Changes nothing.
// Exit 0: the site, the country files and the wire are of one price method. 1: they are not, or a file did not answer.
import { pathToFileURL } from 'node:url';
import { decodeRankTier } from '../../continent-app/src/lib/bootIndex.js';
import { quoteTrip } from '../../continent-app/src/lib/price/trip.js';

const SITE = process.env.CARTA_APP_URL || 'https://www.carta-europetravel.com';
const DATA = process.env.CARTA_DATA_URL || 'https://data.carta-europetravel.com/data';

async function get(url, as) {
  const r = await fetch(url, { headers: { 'user-agent': 'stays-build/1.0', 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r[as]();
}

export function says({ page, manifest, boot, rank }) {
  const site = Number(page.match(/<meta name="bed-prices" content="(\d+)"/)?.[1] || 1);
  const files = manifest.model || 1;
  const places = decodeRankTier(boot, rank);
  if (!places) throw new Error('the index of the site and the wire do not belong together');
  const all = Object.values(places).filter((d) => !d.gateway_of);
  const priced = all.filter((d) => Object.keys(d.accommodation?.beds || {}).length);
  // `est` names the prices that are estimates; the wires from before this method never carry it.
  const wire = priced.some((d) => d.accommodation.est) ? 2 : 1;
  const stay = quoteTrip({ groupSize: 2, stops: [{ destinationId: 'ARN', nights: 3 }] }, { data: { destinations: places } }).stayCosts[0];
  const ok = site === files && files === wire;
  return { ok, site, files, wire, priced: priced.length, all: all.length, stockholm: stay?.accomTotal ?? null,
    line: `beds live: ${ok ? 'OK' : 'NOT TOGETHER'}, price method site ${site}, country files ${files} (built ${String(manifest.built).slice(0, 10)}), wire ${wire}; `
      + `${priced.length} of ${all.length} places with a price we found; Stockholm, 3 nights for two: ${stay?.accomTotal > 0 ? `${stay.accomTotal.toFixed(2)} euro` : 'no price'}` };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const [page, manifest, boot, rank] = await Promise.all([get(`${SITE}/`, 'text'), get(`${DATA}/stays-live/v1/manifest.json`, 'json'),
      get(`${SITE}/boot.json`, 'json'), get(`${DATA}/dest/_rank.json`, 'json')]);
    const r = says({ page, manifest, boot, rank });
    console.log(r.line);
    process.exitCode = r.ok ? 0 : 1;
  } catch (e) {
    console.log(`beds live: could not look, ${e.message}`);
    process.exitCode = 1;
  }
}

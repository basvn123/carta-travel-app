// One line that says whether the photos a person decided are on the live site (D17): node scripts/quality/photos_live.mjs
// It reads public files, the way a visitor's browser does, and holds them to pipeline/photos/place_articles.json. Changes nothing.
// Exit 0: every card shows the decided photo and no place page still opens with a replaced one. 1: not yet, or a file did not answer.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { commonsFilename } from '../../continent-app/src/lib/imageCredit.js';
import { decodeRankTier } from '../../continent-app/src/lib/bootIndex.js';

const SITE = process.env.CARTA_APP_URL || 'https://www.carta-europetravel.com';
const DATA = process.env.CARTA_DATA_URL || 'https://data.carta-europetravel.com/data';
const LIST = new URL('../../pipeline/photos/place_articles.json', import.meta.url);

async function get(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'photo-check/1.0', 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.json();
}

/** `places` the wire's rows by id, `pages` the place files by id, `list` place_articles.json. */
export function says({ places, pages, list }) {
  const rows = Object.entries(list.places).filter(([, r]) => 'hero' in r);
  const file = (img) => commonsFilename(img?.url) || img?.url || '';
  const want = (r) => (list.on ? r.hero : r.was || r.hero);
  const cards = rows.filter(([id, r]) => places[id] && file(places[id].image) === file(want(r)));
  // No `was`: the photo of before was not free, so the way back leaves the new one there.
  const refused = (r) => (list.on ? r.was : r.was && r.hero);
  const old = rows.filter(([id, r]) => refused(r) && (pages[id]?.gallery || []).some((g) => file(g) === file(refused(r)))).map(([id]) => id);
  const ok = cards.length === rows.length && old.length === 0;
  const wrong = rows.filter((x) => !cards.includes(x)).map(([id]) => id);
  return { ok, cards: cards.length, all: rows.length, old, wrong,
    line: `photos live: ${ok ? 'OK' : 'NOT YET'}, list ${list.on ? 'on' : 'off'}, ${cards.length} of ${rows.length} cards as decided`
      + `${wrong.length ? ` (not: ${wrong.slice(0, 5).join(', ')})` : ''}; ${old.length} place pages still hold the other photo${old.length ? ` (${old.slice(0, 5).join(', ')})` : ''}` };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const list = JSON.parse(readFileSync(LIST, 'utf8'));
    const [boot, rank] = await Promise.all([get(`${SITE}/boot.json`), get(`${DATA}/dest/_rank.json`)]);
    const places = decodeRankTier(boot, rank);
    if (!places) throw new Error('the index of the site and the wire do not belong together');
    const ids = Object.keys(list.places).filter((id) => 'hero' in list.places[id]);
    const pages = {};
    for (let i = 0; i < ids.length; i += 8) {
      await Promise.all(ids.slice(i, i + 8).map(async (id) => { pages[id] = await get(`${DATA}/dossier/${id.replace(':', '-')}.json`); }));
    }
    const r = says({ places, pages, list });
    console.log(r.line);
    process.exitCode = r.ok ? 0 : 1;
  } catch (e) {
    console.log(`photos live: could not look, ${e.message}`);
    process.exitCode = 1;
  }
}

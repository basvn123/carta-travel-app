/**
 * Place ids in what the database answers (ROADMAP D15).
 *
 * The rows of an account keep the ids they were written with; the database is
 * never rewritten for a retired page. Every read passes here instead: the
 * fetch supabase-js uses, with retired ids resolved in the answer. A row that
 * names none comes back untouched.
 *
 * Three tables settle themselves, because more than the id moves with them:
 *   trip_plan_stops   two stays can become one (auth/tripPlanStorage.js)
 *   day_plans         sight numbers move with their trip (auth/dayPlanCloud.js)
 *   account_things    item_id is part of the row's own key (auth/accountThingsCloud.js)
 */
import { namesRetiredPlace } from './placeAlias.js';
import { settlePlaces } from './placeSettle.js';

const OWN = /\/rest\/v1\/(trip_plan_stops|day_plans|account_things)(\?|$)/;

export function settlingFetch(fetchImpl = (...a) => fetch(...a)) {
  return async (input, init) => {
    const res = await fetchImpl(input, init);
    const url = String(input?.url || input || '');
    if (!res.ok || !url.includes('/rest/v1/') || OWN.test(url)
        || !(res.headers.get('content-type') || '').includes('json')) return res;
    const text = await res.clone().text();
    if (!namesRetiredPlace(text)) return res;
    let body;
    try { body = JSON.stringify(settlePlaces(JSON.parse(text))); } catch { return res; }
    const headers = new Headers(res.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    return new Response(body, { status: res.status, statusText: res.statusText, headers });
  };
}

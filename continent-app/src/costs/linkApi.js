/**
 * costs/linkApi.js, the one place that picks what answers for migration 079
 * (K1 reel tabs v2, G15 phase 2): the app's Supabase client, or under
 * ?costsmock the stand-in in backends/linkMemory.js (verify_costs.mjs; never
 * in a production build, E2E_SEAMS). And whether link sharing is there at
 * all: `useLinksAvailable()` asks costLinks' probe once a session and is
 * false until it answers yes, so nothing about links is drawn before that.
 */
import { useEffect, useState } from 'react';
import { E2E_SEAMS } from '../lib/e2eSeams.js';
import { makeCostLinks, linksKnownAvailable } from '../auth/costLinks.js';
import { memoryCostsRpc } from './backends/linkMemory.js';

export const IS_COSTS_MOCK = E2E_SEAMS && typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).has('costsmock');
/** The account the stand-in treats as signed in on the owner's page. */
export const COSTS_MOCK_OWNER = 'u-costs-owner';

const apis = new Map();
/** The 079 calls for an account (`uid`) or a guest (null). */
export function costLinksApi(uid = null) {
  const k = uid || '';
  if (!apis.has(k)) {
    apis.set(k, IS_COSTS_MOCK
      ? makeCostLinks(memoryCostsRpc({ uid, store: window.localStorage }))
      : makeCostLinks());
  }
  return apis.get(k);
}

/**
 * true once 079 answered this session; false before and when it is missing.
 *   enabled   ask at all (the owner's Costs tab: signed in; the guest page: always)
 */
export function useLinksAvailable(enabled = true, uid = null) {
  const [yes, setYes] = useState(linksKnownAvailable);
  useEffect(() => {
    if (!enabled || yes) return undefined;
    let live = true;
    costLinksApi(uid).probe().then((v) => { if (live) setYes(v === true); }).catch(() => {});
    return () => { live = false; };
  }, [enabled, yes, uid]);
  return yes;
}

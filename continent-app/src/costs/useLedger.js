/**
 * costs/useLedger.js, which ledger a trip's Costs read (K1 reel tabs v2,
 * G15 phase 2, build-plan-costs.md section C). One of three back ends with
 * one shape (backends/phone.js, group.js, link.js):
 *   1. where the costs were moved (`extras.kas.moved`), when that back end is there;
 *   2. a link ledger for the plan (never while migration 079 is not applied);
 *   3. the trip's Friends group, when the trip has one and you are signed in;
 *   4. else this phone, exactly as today.
 * A group ledger refreshes on open, on focus and after each write.
 */
import { useEffect, useMemo, useState } from 'react';
import * as groupApi from '../auth/groupExpenses.js';
import { phoneLedger } from './backends/phone.js';
import { groupLedger } from './backends/group.js';
import { linkLedger } from './backends/link.js';
import { pickBackend } from './pickBackend.js';

export { pickBackend };

/**
 *   extras, people, toEur, save   the phone ledger's inputs (phone.js)
 *   groupId, me, isOwner, members the trip's group, your uid, the group's joined members
 * -> { ledger, kind, version, loading }
 */
export function useLedger({ extras, people, toEur, save, groupId = null, me = null, isOwner = false, members = [], api = groupApi, links = false, linkApi = null }) {
  const moved = extras?.kas?.moved || null;
  const kind = pickBackend({ moved, groupId, me, links: links && Boolean(linkApi) });
  const lid = kind === 'link' && moved?.backend === 'link' ? moved.id : null;
  const gid = kind === 'group' ? (moved?.backend === 'group' ? moved.id : groupId) : null;
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(kind !== 'phone');

  const ledger = useMemo(() => {
    if (kind === 'group') return groupLedger({ groupId: gid, me, isOwner, people: members, api });
    // A link ledger you made (the move wrote its id): read as its member.
    if (kind === 'link') return linkLedger({ ledgerId: lid, api: linkApi });
    return phoneLedger({ extras, people, toEur, save });
  }, [kind, gid, lid, linkApi, me, isOwner, members, api, extras, people, toEur, save]);

  useEffect(() => {
    const off = ledger.subscribe(() => setVersion((v) => v + 1));
    if (ledger.kind === 'phone' || ledger.available === false) return off;
    let live = true;
    setLoading(true);
    ledger.load().catch(() => {}).finally(() => { if (live) setLoading(false); });
    const onFocus = () => { ledger.load().catch(() => {}); };
    window.addEventListener('focus', onFocus);
    return () => { live = false; off(); window.removeEventListener('focus', onFocus); };
  }, [ledger]);

  return { ledger, kind, version, loading };
}

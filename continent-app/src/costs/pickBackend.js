/**
 * costs/pickBackend.js, which ledger a trip's Costs read (pure, so node can
 * test it; useLedger.js calls it). In order: where the costs were moved
 * (`extras.kas.moved`) when that back end is there; a link ledger (never
 * while migration 079 is not applied); the trip's Friends group when you
 * are signed in; else this phone, exactly as today.
 */
import { linkAvailable } from './backends/link.js';

/** -> 'phone' | 'group' | 'link' */
export function pickBackend({ moved = null, groupId = null, me = null, linkId = null, links = linkAvailable() } = {}) {
  if (moved?.backend === 'link' && links) return 'link';
  if (moved?.backend === 'group' && moved.id && me) return 'group';
  if (linkId && links) return 'link';
  if (groupId && me) return 'group';
  return 'phone';
}

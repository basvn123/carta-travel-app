/*
 * The add sheet's draft and the receipt photo hook, shared by the trip's
 * Costs tab (planner/trip/costs/CostsTab.jsx) and SpendPage (G15; K1 reel
 * tabs v2 moved them here from SpendPage so both read one copy).
 */
import { useEffect, useState } from 'react';
import { ME } from '../../../lib/spend/model.js';
import { getReceipt } from './receiptStore.js';
import { asText } from './SpendSheets.jsx';

export const shiftIso = (iso, days) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const newDraft = (o = {}) => ({
  amount: '', currency: 'EUR', cat: 'food', payer: ME, mode: 'all', shares: {}, desc: '', noteOpen: false,
  src: 'hand', photoId: null, editId: null, ...o,
});

/** A row as a draft, for Edit. */
export function draftOf(row, people, lang) {
  const rate = row.amount > 0 ? row.cents / 100 / row.amount : 1;
  const equal = !row.legacy && people.every((p) => row.split[p.id] > 0)
    && Math.max(...Object.values(row.split)) - Math.min(...Object.values(row.split)) <= 1;
  const mode = row.priv ? 'me' : equal || row.legacy ? 'all' : 'each';
  const shares = {};
  if (mode === 'each') people.forEach((p) => { shares[p.id] = asText((row.split[p.id] || 0) / 100 / rate, lang); });
  return newDraft({
    amount: String(row.amount), currency: row.currency, cat: row.cat, payer: row.payer || ME, mode, shares,
    // Edit keeps the rate the cost was logged at while its currency stays.
    rate, rateCur: row.currency,
    desc: row.desc, noteOpen: !!row.desc, src: row.src, photoId: row.photoId, editId: row.id, date: row.date,
    clientId: row.clientId || null, about: row.about || null,
  });
}

/** An object URL for a stored receipt, revoked when it changes. */
export function useReceiptUrl(id) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let live = true;
    let made = null;
    setUrl(null);
    if (id) {
      getReceipt(id).then((b) => {
        if (!live || !b) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      });
    }
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [id]);
  return url;
}

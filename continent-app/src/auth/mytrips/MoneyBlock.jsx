import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { formatMoney } from '../../lib/money.js';
import { ME } from '../../lib/spend/model.js';
import { balanceSide } from '../../lib/costs/costsView.js';
import { useTripCosts, useBalances } from '../../planner/trip/costs/useTripCosts.js';
import { Face, eur, personName } from './spend/parts.jsx';
import '../../styles/72-spend.css';

/**
 * While a trip runs: its money as one door to the trip's Costs tab (K1, reel
 * tabs v2, checkpoint E round 4, `mytrips-travelling.png`). It mounts the
 * Costs tab's own hook on the same plan key, party and quote, so every figure
 * is the tab's: what is paid so far, large; "paid of" the estimate with a
 * ring of the share; under it where you stand, in the tab's words, sign and
 * colour, with the other person's face when one payment settles you. No
 * estimate, no ring; nothing paid and nothing owed, the figure still says so.
 *
 *   planKey   the trip's plan id (the trip page's ledger key)
 *   head      the party size, as the trip page counts it
 *   priced    tripPriced(): the quote the trip page makes from the same plan
 *   onOpen()  the trip page on its Costs tab
 */
export function MoneyBlock({ planKey, head = 1, priced = null, onOpen }) {
  const { t, lang } = useI18n();
  const costs = useTripCosts({ planKey, head, priced, per: 'group' });
  const { transfers, myNet } = useBalances(costs);
  const { psf, people } = costs;
  const others = people.filter((p) => !p.me);
  const est = psf.estimateCents;
  const pct = est > 0 ? Math.round((psf.paidCents / est) * 100) : null;
  const side = balanceSide(myNet);
  // A name and a face only when one payment settles you, as Costs says it.
  const mine = transfers.filter((x) => x.from === ME || x.to === ME);
  const one = transfers.length === 1 && mine.length === 1 ? mine[0] : null;
  const them = one ? people.find((p) => p.id === (one.from === ME ? one.to : one.from)) : null;
  const who = them ? personName(t, them, people) : '';
  const stand = others.length > 0 && myNet !== 0 ? (
    <span className={`mte-owe is-${side}`} data-mte="owe" data-net-cents={myNet}>
      {them && <Face person={them} people={people} size="md" />}
      <span>{who
        ? t(myNet < 0 ? 'mte.youOweName' : 'mte.owesYouName', { name: who })
        : t(myNet < 0 ? 'cst.youOwe' : 'cst.youGetBack')}</span>
      <em>{`${myNet < 0 ? '−' : '+'}${eur(Math.abs(myNet))}`}</em>
    </span>
  ) : null;
  return (
    <Pressable type="button" className={`mte-money${pct == null ? ' is-bare' : ''}`} haptic="tick" onClick={onOpen}
      data-testid="mt-costs-door" data-mte="money" data-paid-cents={psf.paidCents}>
      <span className="sr-only">{`${t('tp.tab.costs')}: `}</span>
      {pct != null && (
        <span className="mte-money-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="42" className="is-bg" />
            {/* The share as a dash of a 100 long circle; the arrival fills it from 0. */}
            <circle cx="50" cy="50" r="42" pathLength="100" className="is-fg" transform="rotate(-90 50 50)"
              style={{ strokeDasharray: `${Math.min(100, pct)} 100` }} />
          </svg>
          <b>{`${pct}%`}</b>
        </span>
      )}
      <span className="mte-money-tx">
        <b>{eur(psf.paidCents)}</b>
        <small>{est != null ? t('mte.paidOf', { eur: formatMoney(est / 100, { precision: 'whole', locale: lang }) }) : t('cst.paidSoFar')}</small>
        {stand}
      </span>
      <span className="mte-money-go" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
    </Pressable>
  );
}

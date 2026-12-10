import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { formatMoney } from '../../lib/money.js';
import { ME } from '../../lib/spend/model.js';
import { balanceSide } from '../../lib/costs/costsView.js';
import { useBalances } from '../../planner/trip/costs/useTripCosts.js';
import { eur, personName } from './spend/parts.jsx';
import '../../styles/72-spend.css';

/**
 * While a trip runs: its money as one door to the trip's Costs tab (K1, reel
 * tabs v2, checkpoint E round 4, `mytrips-travelling.png`). It reads the
 * Costs tab's own hook (the card mounts it once, on the same plan key, party
 * and quote, for this block and the add row), so every figure is the tab's.
 * One line (K1 trip overview phase 4, comp v2 section 1): what is paid so
 * far, large, then "paid of" the estimate on the same line; one slim bar of
 * the share under it (no fill at all at 0 %, so no dot); under the bar
 * where you stand as one pill, in the tab's words, sign and colour. No ring
 * and no arrow: the whole line is the door to Kosten. No estimate, no bar.
 *
 *   costs     useTripCosts() for the trip (the trip page's ledger key, party and quote)
 *   onOpen()  the trip page on its Costs tab
 */
export function MoneyBlock({ costs, onOpen }) {
  const { t, lang } = useI18n();
  const { transfers, myNet } = useBalances(costs);
  const { psf, people } = costs;
  const others = people.filter((p) => !p.me);
  const est = psf.estimateCents;
  const pct = est > 0 ? Math.round((psf.paidCents / est) * 100) : null;
  const side = balanceSide(myNet);
  // A name only when one payment settles you, as Costs says it.
  const mine = transfers.filter((x) => x.from === ME || x.to === ME);
  const one = transfers.length === 1 && mine.length === 1 ? mine[0] : null;
  const them = one ? people.find((p) => p.id === (one.from === ME ? one.to : one.from)) : null;
  const who = them ? personName(t, them, people) : '';
  const stand = others.length > 0 && myNet !== 0 ? (
    <span className={`mte-owe is-${side}`} data-mte="owe" data-net-cents={myNet}>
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
      <span className="mte-money-line">
        <b>{eur(psf.paidCents)}</b>
        <small>{est != null ? t('mte.paidOf', { eur: formatMoney(est / 100, { precision: 'whole', locale: lang }) }) : t('cst.paidSoFar')}</small>
      </span>
      {pct != null && (
        <span className="mte-money-bar" aria-hidden="true">
          {pct > 0 && <i style={{ width: `${Math.min(100, pct)}%` }} />}
        </span>
      )}
      {stand}
    </Pressable>
  );
}

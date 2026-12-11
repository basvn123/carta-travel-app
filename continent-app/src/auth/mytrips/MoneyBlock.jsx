import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { formatMoney } from '../../lib/money.js';
import { eur } from './spend/parts.jsx';
import '../../styles/72-spend.css';

// The ring's own geometry (comp v4 section 1, option B): 62 across, a 7 wide stroke.
const R = 26;

/**
 * While a trip runs: its money on the card (K1, reel tabs v2, checkpoint E
 * round 4). It reads the Costs tab's own hook (the card mounts it once, on
 * the same plan key, party and quote, for this block and the add row), so
 * every figure is the tab's.
 *
 * K1 trip overview phase 5 (comp v4 section 1, the owner's pick B, notes 47
 * to 50): a ring of the paid share with the percentage inside, then what is
 * paid so far, large, with "betaald", and under it "van ~€ X geschat", so
 * the second figure reads as the estimate, not the price. Over the estimate
 * the ring is full in the darker umber and the line adds "€ 129 meer". No
 * path, no flag, no Kosten pill and no "Je krijgt terug" here: where you
 * stand lives on the Kosten tab, and the card's fourth tile opens it. The
 * block stays a door to Kosten as well. No estimate, no ring.
 *
 *   costs     useTripCosts() for the trip (the trip page's ledger key, party and quote)
 *   onOpen()  the trip page on its Costs tab
 */
export function MoneyBlock({ costs, onOpen }) {
  const { t, lang } = useI18n();
  const { psf } = costs;
  const est = psf.estimateCents;
  const has = est != null && est > 0;
  const share = has ? psf.paidCents / est : null;
  const pct = share == null ? null : Math.round(share * 100);
  const over = has && psf.paidCents > est ? psf.paidCents - est : 0;
  const whole = (cents) => formatMoney(cents / 100, { precision: 'whole', locale: lang });
  let pctText = pct == null ? '' : `${pct}%`;
  try { if (share != null) pctText = new Intl.NumberFormat(lang === 'en' ? 'en-GB' : lang, { style: 'percent', maximumFractionDigits: 0 }).format(share); } catch { /* the plain form stays */ }
  return (
    <Pressable type="button" className={`mte-money${has ? '' : ' is-bare'}${over ? ' is-over' : ''}`} haptic="tick" onClick={onOpen}
      data-testid="mt-costs-door" data-mte="money" data-paid-cents={psf.paidCents}
      data-estimate-cents={est ?? ''} data-pct={pct ?? ''}>
      <span className="sr-only">{`${t('tp.tab.costs')}: `}</span>
      {has && (
        <span className="mte-ring" aria-hidden="true" data-mte="ring">
          <svg viewBox="0 0 62 62" width="62" height="62">
            <circle className="mte-ring-track" cx="31" cy="31" r={R} />
            {/* No arc at 0 %: a round cap alone would draw a dot (owner note 46). */}
            {pct > 0 && (
              <circle className="mte-ring-arc" cx="31" cy="31" r={R} pathLength="100"
                strokeDasharray={`${Math.min(100, pct)} 100`} transform="rotate(-90 31 31)" />
            )}
          </svg>
          <b>{pctText}</b>
        </span>
      )}
      <span className="mte-money-tx">
        <span className="mte-money-line">
          <b>{eur(psf.paidCents)}</b>
          <small>{has ? t('mtc.paid') : t('cst.paidSoFar')}</small>
        </span>
        {has && (
          <span className="mte-money-est">
            {t('mtc.ofEstimate', { eur: whole(est) })}
            {over > 0 && <>{', '}<em data-mte="over">{t('mtc.over', { eur: whole(over) })}</em></>}
          </span>
        )}
      </span>
    </Pressable>
  );
}

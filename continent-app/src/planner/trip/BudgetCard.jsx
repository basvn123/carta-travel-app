import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Field, Money, Segmented } from '../../components/ui/index.js';
import NotYet from '../../components/NotYet.jsx';
import { formatMoney } from '../../lib/money.js';
import { budgetCheck, budgetHeads, daySpent } from '../flow/budget.js';
import { moneyLeft } from '../../lib/recommend/budgetCompass.js';
import { costTiles } from '../../lib/price/tiles.js';

/**
 * The trip's total against its budget (T846, owner board panel 3, after
 * Wanderlog's budget card): from 1024 px in the side column beside every
 * tab, so the total stays in view while the route, the costs or the days
 * change (T843-b); on a phone under the cost band.
 *
 * The total for the party, then, with a budget, what one person spends
 * against it (the budget is a person's, as the trip settings ask it: the
 * whole trip, or a day of bed plus food and drink) as a thin ink bar and
 * one line, "€234 under your budget". Edit budget (or Set a budget) opens
 * the two fields in place. Saving writes the trip settings' budget, so the
 * settings sheet and the receipt say the same.
 *
 *   priced    quoteTrip() output
 *   party     head count;  nights   the trip's nights
 *   budget    { kind: 'total' | 'day', eur }
 *   onSave(budget)
 *   compact  T886: inside the cost card, so no title and no second total;
 *            the bar, the line and Edit budget (or Set a budget) only
 *   startEditing  the trip page's More, Set a budget (Reizen round 2, L4):
 *            with no budget yet the two fields show at once
 *
 * G12 plan rethink (lane L8, decision §3.4): the budget is a ceiling or a
 * guide (`mode`, kept on save); under it the card says the money left
 * ("Geld over") for the group, only when every line on the budget's basis
 * has a price (a missing flight never reads as money left).
 */
export function BudgetCard({ priced, party = 1, nights = 0, budget, onSave, compact = false, startEditing = false }) {
  const { t, lang } = useI18n();
  const [editing, setEditing] = useState(() => Boolean(startEditing && !(budget?.eur > 0)));
  // A first budget is for the whole trip (the card's own figure); a set one keeps its kind.
  const [kind, setKind] = useState(budget?.eur > 0 && budget?.kind === 'day' ? 'day' : 'total');
  const [eur, setEur] = useState(budget?.eur > 0 ? String(budget.eur) : '');
  const [mode, setMode] = useState(budget?.mode === 'cap' ? 'cap' : 'soft');
  const total = priced?.grandTotal;
  const has = budget?.eur > 0;
  const check = has ? budgetCheck(priced, budget, { party, nights }) : null;
  const spent = has
    ? (budget.kind === 'total' ? priced?.perPerson : daySpent(priced, party, nights))
    : null;
  const missing = has ? costTiles(priced).filter((x) => x.missing).map((x) => x.key) : [];
  const left = has && check && !check.over ? moneyLeft(priced, budget, { party: budgetHeads(priced, party), nights, missing }) : null;
  const share = has && Number.isFinite(spent) ? Math.min(1, spent / budget.eur) : 0;
  // K1 step D, stage 5: inside the price card every figure is whole euros.
  const money = (v, p = compact ? 'whole' : 'cents') => formatMoney(v, { precision: p, locale: lang });
  // E4: a trip that takes a ferry nobody priced says so beside the money left.
  const gapText = check
    ? [t(check.over ? 'plan.budgetOver' : 'plan.budgetUnder', { price: money(check.gap, 'whole') }), check.noFerry ? t('price.noFerry') : ''].filter(Boolean).join(', ')
    : '';
  const save = () => {
    const n = Math.round(Number(String(eur).replace(',', '.')) || 0);
    onSave({ ...(budget || {}), kind, mode, eur: Math.max(0, Math.min(100000, n)) });
    setEditing(false);
  };

  return (
    <section className={`tpbud${compact ? ' is-compact' : ''}`} aria-labelledby={compact ? undefined : 'tpbud-h'} aria-label={compact ? t('tp.bud.title') : undefined} data-testid="tp-budget">
      {!compact && (
        <div className="tpbud-head">
          <h2 className="tpbud-h" id="tpbud-h">{t(has ? 'tp.bud.title' : 'tp.bud.total')}</h2>
          {!editing && (
            <Button variant="quiet" size="sm" className="tpbud-edit" onClick={() => setEditing(true)}>
              {t(has ? 'tp.bud.edit' : 'tp.bud.set')}
            </Button>
          )}
        </div>
      )}
      {!compact && (
        <p className="tpbud-total">
          <span className="tpbud-n">{Number.isFinite(total) ? <Money value={total} est precision="cents" /> : <NotYet />}</span>
          <span className="tpbud-for">{t('receipt.total', { people: party === 1 ? t('receipt.onePerson') : t('receipt.nPeople', { n: party }) })}</span>
        </p>
      )}
      {has && check && !editing && compact && (
        <>
          {/* K1 step D, stage 5 (the comp's budget line): a ring for the
              share spent, the gap first, what it is measured on under it. */}
          <div className="tpbud-ringline">
            <span className={`tpbud-ring${check.over ? ' is-over' : ''}`} role="img" style={{ '--p': Math.round(share * 100) }}
              aria-label={t('tp.bud.barAria', { spent: money(spent), budget: money(budget.eur, 'whole') })} />
            <span className="tpbud-txt">
              <b className={`tpbud-gap${check.over ? ' is-over' : ''}`}>{gapText}</b>
              <small>{t(budget.kind === 'total' ? 'tp.bud.ofTrip' : 'tp.bud.ofDay', { spent: money(spent), budget: money(budget.eur, 'whole') })}</small>
            </span>
          </div>
          {left && (
            <p className="tpbud-left" data-testid="tp-budget-left">
              {t(party > 1 ? 'tp.bud.leftGroup' : 'tp.bud.left', { eur: money(left.group, 'whole') })}
            </p>
          )}
        </>
      )}
      {has && check && !editing && !compact && (
        <>
          <div className="tpbud-bar" role="img" aria-label={t('tp.bud.barAria', { spent: money(spent), budget: money(budget.eur, 'whole') })}>
            <span style={{ width: `${Math.round(share * 100)}%` }} className={check.over ? 'is-over' : ''} />
          </div>
          <p className="tpbud-line">
            <span>{t(budget.kind === 'total' ? 'tp.bud.ofTrip' : 'tp.bud.ofDay', { spent: money(spent), budget: money(budget.eur, 'whole') })}</span>
            <span className={`tpbud-gap${check.over ? ' is-over' : ''}`}>
              {gapText}
            </span>
          </p>
          {left && (
            <p className="tpbud-left" data-testid="tp-budget-left">
              {t(party > 1 ? 'tp.bud.leftGroup' : 'tp.bud.left', { eur: money(left.group, 'whole') })}
            </p>
          )}
        </>
      )}
      {compact && !editing && has && (
        <Button variant="quiet" size="sm" className="tpbud-edit" onClick={() => setEditing(true)}>
          {t('tp.bud.edit')}
        </Button>
      )}
      {/* Stage 5 review: no budget yet is the budget line's empty state, an
          outlined ring with Set a budget, not a loose link. */}
      {compact && !editing && !has && (
        <Button variant="quiet" className="tpbud-edit tpbud-ringline is-empty" onClick={() => setEditing(true)}>
          <span className="tpbud-ring is-empty" aria-hidden="true" />
          <span className="tpbud-txt"><b>{t('tp.bud.set')}</b></span>
        </Button>
      )}
      {editing && (
        <div className="tpbud-form">
          <Segmented block size="sm" label={t('tp.bud.kind')} value={kind} onChange={setKind}
            options={[{ value: 'total', label: t('tp.bud.kindTrip') }, { value: 'day', label: t('tp.bud.kindDay') }]} />
          <Segmented block size="sm" label={t('tp.bud.mode')} value={mode} onChange={setMode}
            options={[{ value: 'soft', label: t('tp.bud.modeSoft') }, { value: 'cap', label: t('tp.bud.modeCap') }]} />
          <Field label={t(kind === 'total' ? 'tp.bud.eurTrip' : 'tp.bud.eurDay')} value={eur} inputMode="numeric" autoComplete="off"
            onChange={(e) => setEur(e.target.value.replace(/[^\d]/g, ''))}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
          <div className="tpbud-acts">
            <Button variant="secondary" size="sm" onClick={save}>{t('tp.ed.save')}</Button>
            {has && <Button variant="quiet" size="sm" onClick={() => { onSave({ ...(budget || {}), kind, mode, eur: 0 }); setEur(''); setEditing(false); }}>{t('tp.bud.clear')}</Button>}
            <Button variant="quiet" size="sm" onClick={() => setEditing(false)}>{t('tp.bal.cancel')}</Button>
          </div>
        </div>
      )}
    </section>
  );
}

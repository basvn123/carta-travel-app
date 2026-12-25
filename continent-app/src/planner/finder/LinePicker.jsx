import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { CheckIcon } from '../../components/Icons.jsx';
import { chooseOption, slotTotals } from '../../lib/recommend/slots.js';
import { formatMoney } from '../../lib/money.js';
import { FlightOptions } from './FlightOptions.jsx';
import { lessMore, withSlot } from './finderText.js';

/** One choice in a picker: a radio row with its figure and its difference. */
export function OptionRow({ chosen, selected, onPick, label, sub = '', eur, delta, lead = null, each = false, t, lang }) {
  return (
    <Button
      variant="quiet"
      role="radio"
      aria-checked={selected}
      className={`tff-opt${selected ? ' is-selected' : ''}`}
      onClick={onPick}
    >
      {lead}
      <span className="tff-opt-what">
        <span className="tff-opt-label">{label}</span>
        {sub && <span className="tff-opt-sub">{sub}</span>}
      </span>
      <span className="tff-opt-fig">
        {/* `each`: the figure is a person's (a flight leg's own fare); the
            difference is for the whole trip, in words (K1 judge, trips 1). */}
        <span className="money">{eur == null ? '' : each ? t('receipt.each', { eur: formatMoney(eur, { locale: lang }) }) : formatMoney(eur, { locale: lang })}</span>
        <span className="tff-opt-delta">
          {chosen ? t('tf.pick.chosen') : delta ? lessMore(t, delta, { locale: lang }) : ''}
        </span>
      </span>
      {selected && <span className="tff-opt-tick" aria-hidden="true"><CheckIcon size={12} /></span>}
    </Button>
  );
}

/**
 * The line picker (T800): one body for every slot. A row per option with
 * its figure and its difference to the current pick, the current pick marked
 * "Chosen". A slot that config/slots.json gives options gets this with no
 * new code; the flight slot fills it with the pass and the live day
 * (FlightOptions).
 *
 * K1 (reel tabs v2, judgement plan A): it is the body of a sheet over the
 * found trip (FoundTripPage hangs it in SheetShell, which owns the title,
 * the cross, Escape and the focus on the way back). The foot, the trip's
 * total a person as it would stand and the one primary "Use this {line}",
 * comes once another choice is picked, so the sheet never shows a grey
 * button that does nothing.
 *
 *   onApply(slot)   the slot as chosen; the found trip takes it
 *   cityOf          { IATA: town } for the pass, where known
 */
export function LinePicker({ trip, slot, onApply, ui, note = '', cityOf = null }) {
  const { t, lang } = useI18n();
  const [pending, setPending] = useState(null); // { id, slot }: the slot as it would be
  const next = pending?.slot || slot;
  const total = withSlot(trip, next, slotTotals).total.perPerson;
  const known = ['flight', 'stay', 'food', 'local'].includes(slot.id);
  const lineLabel = t(slot.labelKey);

  return (
    <div className="tff-pick">
      <div className="tff-pick-body">
        {slot.id === 'flight' ? (
          <FlightOptions trip={trip} slot={slot} ui={ui} note={note} cityOf={cityOf} onPending={(s) => setPending(s ? { id: 'flight', slot: s } : null)} />
        ) : (
          <div className="tff-opts" role="radiogroup" aria-label={lineLabel}>
            {(slot.options || []).map((o) => {
              const current = (slot.pick?.id ?? null) === o.id;
              const selected = pending ? pending.id === o.id : current;
              return (
                <OptionRow
                  key={o.id}
                  t={t}
                  lang={lang}
                  label={t(o.labelKey)}
                  sub={o.guess ? t('price.bedGuess') : ''}
                  eur={o.eur}
                  delta={o.delta}
                  chosen={current}
                  selected={selected}
                  onPick={() => setPending(current ? null : { id: o.id, slot: chooseOption(slot, o.id) })}
                />
              );
            })}
          </div>
        )}
      </div>

      {pending && (
        <div className="tff-pick-foot">
          <p className="tff-pick-total">
            <span>{t('tf.pick.tripTotal')}</span>
            <span className="money">{formatMoney(total, { locale: lang })}</span>
          </p>
          <Button variant="primary" block haptic="confirm" onClick={() => onApply(pending.slot)}>
            {known ? t(`tf.pick.use.${slot.id}`) : t('tf.pick.useAny')}
          </Button>
        </div>
      )}
    </div>
  );
}

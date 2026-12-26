import React from 'react';
import { useSettings } from '../../components/SettingsLine.jsx';
import { notYet } from '../../components/NotYet.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { formatMoney } from '../../lib/money.js';
import { bedIsEstimate, bedTier, bedWord, shownCost } from '../../lib/price/display.js';
import { loadPane } from './sheet/loadPane.js';
import { dayOf } from './sheet/dayOf.js';
import { bedClay, bedLine, eatClay, eatWord } from './sheet/styleWords.jsx';
import { openStyleSheet } from './styleSheetStore.js';
import '../../styles/99-explore-styles.css';

/**
 * What a day in a place costs, in its two parts (K1, final round, the comp's
 * .x-dy): the bed and the table, each with what it is priced at. A tap opens
 * the style sheet on this place.
 *
 *   <DayTiles id={dest.id} cost={costRow} />            with its heading
 *   <DayTiles id={dest.id} cost={costRow} compact />    in the price card on a computer
 *
 * `cost` is the row the page draws its own figure from (indices.get(id)), so
 * the tiles and that figure cannot disagree; left out, it is read here.
 */
export function DayTiles({ id, cost = null, compact = false }) {
  const { t } = useI18n();
  const ctx = useFirstRun();
  const model = useSettings()?.model || null;
  const row = shownCost(cost || ctx?.indices?.get?.(id) || null);
  const day = dayOf(row, model);
  const stay = bedTier(row, ctx?.choices?.stay_tier || 'home');
  const ls = ctx?.choices?.lifestyle;
  const bed = bedLine(t, stay);
  const tiles = [
    { key: 'bed', eur: day.bedEur, src: bedClay(stay), word: bedIsEstimate(row) ? t(`${bedWord(row)}Sub`, { bed }) : bed },
    { key: 'food', eur: day.foodEur, src: eatClay(ls), word: eatWord(t, ls) },
  ];
  return (
    <section className={`xs2-day${compact ? ' is-compact' : ''}`}>
      {!compact && <h3 className="xs2-day-h">{t('xst.dayCosts')}</h3>}
      <div className="xs2-day-two">
        {tiles.map((x) => {
          const price = x.eur == null ? null : formatMoney(x.eur, { precision: 'whole' });
          return (
            <Pressable key={x.key} className="xs2-day-tile" haptic="tick" aria-haspopup="dialog" onPointerDown={loadPane}
              aria-label={t('xst.partAria', { part: t(`price.item.${x.key}`), price: price ?? notYet(t), word: x.word })}
              onClick={() => openStyleSheet({ dest: id, step: 'stay' })}>
              <img src={x.src} alt="" decoding="async" draggable="false" />
              <span className="xs2-day-txt">
                {/* The page hides .not-yet, and a tile without a figure read as an empty space (D10). */}
                <b>{price ?? t('money.onRequest')}</b>
                <small>{x.word}</small>
              </span>
            </Pressable>
          );
        })}
      </div>
    </section>
  );
}

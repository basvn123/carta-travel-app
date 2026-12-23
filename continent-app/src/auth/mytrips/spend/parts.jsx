/*
 * The small parts of the Uitgaven page (G15): a person's face, a spend row
 * (the prototype's .row.r2) and the money formatters. Every euro goes
 * through formatMoney with cents (a ledger, PRODUCT.md); an amount in
 * another currency is written by Intl in that currency.
 */
import React from 'react';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useI18n } from '../../../i18n/index.jsx';
import { formatMoney } from '../../../lib/money.js';
import { activeLocale } from '../../../lib/localeState.js';
import { LockGlyph } from './icons.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';

export const CAT_MARK = { food: HouseIcon.goalFood, transport: HouseIcon.aroundTransit, activities: HouseIcon.bookedTickets, other: HouseIcon.coin };

/** Cents as a euro figure with cents. */
export const eur = (cents) => formatMoney((Number(cents) || 0) / 100, { precision: 'cents' });

/** An amount in its own currency ("100,00 PLN"); euro goes through formatMoney. */
export function formatIn(amount, currency = 'EUR') {
  if (!currency || currency === 'EUR') return formatMoney(Number(amount) || 0, { precision: 'cents' });
  try {
    return new Intl.NumberFormat(activeLocale(), { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount) || 0);
  } catch {
    return `${Math.round((Number(amount) || 0) * 100) / 100} ${currency}`;
  }
}

/** The name a person goes by on this page. */
export function personName(t, p, people) {
  if (!p) return '';
  if (p.me) return t('sp.you');
  if (p.name) return p.name;
  const seat = (people || []).filter((x) => !x.me).indexOf(p) + 2;
  return t('sp.seat', { n: seat });
}

function initials(t, p, people) {
  if (!p) return '?';
  if (p.me) return (p.name || t('sp.you')).slice(0, 1).toUpperCase();
  if (!p.name) return String((people || []).filter((x) => !x.me).indexOf(p) + 2);
  const w = p.name.trim().split(/\s+/);
  return `${w[0][0] || ''}${w.length > 1 ? w[w.length - 1][0] : ''}`.toUpperCase();
}

/** A face: the photo kept on this device, else the initial on one of three
 *  house colours by the person's place in the list (the approved comp's discs).
 *  Decorative: the name always stands next to it or in the control's label. */
export function Face({ person, people, faces = {}, size = 'md', className = '' }) {
  const { t } = useI18n();
  const src = person ? faces[person.id] : null;
  const at = Math.max(0, (people || []).indexOf(person)) % 3;
  const cls = `sp-face is-${size} is-f${at}${person?.me ? ' is-me' : ''}${src ? ' has-photo' : ''} ${className}`.trim();
  return (
    <span className={cls} aria-hidden="true">
      {src ? <img src={src} alt="" /> : initials(t, person, people).slice(0, size === 'xs' || size === 'dot' ? 1 : 2)}
    </span>
  );
}

/**
 * One cost, as a line of the Costs list (the comp's row): the category on
 * its disc, the name over who paid, the payer's face, the cost's total. A
 * private cost shows the lock and "only you"; an old row its total together.
 */
export function SpendRow({ row, people, faces, onOpen, fresh = false }) {
  const { t } = useI18n();
  const Cat = CAT_MARK[row.cat] || CAT_MARK.other;
  const payer = people.find((p) => p.id === row.payer);
  const name = row.desc || t(`sp.cat_${row.cat}`);
  const line = row.priv ? t('sp.onlyYou')
    : row.legacy ? t('sp.together', { amount: formatIn(row.amount, row.currency) })
      : payer?.me ? t('cst.youPaid') : t('cst.namePaid', { name: personName(t, payer, people) });
  return (
    <Pressable type="button" className={`sp-row cst-line is-paid${fresh ? ' is-fresh' : ''}`} haptic="tick" onClick={() => onOpen(row.id)}>
      <i className="cst-ico" aria-hidden="true"><Cat size={20} /></i>
      <span className="cst-nm">
        <span className="sp-row-nm">{name}</span>
        <small className="sp-row-by">{row.priv && <LockGlyph size={13} />}{line}</small>
      </span>
      <span className="cst-wh">{!row.priv && !row.legacy && payer && <Face person={payer} people={people} faces={faces} size="xs" />}</span>
      <b className="cst-amt sp-row-am">{eur(row.cents)}</b>
    </Pressable>
  );
}

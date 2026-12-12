/*
 * The Kosten tab's parts in comp v4 (K1 trip overview, phase 5a, sections 3
 * and 4; the owner's notes 47 to 50):
 *
 *   CostsHead    one quiet line under the Kosten | Saldo's switch, paid and
 *                the estimate, the door to the Overview (Reizen round 2,
 *                comp v6; the trail and the flag left with it)
 *   NoCosts      nothing paid yet: the drawn receipt, the title, the add row
 *   CostDay     a day's heading with its total, then its costs: a tinted
 *                rounded square, the title, who paid (face or lock), the
 *                amount with "your share" under it; no lines between rows
 *   Overview     the sheet behind the round button: one segmented control,
 *                the figure, bubbles by category (area by amount), one
 *                tinted panel: you get back or owe, the estimate, per day,
 *                share the costs
 *   BalanceAxis  Balances on a centre line: owing to the left in red with
 *                its minus, getting back to the right in green with its
 *                plus, each person's face on the line
 */
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import Logo from '../../../components/Logo.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { Face, eur, personName } from '../../../auth/mytrips/spend/parts.jsx';
import { ChevGlyph } from '../../../auth/mytrips/spend/icons.jsx';
import { balanceSide } from '../../../lib/costs/costsView.js';
import { haptic } from '../../../lib/haptics.js';
import { bubbleLayout } from './costsOverview.js';
import { LockSmallGlyph, UpGlyph, DownArrowGlyph, ReceiptGlyph, CalendarGlyph, ShareUpGlyph } from './costGlyphs.jsx';

const CAT_ICON = {
  food: HouseIcon.goalFood, transport: HouseIcon.aroundTransit, activities: HouseIcon.bookedTickets,
  other: HouseIcon.coin, stay: HouseIcon.bookedSleep, travel: HouseIcon.wayFly,
};
const catIcon = (cat) => CAT_ICON[cat] || CAT_ICON.other;
const catName = (t, cat) => (cat === 'stay' ? t('tp.tile.stay') : cat === 'travel' ? t('tp.tile.flights')
  : t(`sp.cat_${CAT_ICON[cat] ? cat : 'other'}`));

/** A signed figure with its word: green gets back, red owes, never colour alone. */
export function Signed({ cents, word, className = '' }) {
  const side = balanceSide(cents);
  const sign = side === 'plus' ? '+' : side === 'minus' ? '−' : '';
  return (
    <b className={`cst-sg is-${side} ${className}`.trim()} data-side={side}>
      <span className="cst-sg-n">{`${sign}${eur(Math.abs(cents))}`}</span>
      {word && <small>{word}</small>}
    </b>
  );
}

/** A width that follows the element (the bubbles draw in px, never stretched). */
function useWidth(ref) {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

// A figure bold inside its words ("€ 384,10 betaald"), in any language's order.
const MARK = '@@EUR@@';
function FigureWords({ t, k, fig, className = '', after = '', ...rest }) {
  const [pre, post = ''] = t(k, { eur: MARK }).split(MARK);
  return <span>{pre}<b className={className} {...rest}>{fig}</b>{post}{after}</span>;
}

// "€ 384,10" as the figure and its cents ("€ 384" + ",10"), so the cents can
// be drawn smaller; any order the locale writes ("384,10 €") keeps its tail.
function splitCents(text) {
  const m = /^(.*\d)([.,]\d{2})(\D*)$/.exec(String(text));
  return m ? [m[1], m[2], m[3]] : [String(text), '', ''];
}

/**
 * The Kosten tab's head under the switch (K1 Reizen round 3, comp v9 variant
 * A, owner W11): one centred block like a wallet balance. A small "Paid so
 * far", the figure large with its cents smaller, and under it one sand chip
 * with the blaze, "Viantra estimates" and the estimate bold, and a chevron.
 * No dot, no bar, no tile ground (W2). Without an estimate the figure stands
 * alone. The whole block is the door to the Overview (the unit, the bubbles,
 * where you stand, the estimate, per day, share).
 *
 *   paidCents   the one Paid so far (paidSoFar)
 *   estWords    the estimate in whole euros, '' without one
 *   onOverview
 */
export function CostsHead({ paidCents, estWords, onOverview }) {
  const { t } = useI18n();
  const [whole, cents, tail] = splitCents(eur(paidCents));
  return (
    <Pressable type="button" className="cst-sum" haptic="tick" aria-haspopup="dialog" data-testid="cst-overview-open" onClick={onOverview}>
      <span className="cst-sum-l">{t('cst.paidSoFar')}</span>
      <b className="cst-paid" data-paid-cents={paidCents}>{whole}{cents && <small>{cents}</small>}{tail}</b>
      {estWords ? (
        <span className="cst-sum-est">
          <span className="cst-sum-mark" aria-hidden="true"><Logo size={18} /></span>
          <FigureWords t={t} k="cst7.estChip" fig={estWords} />
          <ChevGlyph size={14} />
        </span>
      ) : <ChevGlyph size={14} />}
      <span className="sr-only">{t('cst5.overview')}</span>
    </Pressable>
  );
}

/**
 * Nothing paid yet (K1 Reizen round 2, comp v6 "Kosten, nog leeg"): a drawn
 * receipt with a coin, the title, then the add row in place of the pinned one.
 */
export function NoCosts({ children }) {
  const { t } = useI18n();
  return (
    <div className="cst-none" data-testid="cst-none">
      <div className="cst-none-c">
      <svg className="cst-none-art" width="150" height="126" viewBox="0 0 190 160" aria-hidden="true">
        <ellipse className="is-shade" cx="95" cy="146" rx="70" ry="9" />
        <g transform="rotate(-6 95 80)">
          <path className="is-paper" d="M52 18h86v118l-9-6-9 6-9-6-9 6-9-6-9 6-9-6-9 6-5-4z" />
          <rect className="is-head" x="66" y="38" width="44" height="7" rx="3.5" />
          <rect className="is-line" x="66" y="56" width="58" height="5" rx="2.5" />
          <rect className="is-line" x="66" y="68" width="50" height="5" rx="2.5" />
          <rect className="is-line" x="66" y="80" width="56" height="5" rx="2.5" />
          <path className="is-cut" d="M66 100h58" />
          <rect className="is-total" x="96" y="108" width="28" height="8" rx="4" />
        </g>
        <circle className="is-coin" cx="150" cy="118" r="20" />
        <circle className="is-coin-ring" cx="150" cy="118" r="13" />
        <path className="is-coin-mark" d="M155 111.5a7.5 7.5 0 1 0 0 13M141 116h10M141 121h10" />
        <circle className="is-dot" cx="38" cy="122" r="12" />
      </svg>
      <h3 className="cst-none-t">{t('cst.none')}</h3>
      </div>
      {children}
    </div>
  );
}

/** One cost: the category's tinted square, the title, who paid, the amount and your share. */
export function CostRow({ row, people, faces, onOpen, fresh = false }) {
  const { t } = useI18n();
  const Cat = catIcon(row.cat);
  const payer = people.find((p) => p.id === row.payer);
  const name = row.desc || t(`sp.cat_${row.cat}`);
  const line = row.priv ? t('sp.onlyYou')
    : payer?.me ? t('cst.youPaid') : t('cst.namePaid', { name: personName(t, payer, people) });
  const mine = Math.round(Number(row.mine) || 0);
  const showShare = !row.priv && !row.legacy && mine > 0 && mine !== Math.round(Number(row.cents) || 0);
  return (
    <Pressable type="button" className={`sp-row cst-line cst-row is-paid${fresh ? ' is-fresh' : ''}`} haptic="tick" onClick={() => onOpen(row.id)} data-row={row.id}>
      <i className="cst-ico" aria-hidden="true"><Cat size={20} /></i>
      <span className="cst-nm">
        <span className="sp-row-nm">{name}</span>
        <small className="cst-by">
          {row.priv ? <LockSmallGlyph size={12} /> : payer && !row.legacy ? <Face person={payer} people={people} faces={faces} size="xs" /> : null}
          {line}
        </small>
      </span>
      <b className="cst-amt" data-cents={row.cents}>
        {eur(row.cents)}
        {showShare && <small>{t('cst5.yourShare', { eur: eur(mine) })}</small>}
      </b>
    </Pressable>
  );
}

/** A day: its heading and total, then its rows. */
export function CostDay({ label, sub, cents, day, children }) {
  return (
    <section className="cst-dayg" data-day={day || undefined}>
      <h3 className="cst-dg"><b>{label}</b>{sub && <small>{sub}</small>}<em>{eur(cents)}</em></h3>
      {children}
    </section>
  );
}

/* ── The Overview ── */

// Each bubble's colour by its rank: terracotta, then lighter umbers with dark
// words, then the darkest for the small ones that carry only their icon.
const BUB_TONE = ['is-t0', 'is-t1', 'is-t2', 'is-t3', 'is-t4', 'is-t5'];
const BUB_H = 178;

function Bubbles({ items }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const w = useWidth(ref);
  const laid = w ? bubbleLayout(items, { w, h: BUB_H }) : [];
  return (
    <div className="cst-bub" ref={ref} role="list" aria-label={t('cst5.spentOn')} data-testid="cst-bubbles">
      {laid.map((b, i) => {
        const Icon = catIcon(b.cat);
        const name = catName(t, b.cat);
        const pct = Math.round(b.share * 100);
        const big = !b.label;
        const words = i === 0 && b.r >= 56 ? t('cst5.pct', { name, pct }) : name;
        return (
          <div key={b.cat} role="listitem" className={`cst-bubble ${BUB_TONE[i] || 'is-t5'}${big ? '' : ' is-small'}`} data-cat={b.cat} data-cents={b.cents}
            style={{ left: `${b.x - b.r}px`, top: `${b.y - b.r}px`, width: `${2 * b.r}px`, height: `${2 * b.r}px` }}>
            <Icon size={big ? Math.round(Math.min(24, Math.max(14, b.r / 3.2))) : 13} />
            {big ? (
              <>
                <b style={{ fontSize: b.r >= 60 ? 'var(--text-title)' : b.r >= 40 ? 'var(--text-body)' : 'var(--text-label)' }}>{eur(b.cents)}</b>
                <small>{words}</small>
              </>
            ) : <span className="sr-only">{`${eur(b.cents)} ${name}`}</span>}
            {b.label && (
              <span className={`cst-bub-lab is-${b.label.side}`} aria-hidden="true"
                style={{ [b.label.side === 'right' ? 'left' : 'right']: `${2 * b.r + 4}px` }}>
                {eur(b.cents)}<small>{name}</small>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 *   paidCents, about       the figure and the estimate's words
 *   cats                   spendByCategory() of the paid lines
 *   per, onPer, unitGroup  the unit (Voor twee | Per persoon), when there is a party
 *   stand                  { cents, label } where you stand, or null
 *   perDay                 the average a day's words, '' without one
 *   onSettle, onEstimate, onDays, onShare
 */
export function Overview({ paidCents, about, cats, per, onPer, unitGroup, stand, estWords, perDay, onSettle, onEstimate, onDays, onShare }) {
  const { t } = useI18n();
  const row = (key, icon, label, value, onClick, cls = '') => (
    <Pressable key={key} type="button" className={`cst-ovrow ${cls}`.trim()} haptic="tick" onClick={onClick} data-testid={`cst-ov-${key}`}>
      <i className="cst-ovic" aria-hidden="true">{icon}</i>
      <b>{label}</b>
      {value}
      <ChevGlyph size={16} />
    </Pressable>
  );
  return (
    <div className="cst-ov" data-testid="cst-overview">
      <h2 className="sp-ctitle">{t('cst5.overview')}</h2>
      {onPer && (
        <div className="cst-oseg cst-per" role="group" aria-label={t('tp.showFor')}>
          {[['group', unitGroup], ['person', t('tp.forPerson')]].map(([v, label]) => (
            <Pressable key={v} type="button" className={`cst-oseg-b${per === v ? ' is-on' : ''}`} aria-pressed={per === v}
              onClick={() => { if (per !== v) { haptic('tick'); onPer(v); } }}>{label}</Pressable>
          ))}
        </div>
      )}
      <p className="cst-ofig"><b data-paid-cents={paidCents}>{eur(paidCents)}</b>{about && estWords && <small>{t('cst5.ofAbout', { eur: estWords })}</small>}</p>
      {cats.length > 0 && <Bubbles items={cats} />}
      <div className="cst-ovgrp">
        {stand && row('stand', stand.cents > 0 ? <UpGlyph size={17} /> : <DownArrowGlyph size={17} />, stand.label,
          <Signed cents={stand.cents} />, onSettle, `is-${balanceSide(stand.cents)}`)}
        {onEstimate && row('estimate', <ReceiptGlyph size={17} />, t('cst.estTitle'), estWords ? <span className="cst-ovv">{estWords}</span> : null, onEstimate)}
        {onDays && row('days', <CalendarGlyph size={17} />, t('cst5.perDay'), perDay ? <span className="cst-ovv">{perDay}</span> : null, onDays)}
        {onShare && row('share', <ShareUpGlyph size={17} />, t('cst.share'), null, onShare)}
      </div>
    </div>
  );
}

/* ── Balances ── */

/**
 * Balances on one centre line (comp v4 section 4): owing to the left, a red
 * bar and a minus; getting back to the right, a green bar and a plus; the
 * name on the other side of the face. The word is said for screen readers.
 */
export function BalanceAxis({ people, net, faces, onPerson, wordOf, children }) {
  const { t } = useI18n();
  const most = Math.max(1, ...people.map((p) => Math.abs(net[p.id] || 0)));
  return (
    <div className="cst-axis">
      <div className="cst-axhead" aria-hidden="true"><span>{t('cst.owes')}</span><span>{t('cst.getsBack')}</span></div>
      <div className="cst-bws cst-sxwrap">
        {people.map((p) => {
          const v = net[p.id] || 0;
          const side = balanceSide(v);
          const name = personName(t, p, people);
          // The longest bar is 64 px (the comp's), the rest by their share of it.
          const bar = v ? <i className="cst-sx-bar" style={{ width: `${Math.max(6, Math.round((Math.abs(v) / most) * 64))}px` }} /> : null;
          const nameEl = <span className="cst-bn">{name}</span>;
          return (
            <Pressable key={p.id} type="button" className={`cst-bw cst-sx is-${side}`} haptic="tick" data-person={p.id} data-net={v} onClick={() => onPerson(p.id)}>
              <span className="cst-sx-l">{side === 'minus' ? <><Signed cents={v} />{bar}</> : nameEl}</span>
              <Face person={p} people={people} faces={faces} size="lg" />
              <span className="cst-sx-r">{side === 'minus' ? nameEl : <>{bar}<Signed cents={v} /></>}</span>
              <span className="sr-only">{`. ${wordOf(p, v)}. ${t('cst.whoPaidWhat', { name })}`}</span>
            </Pressable>
          );
        })}
      </div>
      {children}
    </div>
  );
}

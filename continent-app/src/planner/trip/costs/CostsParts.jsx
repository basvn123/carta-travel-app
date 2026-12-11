/*
 * The Kosten tab's parts in comp v4 (K1 trip overview, phase 5a, sections 3
 * and 4; the owner's notes 47 to 50):
 *
 *   CostsHead    "Paid so far", the figure with its cents smaller, a trail
 *                that climbs to a pole with the estimate on a terracotta
 *                swallowtail flag; the round Overview button top right
 *   CostDay      a day's heading with its total, then its costs: a tinted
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
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { Face, eur, personName } from '../../../auth/mytrips/spend/parts.jsx';
import { ChevGlyph } from '../../../auth/mytrips/spend/icons.jsx';
import { balanceSide } from '../../../lib/costs/costsView.js';
import { haptic } from '../../../lib/haptics.js';
import { splitCents, trailShare, bubbleLayout } from './costsOverview.js';
import { SlidersGlyph, LockSmallGlyph, UpGlyph, DownArrowGlyph, ReceiptGlyph, CalendarGlyph, ShareUpGlyph } from './costGlyphs.jsx';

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

/** A width that follows the element (the trail and the bubbles draw in px, never stretched). */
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

// The trail's curve in comp v4 (a 300 by 44 box), drawn at the real width.
const TRAIL_H = 44;
const POLE = 196 / 300;
const trailPath = (k) => `M4 40 C ${50 * k} 40, ${80 * k} 34, ${110 * k} 30 S ${160 * k} 22, ${196 * k} 10`;

/**
 *   paidCents, estCents   the one Paid so far and its estimate (paidSoFar)
 *   about                 the estimate as words ("~€ 1.702"), '' without one
 *   onOverview, onEstimate
 */
export function CostsHead({ paidCents, estCents, about, onOverview, onEstimate }) {
  const { t } = useI18n();
  const [main, cents] = splitCents(eur(paidCents));
  const share = trailShare(paidCents, estCents);
  const wrap = useRef(null);
  const full = useRef(null);
  const done = useRef(null);
  const [dot, setDot] = useState(null);
  const w = useWidth(wrap);
  const k = w ? w / 300 : 1;
  useLayoutEffect(() => {
    const p = full.current;
    if (!p || !w) return;
    let len = 0;
    try { len = p.getTotalLength(); } catch { len = 0; }
    if (!len) return;
    if (done.current) done.current.style.strokeDasharray = `${len * share} ${len}`;
    const pt = p.getPointAtLength(len * share);
    setDot({ x: pt.x, y: pt.y });
  }, [share, w]);
  const hasEst = estCents > 0 && about;
  const flag = (
    <span className="cst-flag-in"><small>{t('cst.estimate')}</small>{about}</span>
  );
  return (
    <div className="cst-head" data-testid="cst-head">
      <div className="cst-head-r">
        <span className="cst-lbl">{t('cst.paidSoFar')}</span>
        <Pressable type="button" className="cst-ovbtn" haptic="tick" aria-haspopup="dialog" aria-label={t('cst5.overview')}
          data-testid="cst-overview-open" onClick={onOverview}><SlidersGlyph size={20} /></Pressable>
      </div>
      <p className="cst-fig">
        <b className="cst-paid" data-paid-cents={paidCents}>{main}<small>{cents}</small></b>
      </p>
      {hasEst && (
        <div className="cst-trail" ref={wrap}>
          {w > 0 && (
            <svg className="cst-trail-svg" width={w} height={TRAIL_H} viewBox={`0 0 ${w} ${TRAIL_H}`} role="img" aria-label={t('cst.barAria', { paid: eur(paidCents), est: about })}>
              <path ref={full} className="cst-trail-rest" d={trailPath(k)} />
              <path ref={done} className="cst-trail-done" d={trailPath(k)} />
              <path className="cst-trail-pole" d={`M${196 * k} 10V-22`} />
              {dot && <circle className="cst-trail-dot" cx={dot.x} cy={dot.y} r="6" />}
            </svg>
          )}
          <span className="cst-flag" style={{ left: `calc(${POLE * 100}% + 1px)` }}>
            {onEstimate ? (
              <Pressable type="button" className="cst-flag-b cst-est-open" data-testid="cst-est-open" haptic="tick" aria-haspopup="dialog"
                onClick={onEstimate}>{flag}</Pressable>
            ) : flag}
          </span>
        </div>
      )}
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

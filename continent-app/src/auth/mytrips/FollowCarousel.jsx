import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { localTownName } from '../../lib/townNames.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ArrowDownIcon, ArrowUpIcon } from '../../components/Icons.jsx';
import { formatMoney } from '../../lib/money.js';
import { hapticDrag } from '../../lib/haptics.js';
import { deltaSinceStart, followOrder, latest, samePts } from '../../lib/watchStore.js';

/* Prices you follow (K1, reel tabs v2, checkpoint E, commit 7,
   `mytrips-saved.png`, `mytrips-saved-swiped.png`): one card a followed
   price, swiped one at a time. Only the stored points are drawn
   (lib/watchStore): the price on the day it was followed, then one on each
   day the place was opened and the price was new. Nothing in between is
   made up; one point is a price and its unit, no line and no change. */

const KIND_MARK = { stay: HouseIcon.bookedSleep, flight: HouseIcon.wayFly, day: HouseIcon.fillDays };
const toMs = (iso) => { const n = Date.parse(iso || ''); return Number.isFinite(n) ? n : 0; };

/** What is followed, in words: "A bed in Hallstatt", "A day in Bled", or the flight's own label. */
// eslint-disable-next-line react-refresh/only-export-components -- shared with the sheet
export function followTitle(t, item) {
  const place = localTownName(String(item.placeKey || '').replace(/^dest:/, ''), item.label, t.lang);
  if (item.kind === 'stay') return t('mte.followStay', { place });
  if (item.kind === 'day') return t('mte.followDay', { place });
  return item.label;
}

/** The unit the price is in, by what is followed (owner, 2026-12-03: a bed's
 *  price is "a night"): a bed a night, a day a day each, a flight return. */
const UNIT_OF_KIND = { stay: 'watch.unit.night', day: 'watch.unit.dayeach', flight: 'watch.unit.return' };
// eslint-disable-next-line react-refresh/only-export-components -- shared with the sheet
export function followUnit(t, item) {
  if (UNIT_OF_KIND[item.kind]) return t(UNIT_OF_KIND[item.kind]);
  const k = String(item.unitNote || '').replace(/\W+/g, '').toLowerCase();
  return k ? t(`watch.unit.${k}`) : '';
}

/** The stored points on a w x h box: x by the day measured, y by the price
 *  (flat in the middle when it never moved). Pure, for the card and its test. */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper of the card
export function followPoints(pts, w, h, pad = 14) {
  if (!pts?.length) return [];
  const t0 = toMs(pts[0].at);
  const span = Math.max(toMs(pts[pts.length - 1].at) - t0, 1);
  const vals = pts.map((p) => p.eur);
  const hi = Math.max(...vals);
  const lo = Math.min(...vals);
  const flat = hi === lo;
  // The end dot's halo needs room on the right; one point stands there alone.
  const x = (p) => (pts.length === 1 ? w - pad - 8 : pad + ((toMs(p.at) - t0) / span) * (w - 2 * pad - 8));
  const y = (v) => (flat ? h / 2 : pad + ((hi - v) / (hi - lo)) * (h - 2 * pad));
  return pts.map((p) => ({ x: x(p), y: y(p.eur), eur: p.eur, at: p.at }));
}

/** The photo of the place, or the kind's mark on a cream disc. */
export function FollowMark({ item, img = null, size = 40 }) {
  const Mark = KIND_MARK[item.kind] || HouseIcon.fillDays;
  return (
    <span className={`mte-fmark${img ? '' : ' is-icon'}`} style={{ '--mte-fmark': `${size}px` }} aria-hidden="true">
      {img ? <HeroImage url={img.url} city={img.city} iso2={img.cc} className="mte-fmark-img" maxWidth={120} ratio={[1, 1]} sizes={`${size}px`} />
        : <Mark size={Math.round(size * 0.5)} />}
    </span>
  );
}

function FollowCard({ item, img, onOpen }) {
  const { t } = useI18n();
  const pts = samePts(item);
  const now = latest(item)?.eur;
  const delta = deltaSinceStart(item) || 0;
  const one = pts.length < 2;
  const unit = followUnit(t, item);
  const W = 250;
  const H = 62;
  const pos = one ? [] : followPoints(pts, W, H);
  const end = pos[pos.length - 1];
  const Arrow = delta < 0 ? ArrowDownIcon : ArrowUpIcon;
  return (
    <Pressable className="mte-fcard" data-mte="follow" data-pts={pts.length} haptic="tick" onClick={() => onOpen(item)}>
      <span className="mte-fcard-h"><FollowMark item={item} img={img} /><b>{followTitle(t, item)}</b></span>
      {one ? (
        <span className="mte-fcard-big">{formatMoney(now)}{unit && <small>{unit}</small>}</span>
      ) : (
        <>
          <span className="mte-fcard-big">
            <span aria-hidden="true">{delta ? <><Arrow size={30} />{formatMoney(Math.abs(delta))}</> : t('mte.steady')}</span>
            {delta !== 0 && <span className="sr-only">{t(delta < 0 ? 'watch.lower' : 'watch.higher', { price: formatMoney(Math.abs(delta)) })}</span>}
          </span>
          <svg className="mte-fline" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <path className="mte-fline-l" pathLength="1" d={pos.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')} />
            <circle className="mte-fline-halo" cx={end.x} cy={end.y} r="13" />
            {pos.map((p, i) => (
              <circle key={i} className={`mte-fline-p${i === pos.length - 1 ? ' is-end' : i === 0 ? ' is-start' : ''}`}
                cx={p.x} cy={p.y} r={i === pos.length - 1 ? 6.5 : i === 0 ? 5.5 : 3.5} />
            ))}
          </svg>
          <span className="mte-fcard-ft">
            <span>{formatMoney(pts[0].eur)}</span>
            <span><b>{formatMoney(now)}</b>{unit && <small>{unit}</small>}</span>
          </span>
        </>
      )}
    </Pressable>
  );
}

/**
 * The carousel: cards that snap one at a time, the next one peeking, dots
 * under them that follow the swipe. A light tick on each new card.
 *
 *   items    the followed items (useWatched)
 *   imgOf    item -> { url, city, cc } or null: the place's photo
 *   onOpen   opens a card's sheet
 */
export function FollowCarousel({ items: given, imgOf = () => null, onOpen }) {
  const { t } = useI18n();
  const box = useRef(null);
  const [at, setAt] = useState(0);
  // The picture leads with a price that moved and has a line: order only.
  const items = useMemo(() => followOrder(given), [given]);
  const onScroll = () => {
    const el = box.current;
    const card = el?.firstElementChild;
    if (!card) return;
    const step = card.getBoundingClientRect().width + parseFloat(getComputedStyle(el).columnGap || '0');
    const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / step)));
    if (i !== at) { setAt(i); hapticDrag('step'); }
  };
  if (!items.length) return null;
  return (
    <section className="mte-follow" aria-labelledby="mte-follow-h">
      <h2 className="mte-follow-t" id="mte-follow-h">{t('watch.title')}</h2>
      <div className="mte-fcar" ref={box} onScroll={onScroll} data-mte="fcar">
        {items.map((it) => <FollowCard key={it.id} item={it} img={imgOf(it)} onOpen={onOpen} />)}
      </div>
      {items.length > 1 && (
        <div className="mte-fdots" aria-hidden="true">
          {items.map((it, i) => <i key={it.id} className={i === at ? 'is-on' : ''} />)}
        </div>
      )}
    </section>
  );
}

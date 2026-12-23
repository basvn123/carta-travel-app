/*
 * Explore's list for one kind (K1, the final round): the tiles, the filters
 * that are on, the title that is also the sort, the Map button, then cards
 * (by score or match) or rows (any other sort). Both browse tabs draw it, so
 * the six kinds are one screen.
 *
 *   rows     the kind's own rows, already filtered and in order
 *   chips    lane G's row of filters that are on; `filtered` says the title counts
 *   vm(row)  a row as the one card draws it; called for what is drawn only
 *   moveKey  changes when the traveller changed the list: the cards rise in
 *
 * It draws two dozen cards and more as the reader nears the end; the browser
 * skips the drawing of cards off screen (content-visibility).
 */
import React from 'react';
import { ErrorBlock } from '../../../components/StateBlocks.jsx';
import { Button } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useI18n } from '../../../i18n/index.jsx';
import { useHasHeader } from '../../../hooks/useIsDesktop.js';
import { countKey } from '../../../lib/plural.js';
import { StyleRow } from '../../styles/StyleRow.jsx';
import { FrontCard, FrontRow } from './FrontCard.jsx';
import { HEAD_AT, setFront } from './frontStore.js';
import { Ic } from './icons.jsx';
import { prefetchFrontMap } from './mapLazy.js';
import { SortSheet } from './SortSheet.jsx';
import { FrontTiles } from './Tiles.jsx';

const FIRST = 25;   // an odd number: the wide first card, then whole pairs
const MORE = 48;
const RISES = 9;    // the first nine rise in, the rest are there

/** The list's scroller tells the bar when the tiles are out of sight. */
export function usePast(scrollRef, tilesRef, active) {
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!active || !el) return undefined;
    const read = () => {
      const h = tilesRef.current?.offsetHeight || 254;
      setFront({ past: el.scrollTop > h - 64 });
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    return () => { el.removeEventListener('scroll', read); setFront({ past: false }); };
  }, [scrollRef, tilesRef, active]);
}

function Skeletons({ label }) {
  return (
    <div className="xf-grid" role="status" aria-label={label}>
      {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`xf-card xf-bone${i ? '' : ' is-wide'}`} />)}
    </div>
  );
}

export function FrontList({
  kind, onKind, scrollRef, tilesRef,
  rows, vm, count = null, chips = null, filtered = false, sorts = [], sort, onSort, sortAsRows = false,
  onOpen, isFav, onToggleFav, moveKey = '', onMap, mapReady = true,
  loading = false, error = false, onRetry, empty = null, pending = false, note = null, onLink = null, children,
}) {
  const { t, lang } = useI18n();
  const isWide = useHasHeader();
  const [sorting, setSorting] = React.useState(false);
  const [shown, setShown] = React.useState(FIRST);
  // The rise plays for a change the traveller made, never at a first paint.
  const [move, setMove] = React.useState({ key: moveKey, n: 0 });
  if (move.key !== moveKey) {
    setMove({ key: moveKey, n: move.n + 1 });
    setShown(FIRST);
  }
  // A new list starts at its head; one read further up stays where it is.
  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    if (move.n && el && el.scrollTop > HEAD_AT) el.scrollTop = HEAD_AT;
  }, [move.n, scrollRef]);
  const total = rows?.length ?? 0;
  const end = React.useRef(null);
  React.useEffect(() => {
    const el = end.current;
    if (!el || shown >= total) return undefined;
    const io = new IntersectionObserver((es) => {
      if (es[0].isIntersecting) React.startTransition(() => setShown((n) => n + MORE));
    }, { root: scrollRef.current, rootMargin: '1200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, total, scrollRef]);

  const list = React.useMemo(() => (rows || []).slice(0, shown).map((r) => ({ r, m: vm(r) })), [rows, shown, vm]);
  const now = sorts.find((s) => s.key === sort) || sorts[0];
  const n = count ?? total;
  const title = filtered && !error && rows
    ? t(countKey(lang, n, `xf.n.${kind}1`, `xf.n.${kind}`), { n: new Intl.NumberFormat(lang).format(n) })
    : now?.label || t('filters.topRated');
  const risen = (i) => (move.n && i < RISES ? i : null);

  return (
    <>
      <FrontTiles current={kind} onPick={onKind} ref={tilesRef} />
      {chips}
      <div className="xf-head">
        <h2>
          {sorts.length > 1 ? (
            <Pressable className="xf-sort" aria-haspopup="dialog" aria-expanded={sorting} onClick={() => setSorting(true)}
              aria-label={t('xf.sortNow', { name: now.label }) === title ? undefined : `${title}. ${t('xf.sortNow', { name: now.label })}`}>
              <span aria-live="polite">{title}</span><Ic n="down" size={18} w={2.8} />
            </Pressable>
          ) : <span aria-live="polite">{title}</span>}
        </h2>
        {kind === 'places' && isWide && <StyleRow wide />}
        {!isWide && mapReady && (
          <Pressable className="xf-tomap" onClick={onMap} onPointerEnter={prefetchFrontMap} onFocus={prefetchFrontMap}>
            <Ic n="map" size={18} w={2.2} />{t('explore.viewMap')}
          </Pressable>
        )}
      </div>
      {kind === 'places' && !isWide && <StyleRow />}
      {note}
      {error ? (
        <div className="xf-state" role="status"><ErrorBlock message={t('layer.loadFailed')} onRetry={onRetry} retryLabel={t('layer.retry')} /></div>
      ) : loading || !rows ? <Skeletons label={t('card.loading')} /> : total === 0 ? (
        <div className="xf-state" role="status">
          <p>{empty?.line || t(`xf.none.${kind}`)}</p>
          {(empty?.actions || []).map((a) => <Button key={a.label} variant="secondary" onClick={a.onClick}>{a.label}</Button>)}
          {empty?.extra}
        </div>
      ) : (
        <div className={`${sortAsRows ? 'xf-rows' : `xf-grid${shown >= total ? ' is-whole' : ''}`}${pending ? ' is-pending' : ''}`} key={move.n}>
          {list.map(({ r, m }, i) => (sortAsRows
            ? <FrontRow key={m.id} vm={m} onOpen={() => onOpen(m, r)} order={risen(i)} onLink={onLink} />
            : (
              <FrontCard key={m.id} vm={m} onOpen={() => onOpen(m, r)} wide={i === 0 && !isWide} eager={i < 3} order={risen(i)}
                fav={isFav ? isFav(m) : false} onToggleFav={onToggleFav} onLink={onLink} />
            )))}
        </div>
      )}
      <div ref={end} className="xf-end" aria-hidden="true" />
      {children}
      {sorting && <SortSheet options={sorts} value={now.key} onPick={onSort} onClose={() => setSorting(false)} />}
    </>
  );
}

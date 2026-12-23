import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { ScoreArch } from '../../components/ui/ScoreArch.jsx';
import { Button, CarouselArrows } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { usePageArrival } from '../../hooks/usePageArrival.js';
import { ReportProblem } from '../../components/ReportProblem.jsx';
import { usePhotoTop } from '../../lib/photoTop.js';
import { fallbackSrc } from '../../lib/heroImage.js';
import { sampleTopTone } from '../../planner/flow/home/photoTone.js';
import { haptic } from '../../lib/haptics.js';
import { prefersReducedMotion, scrollBehavior } from '../../lib/motion.js';
import { claimShared } from '../../lib/sharedElement.js';
import { OPEN_VRIENDEN } from '../../together/openVrienden.js';
import { useAskSubject, setAskScene } from '../ask/askContext.js';
import { SaveButton } from '../ExploreCards.jsx';
import { AllPhotos, GalleryImg, creditOf } from '../PhotoGallery.jsx';
import { useWide } from '../PageTemplate.jsx';
import { FrameIcon } from './FrameIcon.jsx';
import { flyIn, flyOut } from './flight.js';
import '../../styles/88-place-template.css';
import '../../styles/99-explore-p.css';

/**
 * PlaceFrame (K1, Explore's final round, lane P; owner notes 90 to 100, comp
 * v2 `.x-page`): the one page every place, walk, beach, lake, mountain, ride,
 * country and region opens as.
 *
 * The photo runs to the very top and swipes. The pane rises over it with a
 * grip: pull it down (or tap the photo) and the photo opens with its credit;
 * push it back up and the page returns. On the pane's edge stands the score's
 * arch, which opens why. Then the name, one line about this very place, up to
 * four facts, and the tabs, which stay under the header. The header folds in
 * once the name has gone. At the foot the day price (or the route) and the
 * page's one action; from 1024 px those stand in a card beside the pane.
 *
 *   subject   { kind, id, name, photo, cc }: the guide knows what is open
 *   photos    [{ url, srcSet?, caption?, author?, licence?, page? }]
 *   title, name, iso2, where, line, warn, facts [{ key, icon, value, label }]
 *   rating, onWhy                the arch; no rating, no arch
 *   tabs      [{ key, label, ids: [section ids], node, solo }]: a tab without
 *             a node is not drawn; `solo` hides the one heading in it that
 *             would repeat the tab's own word (it stays for screen readers)
 *   foot      { price: { value, unit, label, onClick }, side: { label, icon,
 *             onClick | href }, go: { label, onClick } }
 *   aside     what the desktop card holds; without it the card is not drawn
 *   frameRef  { goTo(sectionId | tabKey), scroller }
 *   following a map over the whole page (a walk being followed): pane, facts,
 *             tabs and foot step aside
 *   loading   the tabs' place is held by a skeleton
 */

/**
 * A friend's face on a page opens Vrienden (together/openVrienden.js), which
 * lies under every page. So the page steps aside for it, whole and with its
 * place kept, and stands again when Vrienden goes (its history step is gone).
 */
function useStepAside() {
  const [aside, setAside] = React.useState(false);
  React.useEffect(() => {
    const go = () => setAside(true);
    const back = () => { if (!window.history.state?.cartaOverlay) setAside(false); };
    window.addEventListener(OPEN_VRIENDEN, go);
    window.addEventListener('popstate', back);
    return () => { window.removeEventListener(OPEN_VRIENDEN, go); window.removeEventListener('popstate', back); };
  }, []);
  return aside;
}

const PULL_OPEN = 80;
const PULL_SHUT = 56;
const NAV_H = 60;
const LONG_WORD = 10;

function Gallery({ photos, label, claimKey, fallback, open, onToggle, onIndex, galRef }) {
  const { t } = useI18n();
  const wide = useWide();
  const [idx, setIdx] = React.useState(0);
  const [failed, setFailed] = React.useState(() => new Set());
  const [all, setAll] = React.useState(false);
  const claimRef = React.useCallback((el) => { if (claimKey != null) claimShared(el, claimKey); }, [claimKey]);
  const imgs = React.useMemo(() => (photos || []).filter((g) => g?.url && !failed.has(g.url)), [photos, failed]);
  const firstUrl = imgs[0]?.url || '';
  React.useEffect(() => { setIdx(0); galRef.current?.scrollTo?.({ left: 0 }); }, [firstUrl, galRef]);
  const n = imgs.length;
  const at = Math.min(idx, Math.max(0, n - 1));
  React.useEffect(() => { onIndex?.(imgs[at] || null); }, [imgs, at, onIndex]);
  const nudge = (dir) => {
    const el = galRef.current;
    if (el) el.scrollTo({ left: (Math.round(el.scrollLeft / el.clientWidth) + dir) * el.clientWidth, behavior: scrollBehavior() });
  };
  if (!n) {
    return <HeroImage url={null} city={fallback?.city || label} iso2={fallback?.iso2} className="xp-blank" />;
  }
  const credit = creditOf(imgs[at]);
  // At most seven dots; past the seventh photo the last one stays lit.
  const dots = imgs.slice(0, 7);
  return (
    <>
      <div className="xp-gal" ref={galRef} role="group" aria-label={label} tabIndex={n > 1 ? 0 : undefined}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          setIdx((cur) => (cur === i ? cur : Math.min(i, n - 1)));
        }}
        onKeyDown={(e) => {
          const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!dir) return;
          e.preventDefault();
          nudge(dir);
        }}
        onClick={() => { if (wide) setAll(true); else onToggle(); }}>
        {imgs.map((g, i) => (
          <GalleryImg key={g.url} g={g} className="xp-slide" sizes="100vw" maxWidth={1280} alt={g.caption || label}
            imgRef={i === 0 ? claimRef : undefined} eager={i === 0} onError={() => setFailed((s) => new Set([...s, g.url]))} />
        ))}
      </div>
      {n > 1 && (
        <>
          <span className="xp-dots" aria-hidden="true">
            {dots.map((g, i) => <i key={g.url} className={i === Math.min(at, dots.length - 1) ? 'is-on' : ''} />)}
          </span>
          <CarouselArrows className="xp-arrow" index={at} count={n} onStep={nudge} size={18} />
        </>
      )}
      {/* The credit reads on the open photo; it opens every photo with its own
          credit and source, so nothing about a photo is out of reach. */}
      <Pressable className="xp-credit" tabIndex={open || wide ? undefined : -1} aria-hidden={open || wide ? undefined : 'true'}
        onClick={(e) => { e.stopPropagation(); setAll(true); }}>
        {credit ? t('destx.photoCredit', { credit }) : t('destx.photosAll', { n })}
        {credit && <span className="sr-only">{`. ${t('destx.photosAll', { n })}`}</span>}
      </Pressable>
      {all && <AllPhotos imgs={imgs} label={label} onClose={() => setAll(false)} />}
    </>
  );
}

function Facts({ facts }) {
  const { t } = useI18n();
  const list = (facts || []).filter(Boolean).slice(0, 4);
  if (!list.length) return null;
  // One long word ("Ausgezeichnet") takes a wider tile, so it is never cut or
  // set smaller than 12 px; the row keeps equal tiles otherwise.
  const longest = list.map((f) => Math.max(...String(f.value).split(/[\s-]/).map((w) => w.length)));
  const cols = list.length > 2 && Math.max(...longest) > LONG_WORD
    ? longest.map((n) => `minmax(0, ${n > LONG_WORD ? (n / 7.5).toFixed(2) : 1}fr)`).join(' ') : '';
  return (
    <dl className="xp-facts" data-in aria-label={t('detail.keyFacts')} style={cols ? { '--xp-cols': cols } : undefined}>
      {list.map((f) => (
        <div key={f.key} data-fact={f.key}>
          <FrameIcon name={f.icon} />
          <dt>{f.label}</dt>
          <dd style={{ '--n': String(f.value).length }}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PlaceFrame({
  subject, className = '', wrapClass = 'pt-wrap', photos = [], photoFallback = null, claimKey = null, resetKey,
  title, name, iso2 = null, where = '', line = '', warn = null, facts = [],
  rating = null, onWhy = null,
  tabs = [], tab: wanted = null, loading = false,
  foot = null, aside = null, following = false,
  onBack, backLabel = '', onEscape = null, skipEscapeWhen = null,
  fav = false, onFav = null, onShare = null, shareLabel = '', copied = false, copiedLabel = '',
  frameRef = null, children = null,
}) {
  const { t } = useI18n();
  const wide = useWide();
  const pageRef = React.useRef(null);
  const scrollRef = React.useRef(null);
  const heroRef = React.useRef(null);
  const galRef = React.useRef(null);
  const sheetRef = React.useRef(null);
  const footRef = React.useRef(null);
  const navRef = React.useRef(null);
  const tabsRef = React.useRef(null);
  const panesRef = React.useRef(null);
  const h1Ref = React.useRef(null);
  const uid = React.useId();

  const [past, setPast] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [thumb, setThumb] = React.useState(null);
  const shown = React.useMemo(() => tabs.filter((x) => x && x.node), [tabs]);
  const [pick, setPick] = React.useState(wanted);
  const [seen, setSeen] = React.useState(() => new Set());
  const [jump, setJump] = React.useState(null);
  const active = shown.find((x) => x.key === pick)?.key || shown[0]?.key || null;

  const away = useStepAside();
  useAskSubject(away ? null : { photos, ...subject });
  // The guide steps aside for the open photo, and for the numbers of a walk being followed.
  React.useEffect(() => { setAskScene({ photo: open || following }); return () => setAskScene({ photo: false }); }, [open, following]);

  // A new subject in the same page (a neighbour, the next stage): the top, the first tab.
  const lastKey = React.useRef(resetKey);
  React.useLayoutEffect(() => {
    if (lastKey.current === resetKey) return;
    lastKey.current = resetKey;
    setPick(wanted);
    setSeen(new Set());
    setOpen(false);
    setPast(false);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    if (tabsRef.current) tabsRef.current.scrollLeft = 0;
  }, [resetKey, wanted]);

  /* ── Focus and Escape: the open photo folds first, then the page goes ── */
  const arrivalRef = usePageArrival(pageRef, resetKey);
  const escape = () => { if (open) { setOpen(false); return; } (onEscape || onBack)(); };
  useFocusTrap(pageRef, escape, { initialFocusRef: arrivalRef, skipEscapeWhen, enabled: !away });

  /* ── The status bar's strip wears the photo's top tone ── */
  const topUrl = photos[0]?.url || '';
  const [tone, setTone] = React.useState('');
  React.useEffect(() => {
    let live = true;
    setTone('');
    if (topUrl) sampleTopTone(fallbackSrc(topUrl, 120)).then((c) => { if (live) setTone(c || ''); });
    return () => { live = false; };
  }, [topUrl]);
  usePhotoTop(Boolean(topUrl), { tone: tone || '--plan-sand', cls: 'xp-photo-top', photo: heroRef });

  /* ── The flight out of the card and back into it ── */
  const cardRef = React.useRef(null);
  React.useLayoutEffect(() => {
    const page = pageRef.current;
    const hero = heroRef.current;
    // Kept over a mount that runs twice (StrictMode): the press is spent once.
    cardRef.current = flyIn({
      id: claimKey ?? resetKey, page, hero, sheet: sheetRef.current, foot: footRef.current, nav: navRef.current,
    }) || cardRef.current;
    return () => { flyOut({ card: cardRef.current, hero, gone: () => !page?.isConnected }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once a mount: the page flies in and out as one
  }, []);

  /* ── Scrolling: the photo lags behind, the header folds in ── */
  const still = React.useRef(prefersReducedMotion());
  // Following hides the photo and the name, which moves the scroll; stopping
  // puts the reader back where the walk was started from.
  const followRef = React.useRef(following);
  const readAt = React.useRef(0);
  followRef.current = following;
  const didFollow = React.useRef(false);
  React.useLayoutEffect(() => {
    if (didFollow.current && !following && scrollRef.current) scrollRef.current.scrollTop = readAt.current;
    didFollow.current = following;
  }, [following]);
  const onScroll = React.useCallback(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    if (!followRef.current) readAt.current = sc.scrollTop;
    if (galRef.current && !still.current) {
      galRef.current.style.transform = sc.scrollTop > 0 ? `translateY(${Math.round(sc.scrollTop * 0.35)}px)` : '';
    }
    const h = h1Ref.current;
    const nav = navRef.current;
    if (h && nav) {
      const next = h.getBoundingClientRect().bottom <= nav.getBoundingClientRect().bottom + 6;
      setPast((cur) => (cur === next ? cur : next));
    }
  }, []);

  /* ── The photo opens and folds: the pane follows the finger ── */
  const drag = React.useRef(null);
  const openRef = React.useRef(open);
  openRef.current = open;
  const toggle = React.useCallback((next) => {
    const sc = scrollRef.current;
    const v = next ?? !openRef.current;
    if (v === openRef.current) return;
    haptic('tick');
    if (v && sc) { sc.scrollTop = 0; if (galRef.current) galRef.current.style.transform = ''; }
    setOpen(v);
  }, []);
  const beginDrag = React.useCallback((y) => {
    const hero = heroRef.current;
    drag.current = { y, h: hero.offsetHeight, d: 0, open: openRef.current };
    hero.style.transition = 'none';
  }, []);
  const moveDrag = React.useCallback((y) => {
    const g = drag.current;
    if (!g) return;
    g.d = y - g.y;
    const d = g.open ? Math.min(0, g.d) : Math.max(0, g.d);
    heroRef.current.style.height = `${Math.max(120, g.h + d)}px`;
  }, []);
  const endDrag = React.useCallback(() => {
    const g = drag.current;
    drag.current = null;
    const hero = heroRef.current;
    if (!g || !hero) return;
    // The released height stands one frame, so the way home is one movement.
    void hero.offsetHeight;
    hero.style.transition = '';
    hero.style.height = '';
    if (!g.open && g.d > PULL_OPEN) toggle(true);
    else if (g.open && g.d < -PULL_SHUT) toggle(false);
  }, [toggle]);

  React.useEffect(() => {
    const sc = scrollRef.current;
    if (!sc || wide || following) return undefined;
    let s = null;
    const start = (e) => {
      if (e.touches.length !== 1) { s = null; return; }
      const p = e.touches[0];
      s = { x: p.clientX, y: p.clientY, on: false, off: sc.scrollTop > 0 || Boolean(e.target.closest?.('.maplibregl-map, [data-no-pull]')) };
    };
    const move = (e) => {
      if (!s || s.off) return;
      const p = e.touches[0];
      const dx = p.clientX - s.x;
      const dy = p.clientY - s.y;
      if (!s.on) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) || (openRef.current ? dy > 0 : dy < 0) || sc.scrollTop > 0) { s.off = true; return; }
        s.on = true;
        beginDrag(p.clientY);
      }
      if (e.cancelable) e.preventDefault();
      moveDrag(p.clientY);
    };
    const end = () => { if (s?.on) endDrag(); s = null; };
    sc.addEventListener('touchstart', start, { passive: true });
    sc.addEventListener('touchmove', move, { passive: false });
    sc.addEventListener('touchend', end);
    sc.addEventListener('touchcancel', end);
    return () => {
      sc.removeEventListener('touchstart', start);
      sc.removeEventListener('touchmove', move);
      sc.removeEventListener('touchend', end);
      sc.removeEventListener('touchcancel', end);
    };
  }, [wide, following, beginDrag, moveDrag, endDrag]);

  // A mouse or a pen drags the grip itself; a touch is the scroller's (above).
  const dragged = React.useRef(false);
  const gripDown = (e) => {
    dragged.current = false;
    if (e.pointerType === 'touch') return;
    beginDrag(e.clientY);
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    const mv = (m) => { moveDrag(m.clientY); if (Math.abs(drag.current?.d || 0) > 6) dragged.current = true; };
    const up = () => {
      el.removeEventListener('pointermove', mv);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      endDrag();
    };
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  /* ── The tabs ── */
  const stickAt = React.useCallback(() => {
    const sc = scrollRef.current;
    const bar = tabsRef.current;
    const panes = panesRef.current;
    if (!sc || !bar || !panes) return 0;
    return panes.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop
      - bar.offsetHeight - (navRef.current?.offsetHeight || NAV_H);
  }, []);
  const select = React.useCallback((key, { quiet = false } = {}) => {
    const sc = scrollRef.current;
    const at = stickAt();
    setPick(key);
    if (!quiet) haptic('tick');
    // A tab chosen deep in another one starts at its own top.
    if (sc && sc.scrollTop > at) sc.scrollTop = Math.max(0, at);
  }, [stickAt]);
  React.useEffect(() => {
    if (!active) return;
    setSeen((s) => (s.has(active) ? s : new Set([...s, active])));
    const bar = tabsRef.current;
    const on = bar?.querySelector('[aria-selected="true"]');
    if (bar && on && bar.scrollWidth > bar.clientWidth) {
      bar.scrollTo({ left: Math.max(0, on.offsetLeft - 120), behavior: scrollBehavior() });
    }
  }, [active]);
  const onTabKey = (e) => {
    const { key } = e;
    const i = shown.findIndex((x) => x.key === active);
    const last = shown.length - 1;
    const to = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i <= 0 ? last : i - 1, Home: 0, End: last }[key];
    if (to == null) return;
    e.preventDefault();
    select(shown[to].key);
    tabsRef.current?.querySelectorAll('[role="tab"]')[to]?.focus();
  };

  const goTo = React.useCallback((id) => {
    const owner = shown.find((x) => x.key === id || (x.ids || []).includes(id));
    if (!owner) return false;
    setOpen(false);
    select(owner.key, { quiet: true });
    setJump({ id: owner.key === id ? null : id, first: owner.ids?.[0] });
    return true;
  }, [shown, select]);
  React.useEffect(() => {
    if (!jump) return undefined;
    const frame = requestAnimationFrame(() => {
      const sc = scrollRef.current;
      setJump(null);
      if (!sc) return;
      const el = jump.id ? sc.querySelector(`#${CSS.escape(jump.id)}`) : null;
      const bars = (tabsRef.current?.offsetHeight || 0) + (navRef.current?.offsetHeight || NAV_H) + 8;
      const top = el && jump.id !== jump.first
        ? el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - bars : stickAt();
      sc.scrollTo({ top: Math.max(0, top), behavior: scrollBehavior() });
    });
    return () => cancelAnimationFrame(frame);
  }, [jump, stickAt]);
  React.useImperativeHandle(frameRef, () => ({ goTo, scroller: scrollRef }), [goTo]);

  const thumbUrl = thumb?.url ? fallbackSrc(thumb.thumb || thumb.url, 120) : '';
  const long = String(typeof title === 'string' ? title : name || '').length > 15;
  const f = foot || {};
  const sideBody = f.side ? <><FrameIcon name={f.side.icon} size={20} stroke={2.2} />{f.side.label}</> : null;
  const side = !f.side ? null : f.side.href
    ? <a className="xp-side" href={f.side.href} target="_blank" rel="noopener noreferrer">{sideBody}</a>
    : <Pressable className="xp-side" onClick={f.side.onClick}>{sideBody}</Pressable>;

  return (
    <div
      ref={pageRef}
      className={['xp-page pt-page', className, open ? 'is-open' : '', past || following ? 'is-past' : '', following ? 'following' : '', away ? 'is-away' : ''].filter(Boolean).join(' ')}
      style={tone ? { '--xp-tone': tone } : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={name}
      inert={away ? '' : undefined}
    >
      <div className="xp-nav" data-page-bar ref={navRef}>
        <Pressable className="xp-back ipage-back" aria-label={open ? t('xp.photoSmaller') : backLabel}
          onClick={() => { haptic('tick'); if (open) setOpen(false); else onBack(); }}>
          <FrameIcon name="back" size={21} stroke={2.5} />
        </Pressable>
        <span className="xp-title" aria-hidden="true">
          {thumbUrl && <img src={thumbUrl} alt="" decoding="async" />}
          <b>{typeof title === 'string' ? title : name}</b>
        </span>
        <span className="xp-acts ipage-bar-acts">
          {onFav && <SaveButton fav={fav} onToggle={onFav} t={t} name={name} />}
          {onShare && (
            <Pressable className="xp-act" onClick={() => { haptic('tick'); onShare(); }}
              aria-label={copied ? (copiedLabel || t('dest.linkCopied')) : (shareLabel || t('trails.shareLink'))}>
              <FrameIcon name={copied ? 'check' : 'share'} size={20} stroke={2.1} />
            </Pressable>
          )}
        </span>
      </div>

      <div className="xp-scroll pt-scroll" ref={scrollRef} onScroll={onScroll}>
        <div className="xp-hero" ref={heroRef}>
          <Gallery photos={photos} label={name} claimKey={claimKey ?? resetKey} fallback={photoFallback || { city: name, iso2 }}
            open={open} onToggle={toggle} onIndex={setThumb} galRef={galRef} />
        </div>
        <div className="xp-sheet" ref={sheetRef}
          onFocusCapture={(e) => { if (open && !e.target.closest('.xp-grip, .xs-arch, h1')) setOpen(false); }}>
          <Pressable className="xp-grip" aria-expanded={open} aria-label={t(open ? 'xp.photoSmaller' : 'xp.photoBigger')}
            onPointerDown={gripDown}
            onClick={() => { if (dragged.current) { dragged.current = false; return; } toggle(); }} />
          <div className="xp-cols">
            <div className="xp-main">
              <div className="xp-lead">
                {rating && <ScoreArch rating={rating} size="xl" onClick={onWhy || undefined} />}
                <header className="xp-head" data-in>
                  <h1 ref={h1Ref} className={long ? 'is-long' : undefined}>{title || name}</h1>
                  {(where || iso2) && (
                    <p className="xp-where">
                      {iso2 && <CountryFlag country={iso2} size={13} />}
                      <span>{where}</span>
                    </p>
                  )}
                </header>
                {warn}
                {line && <p className="xp-line" data-in>{line}</p>}
                <Facts facts={facts} />
              </div>
              {shown.length > 1 && (
                <div className="xp-tabs" role="tablist" aria-label={t('dest.subnavAria')} ref={tabsRef} data-in onKeyDown={onTabKey}>
                  {shown.map((x) => (
                    <Pressable key={x.key} role="tab" id={`${uid}-t-${x.key}`} data-tab={x.key} aria-selected={x.key === active}
                      aria-controls={`${uid}-p-${x.key}`} tabIndex={x.key === active ? 0 : -1} onClick={() => select(x.key)}>
                      {x.label}
                    </Pressable>
                  ))}
                </div>
              )}
              <div className={`xp-panes ${wrapClass}`} data-in ref={panesRef}>
                {loading && (
                  <div className="xp-sk" aria-busy="true">
                    <span className="sr-only">{t('state.loading')}</span>
                    <i /><i /><i className="is-wide" />
                  </div>
                )}
                {shown.map((x) => ((x.key === active || seen.has(x.key)) ? (
                  <div key={x.key} className={`xp-pane${x.solo ? ' is-solo' : ''}`} role={shown.length > 1 ? 'tabpanel' : undefined}
                    id={`${uid}-p-${x.key}`} data-pane={x.key}
                    aria-labelledby={shown.length > 1 ? `${uid}-t-${x.key}` : undefined} hidden={x.key !== active}>
                    {x.node}
                  </div>
                ) : null))}
              </div>
            </div>
            {wide && aside && !following && <aside className="xp-card" aria-label={name}>{aside}</aside>}
          </div>
        </div>
      </div>

      {!wide && !following && foot && (f.price || side || f.go) && (
        <div className="xp-foot" ref={footRef}>
          {f.price && (
            <Pressable className="xp-price" onClick={f.price.onClick} aria-haspopup="dialog">
              {f.price.label && <span className="sr-only">{`${f.price.label}: `}</span>}
              <b>{f.price.value}</b>
              <span className="xp-unit">{f.price.unit}<FrameIcon name="chev" size={13} stroke={3.2} /></span>
            </Pressable>
          )}
          {side}
          {f.go && <Pressable className="xp-go" onClick={f.go.onClick}>{f.go.label}</Pressable>}
        </div>
      )}
      {children}
    </div>
  );
}

/** What stands in the card on a desktop: the figure and its unit, the page's
 *  own part (the bed and food tiles, the route), then the action. */
export function FrameCard({ price = null, children = null, go = null, after = null }) {
  return (
    <>
      {price && (
        <Pressable className="xp-card-price" onClick={price.onClick} aria-haspopup="dialog">
          <b>{price.value}</b>
          <span>{price.unit}</span>
        </Pressable>
      )}
      {children}
      {go && (
        <Pressable className="xp-go" onClick={go.onClick}>
          {go.label}<FrameIcon name="arrow" size={18} stroke={2.6} />
        </Pressable>
      )}
      {after}
    </>
  );
}

/** The quiet tools at the foot of a page's first tab: the PDF and a report. */
export function PageTools({ onPdf = null, pdfBusy = false, report = null }) {
  const { t } = useI18n();
  if (!onPdf && !report) return null;
  return (
    <div className="xp-util">
      {onPdf && (
        <Button variant="secondary" size="sm" disabled={pdfBusy} aria-busy={pdfBusy || undefined}
          iconStart={<FrameIcon name="dl" size={18} />} onClick={onPdf}>
          {t(pdfBusy ? 'dest.pdfBuilding' : 'dest.pdf')}
        </Button>
      )}
      {report && <ReportProblem item={report} />}
    </div>
  );
}

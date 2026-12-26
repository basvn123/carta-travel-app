/*
 * Explore's filter (K1, the final round; the approved comp's filter.js): one
 * pane for six kinds. On a phone a sheet that rises, from 768 px a panel in
 * the middle with two columns. What a kind can be filtered on is its list in
 * kindDefs.js; this file only draws it.
 *
 *   <FilterSheet kind rows ctx state onChange={(next) => } onClose onShow={(total) => } />
 *
 * The pane counts on its own copy of the state, at every step of a drag. The
 * list behind it hears a change a moment after the last one and as low
 * priority work, so dragging never waits for the list. Every way out hands
 * over what is still pending first.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { prefersReducedMotion, useDialogExit } from '../../lib/motion.js';
import { haptic, hapticDrag } from '../../lib/haptics.js';
import { countKey } from '../../lib/plural.js';
import { countryName } from '../../lib/countryName.js';
import { useI18n } from '../../i18n/index.jsx';
import { FilterDrawing, FilterIcon } from './filterArt.jsx';
import {
  activeCount, counts, definition, drop, dropOne, emptyState, isTouched, kindOf, lowerFirst, monthOf, monthWord,
  rangeWord, setMonth, setRange, spanSteps, stepsSpan, tags, toggleCountry, toggleOption, valueWord,
} from './kindFilters.js';
import seaPhoto from '../../assets/explore/filter-sea.webp';
import lakePhoto from '../../assets/explore/filter-lake.webp';
import mountainsPhoto from '../../assets/explore/filter-mountains.webp';
import islandPhoto from '../../assets/explore/filter-island.webp';
import '../../styles/99-explore-g.css';

const PHOTOS = { sea: seaPhoto, lake: lakePhoto, mountains: mountainsPhoto, island: islandPhoto };
const HAND_OVER = 160;      // ms after the last change
const PULL_SHUT = 110;      // px the head is pulled down before it closes
const FIRST_LANDS = 7;      // and "All countries" is the eighth tile
const KEY_STEPS = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 5, PageDown: -5, Home: -999, End: 999 };

const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* A range ---------------------------------------------------------------- */

const GROW = 450;           // ms a bar takes to its new height (--dur-xg-fold)
const settle = (x) => 1 - (1 - x) ** 4;

/*
 * The bars, on one canvas. As elements they were up to 76 per kind, and the
 * browser worked out the style of each at every change: more than all the
 * counting together. Each bar grows to its new height; a colour turns at once.
 */
function Bars({ bars, from, to, set }) {
  const canvas = React.useRef(null);
  const look = React.useRef({ shown: null, ink: null, frame: 0, away: false, w: 0, h: 0 });
  const paint = React.useRef(null);
  React.useLayoutEffect(() => {
    const el = canvas.current;
    const mind = look.current;
    const most = Math.max(1, ...bars);
    const want = bars.map((v) => (v ? Math.max(0.05, v / most) : 0.02));
    if (!mind.ink) {
      const css = getComputedStyle(el);
      mind.ink = ['--xg-rail', '--xg-bar', '--action'].map((k) => css.getPropertyValue(k).trim());
    }
    const draw = () => {
      // Read once per size: asking the page at every frame makes it lay out again.
      if (!mind.w) { mind.w = el.clientWidth; mind.h = el.clientHeight; }
      const { w, h } = mind;
      const dpr = window.devicePixelRatio || 1;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      const g = el.getContext('2d');
      if (!g || !w) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const wide = (w - 2 * (mind.shown.length - 1)) / mind.shown.length;
      mind.shown.forEach((v, i) => {
        const tall = v * h;
        g.fillStyle = mind.ink[i < from || i > to ? 0 : set ? 2 : 1];
        g.beginPath();
        // The corner is squeezed with the bar, as a scaled element's is.
        g.ellipse(i * (wide + 2) + 3, h - tall + 3 * v, 3, 3 * v, 0, Math.PI, 1.5 * Math.PI);
        g.ellipse(i * (wide + 2) + wide - 3, h - tall + 3 * v, 3, 3 * v, 0, 1.5 * Math.PI, 2 * Math.PI);
        g.lineTo(i * (wide + 2) + wide, h);
        g.lineTo(i * (wide + 2), h);
        g.fill();
      });
    };
    paint.current = draw;
    cancelAnimationFrame(mind.frame);
    const old = mind.shown;
    if (!old || mind.away || prefersReducedMotion() || want.every((v, i) => v === old[i])) { mind.shown = want; draw(); return undefined; }
    draw();
    const t0 = performance.now();
    const step = (now) => {
      const x = Math.min(1, Math.max(0, now - t0) / GROW);
      mind.shown = want.map((v, i) => old[i] + (v - old[i]) * settle(x));
      draw();
      if (x < 1) mind.frame = requestAnimationFrame(step);
    };
    mind.frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(mind.frame);
  }, [bars, from, to, set]);
  React.useEffect(() => {
    if (typeof ResizeObserver !== 'function' || typeof IntersectionObserver !== 'function') return undefined;
    const size = new ResizeObserver(() => { look.current.w = 0; paint.current?.(); });
    size.observe(canvas.current);
    // Scrolled out of the pane a bar takes its height without the walk to it.
    const seen = new IntersectionObserver(([e]) => { look.current.away = !e.isIntersecting; });
    seen.observe(canvas.current);
    return () => { size.disconnect(); seen.disconnect(); };
  }, []);
  return <canvas ref={canvas} className="xg-bars" aria-hidden="true" />;
}

const Range = React.memo(function Range({ range, name, bars, blank = 0, span, put, words }) {
  const { t } = words;
  const track = React.useRef(null);
  const low = React.useRef(null);
  const high = React.useRef(null);
  const [held, setHeld] = React.useState(-1);
  const n = range.edges.length;
  const last = n - 1;
  const [a, z] = spanSteps(range.edges, span);
  const now = React.useRef([a, z]);
  React.useLayoutEffect(() => { now.current = [a, z]; }, [a, z]);

  const move = (which, step) => {
    const [from, to] = now.current;
    const next = which === 0
      ? [Math.max(0, Math.min(step, to)), to]
      : [from, Math.min(last, Math.max(step, from))];
    if (next[0] === from && next[1] === to) return;
    now.current = next;
    hapticDrag('step');
    put(range.id, stepsSpan(range.edges, next[0], next[1]));
  };
  const at = (x) => {
    const box = track.current.getBoundingClientRect();
    return ((x - box.left) / box.width) * n;
  };
  const nearest = (x) => {
    if (range.one) return 0;
    const [from, to] = now.current;
    const p = at(x);
    return Math.abs(p - from) < Math.abs(p - to - 1) || (from === to && p < from) ? 0 : 1;
  };

  const onPointerDown = (e) => {
    if (e.button > 0) return;
    const onTrack = track.current.contains(e.target);
    if (!onTrack && !e.target.closest('.xg-bars')) return;
    const { pointerId: id, clientX: x0, clientY: y0 } = e;
    let which = -1;
    const follow = (x) => move(which, Math.round(at(x)) - which);
    const take = (x) => {
      which = nearest(x);
      (which ? high : low).current?.focus({ preventScroll: true });
      setHeld(which);
      hapticDrag('start');
      follow(x);
    };
    // A finger on the bars may be on its way down the pane: wait until it
    // goes sideways, or lifts where it landed.
    if (onTrack || e.pointerType === 'mouse') { e.preventDefault(); take(x0); }
    const onMove = (m) => {
      if (m.pointerId !== id) return;
      if (which >= 0) follow(m.clientX);
      else if (Math.abs(m.clientX - x0) > 6 && Math.abs(m.clientX - x0) > Math.abs(m.clientY - y0)) take(m.clientX);
    };
    const end = (m) => {
      if (m.pointerId !== id) return;
      if (which < 0 && m.type === 'pointerup' && Math.abs(m.clientY - y0) < 6) take(m.clientX);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (which >= 0) hapticDrag('end');
      setHeld(-1);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const handle = (which) => {
    const step = which ? z : a;
    const edge = which ? step + 1 : step;
    const press = (e) => {
      const { key } = e;
      const by = KEY_STEPS[key];
      if (!by) return;
      e.preventDefault();
      move(which, now.current[which] + by);
    };
    return (
      <Pressable ref={which ? high : low} role="slider" className={`xg-knob${held === which ? ' is-held' : ''}`}
        style={{ left: `${(edge / n) * 100}%` }} aria-orientation="horizontal"
        aria-label={t(which ? 'kf.toAria' : 'kf.fromAria', { name })}
        aria-valuemin={which ? a : 0} aria-valuemax={which ? last : z} aria-valuenow={step}
        aria-valuetext={which && step === last
          ? t('kf.from', { v: valueWord(range, range.edges[last], words) })
          : valueWord(range, range.edges[edge], words)}
        onKeyDown={press} />
    );
  };

  return (
    <div className={`xg-range${span ? ' is-set' : ''}`} data-range={range.id} onPointerDown={onPointerDown}>
      <div className="xg-range-top">
        <h3 className="xg-h">{name}</h3>
        <b className="xg-value">{rangeWord(range, span, words)}</b>
      </div>
      <Bars bars={bars} from={a} to={z} set={!!span} />
      <div ref={track} className="xg-track">
        <u style={{ left: `${(a / n) * 100}%`, right: `${100 - ((z + 1) / n) * 100}%` }} />
        {handle(0)}
        {range.one ? null : handle(1)}
      </div>
      {blank ? <p className="xg-blank">{t(countKey(words.lang, blank, 'kf.noPrice1', 'kf.noPriceN'), { n: new Intl.NumberFormat(words.lang).format(blank) })}</p> : null}
    </div>
  );
});

/* The tiles --------------------------------------------------------------- */

function Options({ look, options, label, state, tally, toggle, t }) {
  const base = look === 'facts' ? 'xg-fact' : `xg-${look}-tile`;
  return (
    <div className={`xg-${look}`} role="group" aria-label={label} style={look === 'drawn' ? { '--xg-n': options.length } : undefined}>
      {options.map((o) => {
        const on = state.on.includes(o.id);
        const none = !on && !tally.option[o.id];
        return (
          <Pressable key={o.id} className={`${base}${none ? ' is-none' : ''}`} haptic="tick" data-o={o.id}
            aria-pressed={on} aria-disabled={none || undefined} onClick={none ? undefined : () => toggle(o.id)}>
            {look === 'drawn' ? <FilterDrawing name={o.id} /> : null}
            {look === 'photos' ? <img src={PHOTOS[o.id]} alt="" /> : null}
            {look === 'facts' && o.icon ? <FilterIcon name={o.icon} /> : null}
            <span>{upperFirst(t(o.labelKey))}</span>
          </Pressable>
        );
      })}
    </div>
  );
}

/** Opens downwards. Nothing inside a closed one takes the focus or a reader's visit. */
function Fold({ open, children }) {
  const box = React.useRef(null);
  React.useLayoutEffect(() => { box.current?.toggleAttribute('inert', !open); }, [open]);
  return <div ref={box} className={`xg-fold${open ? ' is-open' : ''}`}><div>{children}</div></div>;
}

function Lands({ label, state, tally, ctx, toggle, words }) {
  const { t, lang } = words;
  const [all, setAll] = React.useState(false);
  const first = React.useRef(null);
  const [chosen] = React.useState(state.cc);
  // The most first, as counted when the countries came in: a tile never moves
  // under a finger because a filter changed what it holds.
  const known = [...new Set([...tally.country.keys(), ...(ctx.countries || []).map((c) => c.cc)])].sort().join();
  const [sizes, setSizes] = React.useState({ known: null, n: null });
  let { n } = sizes;
  if (sizes.known !== known) {
    n = new Map(tally.country);
    for (const c of ctx.countries || []) n.set(c.cc, Math.max(c.n || 0, n.get(c.cc) || 0));
    setSizes({ known, n });
  }
  const names = React.useMemo(() => {
    const out = [...n.keys()].map((cc) => ({ cc, name: countryName(cc, cc, lang) }));
    if (all) return out.sort((x, y) => x.name.localeCompare(y.name, lang));
    out.sort((x, y) => (chosen.includes(y.cc) - chosen.includes(x.cc)) || n.get(y.cc) - n.get(x.cc));
    return out.length > FIRST_LANDS + 1 ? out.slice(0, FIRST_LANDS) : out;
  }, [n, all, lang, chosen]);
  React.useEffect(() => { if (all) first.current?.focus({ preventScroll: true }); }, [all]);
  return (
    <div className="xg-lands" role="group" aria-label={label}>
      {names.map(({ cc, name }, i) => {
        const on = state.cc.includes(cc);
        // Dimmed only when its rows are here and none is left.
        const none = !on && tally.country.get(cc) === 0;
        return (
          <Pressable key={cc} ref={i === 0 ? first : undefined} className={`xg-fact xg-land${none ? ' is-none' : ''}`}
            haptic="tick" data-c={cc} aria-pressed={on} onClick={() => toggle(cc)}>
            <CountryFlag country={cc} />
            <span>{name}</span>
          </Pressable>
        );
      })}
      {names.length < n.size
        ? <Pressable className="xg-fact xg-all" onClick={() => setAll(true)}><span>{t('kf.allLands')}</span></Pressable>
        : null}
    </div>
  );
}

/* The foot --------------------------------------------------------------- */

/** "Show 1,204 routes", the number running to its new value in nine steps. */
function ShowCount({ kind, total, words }) {
  const { t, lang } = words;
  const out = React.useRef(null);
  const shown = React.useRef(total);
  React.useLayoutEffect(() => {
    const from = shown.current;
    const put = (n) => {
      shown.current = n;
      out.current.textContent = t(countKey(lang, n, `kf.show.${kind}1`, `kf.show.${kind}`), { n: new Intl.NumberFormat(lang).format(n) });
    };
    if (from === total || prefersReducedMotion()) { put(total); return undefined; }
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      put(i >= 9 ? total : Math.round(from + (total - from) * (1 - (1 - i / 9) ** 3)));
      if (i >= 9) clearInterval(timer);
    }, 26);
    return () => clearInterval(timer);
  }, [total, kind, lang, t]);
  return <span ref={out} />;
}

/** The same figure for a screen reader, once it stands still. */
function Spoken({ text }) {
  const [said, setSaid] = React.useState('');
  const seen = React.useRef(text);
  React.useEffect(() => {
    if (seen.current === text) return undefined;
    const timer = setTimeout(() => { seen.current = text; setSaid(text); }, 700);
    return () => clearTimeout(timer);
  }, [text]);
  return <span className="sr-only" role="status">{said}</span>;
}

/* The pane --------------------------------------------------------------- */

/** The head pulls the sheet down; past PULL_SHUT it goes. The panel of a wide
 *  screen says --xg-pull: 0 and stays where it is. */
function usePull(panel, close) {
  const from = React.useRef(null);
  const on = (e) => {
    const el = panel.current;
    if (e.type === 'pointerdown') {
      if (e.button > 0 || e.target.closest('button') || getComputedStyle(el).getPropertyValue('--xg-pull').trim() !== '1') return;
      from.current = e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (from.current == null) return;
    const dy = Math.max(0, e.clientY - from.current);
    if (e.type === 'pointermove') { el.classList.add('is-pulled'); el.style.transform = `translateY(${dy}px)`; return; }
    from.current = null;
    el.classList.remove('is-pulled');
    if (e.type === 'pointerup' && dy > PULL_SHUT) close(); else el.style.transform = '';
  };
  return { onPointerDown: on, onPointerMove: on, onPointerUp: on, onPointerCancel: on };
}

const keyOf = (s) => JSON.stringify([Object.entries(s.r).sort(), s.on, s.m, s.cc, s.not]);

/**
 * The pane's own state, handed to the list a moment later. The list renders it
 * at low priority and may be a change or two behind, on a slow phone by seconds.
 * So `away` keeps what was sent and has not come back yet: a state in it is an
 * echo of the pane, not news. Read as news it undid a quick second tap.
 * Anything else (Back, the When of a trip) wins over what the pane held.
 */
function useOwnState(state, onChange) {
  const [mine, setMine] = React.useState(state);
  const box = React.useRef(null);
  if (!box.current) box.current = { sent: state, now: state, timer: 0, away: [] };
  const tell = React.useRef(onChange);
  React.useLayoutEffect(() => { tell.current = onChange; }, [onChange]);
  React.useLayoutEffect(() => {
    const b = box.current;
    const key = keyOf(state);
    const at = b.away.indexOf(key);
    if (at >= 0) b.away.splice(0, at + 1);
    if (at >= 0 || b.timer || key === keyOf(b.now)) return;
    b.away = [];
    b.sent = state;
    b.now = state;
    setMine(state);
  }, [state]);
  const flush = React.useCallback(() => {
    const b = box.current;
    clearTimeout(b.timer);
    b.timer = 0;
    if (b.sent === b.now) return;
    b.sent = b.now;
    b.away.push(keyOf(b.now));
    React.startTransition(() => tell.current(b.now));
  }, []);
  const change = React.useCallback((fn) => {
    const b = box.current;
    b.now = fn(b.now);
    setMine(b.now);
    clearTimeout(b.timer);
    b.timer = setTimeout(flush, HAND_OVER);
  }, [flush]);
  React.useEffect(() => flush, [flush]);
  return [mine, change, flush];
}

const NO_CTX = {};
const NO_STATE = emptyState();

export function FilterSheet({ kind: asked, rows, ctx = NO_CTX, state = NO_STATE, onChange, onClose, onShow }) {
  const kind = kindOf(asked);
  const def = definition(kind);
  const { t, lang } = useI18n();
  const id = React.useId();
  const panel = React.useRef(null);
  const title = React.useRef(null);
  const [mine, change, flush] = useOwnState(state, onChange);
  const { leaving, close: leave } = useDialogExit(onClose, '--dur-xg-sheet');
  const close = React.useCallback(() => { flush(); leave(); }, [flush, leave]);
  useFocusTrap(panel, close, { initialFocusRef: title, afterPaint: true });
  const pull = usePull(panel, close);
  // A handle let go outside the pane is not a press beside it.
  const pressed = React.useRef(null);

  const tally = React.useMemo(() => counts(rows, kind, mine, ctx), [rows, kind, mine, ctx]);
  const month = monthOf(kind, mine, ctx);
  const factor = ctx.factor || 1;
  const words = React.useMemo(() => ({ t, lang, factor, month }), [t, lang, factor, month]);

  const put = React.useCallback((range, span) => change((s) => setRange(s, range, span)), [change]);
  const toggle = (o) => change((s) => toggleOption(kind, s, o));
  const toggleLand = (cc) => change((s) => toggleCountry(s, cc));
  const pickMonth = (m) => change((s) => setMonth(kind, s, s.m === m ? null : m));

  const more = def.blocks.find((b) => b.more)?.more || [];
  const inUse = (b) => (b.range ? !!mine.r[b.range.id] : b.options.some((o) => mine.on.includes(o.id)));
  // Folded, unless something in it is on already.
  const [unfolded, setUnfolded] = React.useState(() => more.some(inUse));
  const [drawn, setDrawn] = React.useState(unfolded);
  // An option nothing can answer yet stays away, and so does the style match
  // of a traveller without a style.
  const shows = (o, b) => mine.on.includes(o.id)
    || ((!(o.wait || b.wait) || tally.filled.has(o.id)) && (o.live !== 'fitOf' || !!ctx.fitOf));

  const rangeOf = (r) => (
    <Range range={r} name={t(r.id === 'e' && ctx.aTrip ? 'filters.aTrip' : r.labelKey)} bars={tally.bars[r.id]} blank={r.id === 'e' ? tally.blank.e : 0} span={mine.r[r.id]} put={put} words={words} />
  );
  const block = (b) => {
    if (b.months) {
      return (
        <section key="months" className="xg-block">
          <h3 className="xg-h is-over">{t(b.label)}</h3>
          <div className="xg-months" role="group" aria-label={t(b.label)}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <Pressable key={m} className="xg-month" haptic="tick" data-m={m} aria-pressed={month === m || mine.m === m}
                onClick={() => pickMonth(m)}>{monthWord(m, lang)}</Pressable>
            ))}
          </div>
          {b.range ? <Fold open={!!month}>{rangeOf(b.range)}</Fold> : null}
        </section>
      );
    }
    if (b.range) return <section key={b.range.id} className="xg-block">{rangeOf(b.range)}</section>;
    if (b.land) {
      return (
        <section key="land" className="xg-block">
          <h3 className="xg-h is-over">{t(b.land)}</h3>
          <Lands label={t(b.land)} state={mine} tally={tally} ctx={ctx} toggle={toggleLand} words={words} />
        </section>
      );
    }
    const label = t(b.drawn || b.photo || b.facts);
    const options = b.options.filter((o) => shows(o, b));
    if (!options.length) return null;
    return (
      <section key={b.options[0].id} className="xg-block">
        <h3 className="xg-h is-over">{label}</h3>
        <Options look={b.drawn ? 'drawn' : b.photo ? 'photos' : 'facts'} options={options} label={label} state={mine} tally={tally} toggle={toggle} t={t} />
      </section>
    );
  };

  const figure = (n) => new Intl.NumberFormat(lang).format(n);
  const some = isTouched(kind, mine);
  const nothing = !tally.total && activeCount(kind, mine) > 0;
  const fix = nothing ? dropOne(rows, kind, mine, ctx, tally) : null;
  const fixTag = fix && tags(kind, mine, words).find((x) => x.id === fix.id);
  const fixName = fixTag && (fixTag.bare ? `‘${lowerFirst(fixTag.label)}’` : fixTag.label);
  const show = () => {
    if (fix) { change((s) => drop(kind, s, fix.id)); haptic('tick'); return; }
    if (!tally.total) return;
    haptic('confirm');
    close();
    onShow?.(tally.total);
  };

  return createPortal(
    <div className={`xg-scrim${leaving ? ' is-leaving' : ''}`} 
      onPointerDown={(e) => { pressed.current = e.target; }}
      onClick={(e) => { if (e.target === e.currentTarget && pressed.current === e.target) close(); }}>
      <div ref={panel} className={`xg-sheet${some ? ' has-some' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} data-kind={kind}>
        <div className="xg-head" {...pull}>
          <span className="xg-grip" aria-hidden="true" onClick={close} />
          <h2 ref={title} id={id} tabIndex={-1}>{t('kf.title')}</h2>
          <Pressable className="xg-close" aria-label={t('kf.close')} onClick={close}><FilterIcon name="close" size={20} stroke={2.4} /></Pressable>
        </div>
        <div className="xg-body">
          {def.blocks.map((b) => (b.more ? null : block(b)))}
          {more.length ? (
            <section className="xg-more">
              <Pressable className="xg-fact xg-more-door" aria-expanded={unfolded}
                onClick={() => { setDrawn(true); setUnfolded((v) => !v); }}>
                <span>{t('kf.more')}</span><FilterIcon name="down" size={20} stroke={2.4} />
              </Pressable>
              <Fold open={unfolded}><div className="xg-more-in">{drawn ? more.map(block) : null}</div></Fold>
            </section>
          ) : null}
        </div>
        <div className="xg-foot">
          <Pressable className="xg-clear" haptic="tick"
            onClick={() => { change(emptyState); title.current?.focus({ preventScroll: true }); }}>{t('kf.clear')}</Pressable>
          <Pressable className={`xg-show${nothing ? ' is-fix' : ''}`} data-fix={fix?.id} aria-disabled={(!fix && !tally.total) || undefined} onClick={show}>
            {nothing
              ? (fix ? <><span>{t('kf.none')}</span><b>{t('kf.fix', { name: fixName, n: figure(fix.total) })}</b></> : <b>{t('kf.none')}</b>)
              : <ShowCount kind={kind} total={tally.total} words={words} />}
          </Pressable>
          <Spoken text={nothing ? t('kf.none') : t(countKey(lang, tally.total, `kf.show.${kind}1`, `kf.show.${kind}`), { n: figure(tally.total) })} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

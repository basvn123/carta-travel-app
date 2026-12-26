import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { useStopNames } from './useStopNames.js';
import { dayStrip, labelThatFits, openStrip } from './dayStrip.js';

/**
 * A town's bracket under its days. Its words are never cut: the town and its
 * nights, else the nights, else the number with a moon, else the moon. Measured,
 * not guessed: the room and the words change with the width, the language, the
 * font and a name that comes in late. A screen reader always gets the whole.
 * `seen`: the px of the chosen town that a strip that scrolls opens with.
 */
function Bracket({ b, on, name, nights, seen }) {
  const box = useRef(null);
  const sizes = useRef(null);
  const [fit, setFit] = useState(0);
  const labels = [
    <><HouseIcon.pinSolid size={14} aria-hidden="true" /><b>{name}</b><span>{nights}</span></>,
    <span>{nights}</span>,
    <><span>{b.nights}</span><HouseIcon.moon size={12} aria-hidden="true" /></>,
    <HouseIcon.moon size={12} aria-hidden="true" />,
  ];
  useLayoutEffect(() => {
    const el = box.current;
    const all = [...sizes.current.children];
    const measure = () => {
      const css = getComputedStyle(el);
      const room = Math.min(el.clientWidth, seen) - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      // One pixel spare: these widths are rounded, and a page that slides in is scaled.
      setFit(labelThatFits(all.map((x) => x.offsetWidth + 1), room));
    };
    measure();
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver(measure);
    [el, ...all].forEach((x) => ro.observe(x));
    return () => ro.disconnect();
  }, [seen]);
  return (
    <span ref={box} className={`daystrip-bracket${on ? ' is-on' : ''}${fit === 0 || seen < Infinity ? ' is-start' : ''}`} style={{ gridColumn: `${b.from} / ${b.to + 1}` }}
      data-from={b.from} data-to={b.to} data-nights={b.nights}>
      <span className="sr-only">{name}, {nights}</span>
      <span className="daystrip-label" aria-hidden="true">{labels[fit]}</span>
      <span className="daystrip-sizes" aria-hidden="true" ref={sizes}>
        {labels.map((x, i) => <span key={i} className="daystrip-label">{x}</span>)}
      </span>
    </span>
  );
}

/**
 * The strip of days with the towns bracketed under them (K1, reel tabs v2,
 * checkpoint D2+D3, owner note 10: a town's name is tied to the days it
 * covers). One grid: a column a day, the discs on the first row and each
 * town's bracket on the second, spanning exactly its own days; the way home
 * is the last day's small plane. The chosen day (today on the trip, else
 * the first) and its town are terracotta. A map disc ends the strip when
 * there is a map to open.
 *
 *   stopDetails, tripStart   the trip (dayStrip)
 *   chosen                    the day number to mark, 1-based
 *   onMap()                   opens the trip's map; absent hides the disc
 *   onDay(day)                a day disc is a button that opens that day
 *   home                      false: no way-home day (the day planner's strip)
 *   empty                     a Set of day numbers with nothing planned (a dashed ring)
 */
export function DayStrip({ stopDetails, tripStart, chosen = 1, onMap = null, onDay = null, home = true, empty = null }) {
  const { t, lang } = useI18n();
  const strip = dayStrip(stopDetails, tripStart);
  const nameOf = useStopNames(stopDetails);
  // The day planner plans nights, not the way home: `home` false drops that day.
  const days = home ? strip.days : strip.days.slice(0, -1);
  const { brackets } = strip;
  // K1 round 3 (V2, V11): a long trip scrolls; the edge that hides more days
  // fades (a hard cut read as overflow), the pills snap whole, and the
  // chosen day starts in view instead of day 1.
  const wrap = useRef(null);
  const [more, setMore] = useState('');
  const [seen, setSeen] = useState(Infinity);
  const [width, setWidth] = useState(0); // a turned phone or tablet places the strip again; a finger that scrolls does not
  const on = brackets.find((b) => chosen >= b.from && chosen <= b.to);
  const onName = on ? nameOf(stopDetails[on.stop]) : '';
  const measure = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const next = max <= 1 ? '' : `${el.scrollLeft > 1 ? ' has-more-l' : ''}${el.scrollLeft < max - 1 ? ' has-more-r' : ''}`;
    setMore((cur) => (cur === next ? cur : next));
    setWidth(el.clientWidth);
  }, []);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const day = el.querySelector('.daystrip-day.is-on');
    let part = Infinity;
    if (day && el.scrollWidth > el.clientWidth) {
      // An offset counts from the page's drawer, not from the strip, unless the strip is positioned itself.
      const start = day.offsetParent === el ? 0 : el.offsetLeft;
      const span = (x) => ({ from: x.offsetLeft - start, to: x.offsetLeft - start + x.offsetWidth });
      const [one, two] = el.querySelectorAll('.daystrip-day');
      const town = el.querySelector('.daystrip-bracket.is-on');
      const air = town ? parseFloat(getComputedStyle(town).paddingLeft) * 2 + 4 : 0; // its padding, its edges and a pixel spare
      const label = town ? town.querySelector('.daystrip-sizes > *').offsetWidth + air : 0;
      const at = openStrip({ client: el.clientWidth, total: el.scrollWidth, step: two.offsetLeft - one.offsetLeft, day: span(day), town: span(town || day), label: town && label <= town.offsetWidth ? label : 0 });
      el.scrollLeft = at.left;
      if (town && at.seen < town.offsetWidth) part = at.seen;
    }
    setSeen(part);
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [chosen, days.length, onName, width, measure]);
  if (!days.length) return null;
  const fmt = (iso, opts) => {
    try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)); } catch { return ''; }
  };
  const last = days[days.length - 1];
  return (
    <div className={`daystrip-wrap${more}`} ref={wrap} onScroll={measure}>
      {/* On a phone the days share the width (judgement trips 2); past nine
          a day would be under 36 px, so a long trip scrolls instead. */}
      <div className={`daystrip${days.length > 9 ? ' is-long' : ''}`} style={{ '--days': days.length }} role="group" aria-label={t('tp.strip.label')}>
        {days.map((d) => {
          const week = d.iso ? fmt(d.iso, { weekday: 'short' }) : '';
          const num = d.iso ? fmt(d.iso, { day: 'numeric' }) : String(d.n);
          const full = d.iso ? fmt(d.iso, { weekday: 'long', day: 'numeric', month: 'long' }) : t('itin.dayN', { n: d.n });
          const cls = `daystrip-day${d.n === chosen ? ' is-on' : ''}${empty?.has(d.n) ? ' is-empty' : ''}`;
          const inner = (
            <>
              <span className="daystrip-week" aria-hidden="true">{week}</span>
              <b className="daystrip-num" aria-hidden="true">{num}</b>
              <span className="sr-only">{full}</span>
            </>
          );
          return onDay ? (
            <Button key={d.n} variant="quiet" haptic="tick" className={cls} style={{ gridColumn: d.n }} aria-current={d.n === chosen ? 'date' : undefined} onClick={() => onDay(d)}>{inner}</Button>
          ) : (
            <span key={d.n} className={cls} style={{ gridColumn: d.n }} aria-current={d.n === chosen ? 'date' : undefined}>{inner}</span>
          );
        })}
        {brackets.map((b) => (
          <Bracket key={`${b.stop}-${b.from}`} b={b} on={on === b} name={nameOf(stopDetails[b.stop])} seen={on === b ? seen : Infinity}
            nights={t(b.nights === 1 ? 'tp.strip.night1' : 'pf.nightsN', { n: b.nights })} />
        ))}
        {home && <span className="daystrip-bracket is-home" style={{ gridColumn: last.n }} title={t('itin.secGetHome')}>
          <HouseIcon.flight size={14} aria-hidden="true" />
          <span className="sr-only">{t('itin.secGetHome')}</span>
        </span>}
        {onMap && (
          <span className="daystrip-map" style={{ gridColumn: days.length + 1 }}>
            <IconButton tone="surface" className="tpg-disc daystrip-mapbtn" label={t('saved.mapExpand')} haptic="tick" onClick={onMap}>
              <HouseIcon.dockExplore size={18} />
            </IconButton>
          </span>
        )}
      </div>
    </div>
  );
}

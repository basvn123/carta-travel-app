import React, { useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Field } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ArrowDownIcon, ArrowUpIcon } from '../../components/Icons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { formatMoney } from '../../lib/money.js';
import { CardMenu } from './parts.jsx';

/** A name on the photo wraps between words only, never inside one (owner
 *  2026-12-09: "never split"): hyphens become non-breaking, and the longest
 *  word picks the size so it fits the photo's width whole. */
const keepWhole = (v) => String(v || '').replace(/-/g, '‑');
const nameSize = (v) => {
  const s = String(v || '');
  const word = Math.max(0, ...s.split(/\s+/).map((w) => w.length));
  if (word > 13 || s.length > 34) return ' is-xs';
  if (word > 11 || s.length > 26) return ' is-long';
  if (word > 9 || s.length > 16) return ' is-mid';
  return '';
};

/** The words on the photo always fit it whole (owner 2026-12-09: "the flag of Oostenrijk gets cut off, the
 *  image is not clean"). The size classes above are a first guess; this measures what the reader really
 *  gets (the font, the width, the phone's text size) and steps the name and the line under it down,
 *  through `--fit`, until no line runs wider than the photo. */
function useFitOnPhoto(ref, key) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let width = -1;
    const fit = () => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      let s = 1;
      el.style.setProperty('--fit', '1');
      const over = () => [...el.children].some((c) => c.scrollWidth > c.clientWidth + 1);
      while (s > 0.62 && over()) {
        s = Math.round((s - 0.06) * 100) / 100;
        el.style.setProperty('--fit', String(s));
      }
    };
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    // A web font that arrives later is wider or narrower than the fallback: measure again.
    let live = true;
    document.fonts?.ready?.then(() => { if (live) { width = -1; fit(); } });
    return () => { live = false; ro?.disconnect(); };
  }, [ref, key]);
}

/**
 * One card for every list (K1, owner 2026-12-09, round 7 direction A,
 * approved): shared, ordinary, trails and past trips alike.
 *
 * The photo is one fixed size on every card and stays whole: its name (or a
 * walk's area) at its foot, the flags with the country or month under it,
 * and one quiet control in its top right corner (the heart, the select tick,
 * the adder's face or who came along). The column beside it is type only and
 * never taller than the photo: the figure first (the loudest thing on the
 * card) with an optional badge, the notes and the menu on its row, what it
 * means and the insight (`head`, `children`), the figures with their icons
 * (`mid`), then the action row (votes and faces) when there is one.
 *
 *   pill      the figure at the column's top (Notch, PricePill, KmNotch)
 *   badge     a node beside the figure (a past trip's grade ring)
 *   corner    a node for the photo's top right (heart, tick, faces)
 *   photoTitle a walk's area: the photo shows it and the walk's own name heads the column
 *   head, mid the column's top and middle groups
 *   notes     { n, onOpen, label } for the notes button
 */
export function ListCard({
  id, img, title, iso2, sub = '', onOpen, pill = null, badge = null, corner = null, head = null, mid = null, children = null, acts = null,
  notes = null, menuActions = [], onRemove, removeLabel, on = false, wrap = null, after = null, media = null, className = '', flags = null,
  photoTitle = '', short = false,
}) {
  const { t } = useI18n();
  // A walk's own name heads the column; it too wraps between words only.
  const leadText = <><span aria-hidden="true">{keepWhole(title)}</span><span className="sr-only">{title}</span></>;
  const nameNode = onOpen ? <Pressable onClick={onOpen}>{leadText}</Pressable> : <span>{leadText}</span>;
  const onPhoto = photoTitle || title;
  // Each flag sits in a frame of whole pixels that rounds and rings it (owner 2026-12-09, iPhone: "the blue
  // part of the French flag is not on it"). Safari drew a rounded, ringed SVG of fractional size about 2 px
  // off inside its own box, cutting the left edge; the frame clips, the SVG only fills it.
  const flagFrame = (c) => <span key={c} className="mte-lc-flag"><CountryFlag country={c} size={14} /></span>;
  const flagNodes = flags ? flags.map(flagFrame) : iso2 ? flagFrame(iso2) : null;
  // The visible name keeps its words whole; a screen reader reads the plain title.
  const shown = <><span aria-hidden="true">{keepWhole(onPhoto)}</span><span className="sr-only">{onPhoto}</span></>;
  const placeRef = useRef(null);
  useFitOnPhoto(placeRef, `${onPhoto}|${sub}|${flags ? flags.join() : iso2 || ''}`);
  return (
    <div {...wrap} className={`mte-lc${on ? ' is-on' : ''}${short ? ' is-short' : ''}${className ? ` ${className}` : ''}`} data-mte="lcard">
      <article className="mte-lc-in" aria-labelledby={`mte-lc-${id}`}>
        <div className="mte-lc-ph">
          <span className="mte-lc-media" onClick={onOpen} aria-hidden="true">
            {media || <HeroImage url={img} city={title} iso2={iso2} className="mte-lc-img" maxWidth={480} ratio={[3, 4]} sizes="136px" />}
          </span>
          {corner && <span className="mte-lc-tl">{corner}</span>}
          <div className="mte-lc-place" ref={placeRef}>
            {photoTitle ? (
              <p className={`mte-lc-name${nameSize(onPhoto)}`}>{shown}</p>
            ) : (
              <h4 className={`mte-lc-name${nameSize(onPhoto)}`} id={`mte-lc-${id}`}>
                {onOpen ? <Pressable onClick={onOpen}>{shown}</Pressable> : shown}
              </h4>
            )}
            {(sub || flagNodes) && <p className="mte-lc-sub">{flagNodes}{sub && <span>{sub}</span>}</p>}
          </div>
        </div>
        <div className="mte-lc-tx">
          <div className="mte-lc-top">
            <div className="mte-lc-hd">
              {/* With a figure, its row holds only the figure and the controls; the lines under it take the full width. */}
              <div className="mte-lc-head">
                {pill || (
                  <>
                    {photoTitle && <h4 className="mte-lc-lead" id={`mte-lc-${id}`}>{nameNode}</h4>}
                    {head}
                  </>
                )}
              </div>
              {badge}
              {/* Round 8: the notes sit by the menu on the figure's row, so they are never pushed and the column stays within the photo. */}
              {notes && <NotesButton {...notes} />}
              {(menuActions.length > 0 || onRemove) && (
                <CardMenu actions={menuActions} onRemove={onRemove} removeLabel={removeLabel} title={title} label={t('mte.moreFor', { name: title })} />
              )}
            </div>
            {pill && photoTitle && <h4 className="mte-lc-lead" id={`mte-lc-${id}`}>{nameNode}</h4>}
            {pill && head}
            {children}
          </div>
          {/* The facts stand on the ground, no panel round them (owner 2026-12-22, note 86 (15)); empty, it does not show. */}
          {mid && <div className="mte-lc-mid">{mid}</div>}
          {acts && (
            <div className="mte-lc-acts no-notes">
              <div className="mte-lc-social">{acts}</div>
            </div>
          )}
        </div>
      </article>
      {after}
    </div>
  );
}

/** The card's figure, at the top of the column (round 7: the photo is never
 *  cut for it; before, a notch cut into the photo's corner held it). */
export function Notch({ children, none = false, text = '' }) {
  // A long amount steps down so it never reaches the notes and the menu on its row (comp: 7 signs at 34 px).
  return <span className={`mte-lc-fig${none ? ' is-none' : ''}`} style={text.length > 7 ? { '--k': (7 / text.length).toFixed(3) } : undefined} data-mte="fig">{children}</span>;
}

/** The day figure in the notch; "Not yet" when the place has none. */
export function PricePill({ value, unit = '' }) {
  const { t } = useI18n();
  if (!Number.isFinite(value)) return <Notch none>{t('mte.notYet')}</Notch>;
  return (
    // The unit is said once, as the column's first line; here only for a screen reader.
    <Notch text={formatMoney(value)}><b className="num">{formatMoney(value)}</b>{unit && <span className="sr-only">{unit}</span>}</Notch>
  );
}

/** A walk's distance in the notch. */
export function KmNotch({ km }) {
  const { t, lang } = useI18n();
  if (!Number.isFinite(km)) return null;
  return <Notch><b className="num">{fmtKm(km, lang)}</b><small>{t('mt.statKm')}</small></Notch>;
}

/** The round button on the photo's top left: the heart (remove), or the tick in Select. */
export function PhotoButton({ kind = 'heart', on = false, disabled = false, label, onClick }) {
  return (
    <Pressable className={`mte-lc-pbtn is-${kind}${on ? ' is-on' : ''}`} haptic={kind === 'heart' ? 'confirm' : 'tick'}
      aria-pressed={kind === 'tick' ? on : undefined} disabled={disabled} aria-label={label} onClick={onClick}>
      <i aria-hidden="true">{kind === 'heart' ? <HouseIcon.heartSolid size={18} /> : on ? <HouseIcon.check size={18} /> : null}</i>
    </Pressable>
  );
}

/** Line icons drawn for the card (owner 2026-12-09: "better icons for bed and food"), 2 px on a 24 grid. */
const LINE = {
  bed: <><path d="M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.8" /></>,
  food: <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-1.7 1-2.5 3-2.5 6v3H17V3zM17 12v9" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  climb: <><path d="M3.5 18l5.5-5.5 4 4 7-7" /><path d="M15 9.5h5v5" /></>,
  peak: <><path d="M3 19.5L10 8l3.5 5.8 2-3 5.5 8.7z" /><path d="M10 8V3.5l3.5 1.3L10 6" /></>,
  moon: <path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z" />,
  lake: <><path d="M4 13l4.5-6.5 3 4 2-2.5 4.5 5" /><path d="M3 17c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0M6 20.5c1-.6 2-.6 3 0s2 .6 3 0 2-.6 3 0" /></>,
  // The notes: a speech bubble with two lines of text, or with a plus while there is none yet.
  note: <><path d="M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v7.5a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 3.5V17h-2A2.5 2.5 0 0 1 3 14.5V7a2.5 2.5 0 0 1 2.5-2.5z" /><path d="M7.5 9.2h9M7.5 12.4h5.5" /></>,
  noteAdd: <><path d="M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v7.5a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 3.5V17h-2A2.5 2.5 0 0 1 3 14.5V7a2.5 2.5 0 0 1 2.5-2.5z" /><path d="M12 7.8v5.4M9.3 10.5h5.4" /></>,
  people: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.8c1.7.6 2.7 2.2 3 4.7" /></>,
};
export function LineIcon({ name, size = 22 }) {
  return (
    <svg className="mte-lc-li" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{LINE[name]}</svg>
  );
}

/** One figure with its icon, the column's middle group: no tile, no label. */
export function Fig({ icon, children, quiet = false }) {
  return <span className={`mte-lc-p${quiet ? ' is-quiet' : ''}`}><LineIcon name={icon} />{children}</span>;
}

/** "2nd", "2e", "2." : the ordinal each language prints before "cheapest". */
function ordinal(n, lang) {
  if (lang === 'en') {
    const r = n % 100;
    const s = r >= 11 && r <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
    return `${n}${s}`;
  }
  if (lang === 'de') return `${n}.`;
  if (lang === 'es' || lang === 'it') return `${n}º`;
  return `${n}e`;
}

/**
 * Where this place's day figure stands in its list (owner 2026-12-09: "make
 * the price insightful"): cheapest, priciest or the nth cheapest of n, then a
 * track from the list's lowest to its highest figure with every other place
 * as a small dot and this one lit. Only places with a figure take part.
 *
 *   rank  { pos, n, lo, hi, at, others } from priceRanks()
 */
export function PriceRank({ rank, listName = '', unit = '', part = 'both' }) {
  const { t, lang } = useI18n();
  // Without a rank (fewer than two figures) the line still says the unit, once.
  // The unit is the column's first line, reading on from the figure; the rank under it. Round 9 C (owner
  // 2026-12-09) splits them: part "unit" heads the column under the figure, part "rank" opens the facts block.
  const showUnit = unit && part !== 'rank';
  if (!rank || part === 'unit') return showUnit ? <p className="mte-lc-unit">{unit}</p> : null;
  const line = rank.cheapest ? t('mt.rankCheapest') : rank.priciest ? t('mt.rankPriciest') : t('mt.rankNth', { nth: ordinal(rank.pos, lang) });
  return (
    <>
      {showUnit && <p className="mte-lc-unit">{unit}</p>}
      <p className="mte-lc-rank">
        <b>{line}</b>
        <span className="sr-only">{listName ? t('mt.rankOfIn', { n: rank.n, list: listName }) : t('mt.rankOf', { n: rank.n })}</span>
      </p>
    </>
  );
}

/** The track under the rank: lowest to highest, this place lit. */
export function PriceMeter({ rank }) {
  if (!rank) return null;
  return (
    <div className="mte-lc-meter" aria-hidden="true">
      <span className="num">{formatMoney(rank.lo)}</span>
      <span className="mte-lc-track">
        {rank.others.map((f, i) => <i key={i} style={{ left: `${f * 100}%` }} />)}
        <i className="is-me" style={{ left: `${rank.at * 100}%` }} />
      </span>
      <span className="num">{formatMoney(rank.hi)}</span>
    </div>
  );
}

/**
 * The day split in two (owner 2026-12-22, comp phone 05): bed and food as two
 * rows, the icon on the left and the amounts lined up on the right. The parts
 * are whole units that add up to the day figure exactly.
 */
export function DaySplit({ day, bed, guess = false }) {
  const { t } = useI18n();
  if (!Number.isFinite(day) || !Number.isFinite(bed)) return null;
  const total = Math.round(day);
  const b = Math.min(Math.max(Math.round(bed), 0), total);
  const f = total - b;
  const said = guess ? t('price.bedGuessSub', { bed: t('mt.partBed') }) : t('mt.partBed');
  return (
    <p className="mte-lc-parts">
      <Fig icon="bed"><b className="num">{formatMoney(b)}</b><span className="sr-only">{said}</span></Fig>
      <Fig icon="food"><b className="num">{formatMoney(f)}</b><span className="sr-only">{t('mt.partFood')}</span></Fig>
    </p>
  );
}

/**
 * How the price moved since you saved it (owner 2026-12-22, note 86 (15)): the
 * good news leads. Cheaper wears the terracotta disc; dearer says so with the
 * arrow up on a quiet disc.
 *
 *   move  the difference in the unit the figure uses, negative is cheaper
 */
export function PriceMove({ move, date = '' }) {
  const { t } = useI18n();
  if (!move) return null;
  const price = formatMoney(Math.abs(move));
  const line = t(move < 0 ? 'mte.cheaperBy' : 'mte.dearerBy', { price });
  const Arrow = move < 0 ? ArrowDownIcon : ArrowUpIcon;
  return (
    <div className={`mte-lc-move${move < 0 ? '' : ' is-up'}`} data-mte="move">
      <i aria-hidden="true"><Arrow size={20} /></i>
      <p aria-hidden="true" style={line.length > 17 ? { '--k': (17 / line.length).toFixed(3) } : undefined}>
        <b className="num">{line}</b>
        <span>{t('mte.sinceSaved')}</span>
      </p>
      <span className="sr-only">{t(move < 0 ? 'mt.lowerSince' : 'mt.higherSince', { price, date })}</span>
    </div>
  );
}

const fmtKm = (km, locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: km < 10 ? 1 : 0 }).format(km);

/** A walk's time as "3 h 20" or "45 min". */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper shared by the list cards
export function walkTime(t, mins) {
  if (!Number.isFinite(mins) || mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (!h) return t('mt.mins', { m });
  return m ? t('mt.hoursMins', { h, m: String(m).padStart(2, '0') }) : t('mt.hours', { h });
}

const KIND_ICON = { lake: 'lakes', beach: 'beaches', mountain: 'mountains', trail: 'trails', cycle: 'cycling', region: 'map', journey: 'route', trip: 'route' };

/** A saved thing with no figure of its own says its kind, with its icon (no empty column). */
export function KindHead({ kind, label }) {
  if (!label) return null;
  if (kind === 'lake') return <p className="mte-lc-kind"><LineIcon name="lake" size={22} />{label}</p>;
  const I = HouseIcon[KIND_ICON[kind]] || HouseIcon.pin;
  return <p className="mte-lc-kind"><I size={20} />{label}</p>;
}

/** A trail's grade: its word, then a line of four steps lit as far as it goes. */
export function TrailGrade({ level }) {
  const { t } = useI18n();
  const step = { easy: 1, moderate: 2, hard: 3, very_hard: 4 }[level];
  if (!step) return null;
  const word = level === 'very_hard' ? t('dest.diff.hard') : t(`dest.diff.${level}`);
  return (
    <div className="mte-lc-grade">
      <p className="mte-lc-rank"><b>{word}</b></p>
      <Segs n={4} on={step} />
    </div>
  );
}

/** A line of short steps, the first `on` lit (a walk's grade of 4, a trip's of 10). */
export function Segs({ n, on }) {
  return <span className="mte-lc-segs" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i < on ? 'is-on' : ''} />)}</span>;
}

/** A walk's own figures (the distance stands in the notch): its time, climb
 *  and highest point, each with its icon, only those the layer measured. */
export function TrailStats({ stats }) {
  const { t, lang } = useI18n();
  if (!stats) return null;
  const n = (v) => new Intl.NumberFormat(lang).format(Math.round(v));
  const figs = [
    Number.isFinite(stats.mins) && stats.mins > 0 && { k: 'clock', v: walkTime(t, stats.mins), sr: '' },
    Number.isFinite(stats.up) && { k: 'climb', v: `${n(stats.up)} m`, sr: t('mt.statUp') },
    Number.isFinite(stats.top) && { k: 'peak', v: `${n(stats.top)} m`, sr: t('mt.statTop') },
  ].filter(Boolean);
  if (!figs.length) return null;
  return (
    <p className="mte-lc-parts">
      {figs.map((f) => <Fig key={f.k} icon={f.k}><b className="num">{f.v}</b>{f.sr && <span className="sr-only">{f.sr}</span>}</Fig>)}
    </p>
  );
}

/** The notes as one button with their number (owner 2026-12-09: "a button you tap and the notes open, to save space"). */
export function NotesButton({ n = 0, onOpen, label }) {
  return (
    // Owner 2026-12-09 ("redesign its UI, way nicer, the same space"): a speech bubble; with notes, the bubble
    // and the count share one small tinted chip, so they read as one; without, a quiet bubble with a plus.
    <Pressable className={`mte-lc-notes${n ? ' has-n' : ' is-empty'}`} data-mte="notes" haptic="tick" aria-label={label} onClick={onOpen}>
      <span className="mte-lc-nchip">
        <LineIcon name={n ? 'note' : 'noteAdd'} size={18} />
        {n > 0 && <b className="num" aria-hidden="true">{n}</b>}
      </span>
    </Pressable>
  );
}

/**
 * The notes of one place, in a sheet of their own: the note as a bubble
 * (the traveller's own in the terracotta), Edit to change it, and the
 * writing line at the foot. Saving an empty line clears the note, as the
 * old field did.
 *
 *   mine   the note is the traveller's own (a private list)
 *   who    the name over a note that is not the traveller's own, if known
 */
export function NotesSheet({ title, iso2, img, listName = '', note = '', mine = true, who = '', max = 140, onSave, onClose }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(!note);
  const [draft, setDraft] = useState(note || '');
  const save = (e) => {
    e.preventDefault();
    onSave(draft.trim());
    if (draft.trim()) setEditing(false);
    else onClose();
  };
  return (
    <SheetShell title={t('mt.notes')} onClose={onClose} labelId="mte-notes-title" width={460} className="mte-menu-sheet mte-notes-sheet">
      <div className="mte-notes-head">
        <span className="mte-notes-th" aria-hidden="true"><HeroImage url={img} city={title} iso2={iso2} className="mte-notes-img" maxWidth={160} ratio={[1, 1]} sizes="48px" /></span>
        <p className="mte-notes-where"><b>{title}</b>{iso2 && <CountryFlag country={iso2} size={12} />}{listName && <small>{listName}</small>}</p>
      </div>
      {note && !editing && (
        <div className={`mte-notes-msg${mine ? ' is-mine' : ''}`}>
          <p className="mte-notes-bub">
            {(mine || who) && <small>{mine ? t('mt2.you') : who}</small>}
            {note}
          </p>
          <Button variant="quiet" size="sm" iconStart={<HouseIcon.edit size={16} />} onClick={() => { setDraft(note); setEditing(true); }}>{t('mt.editNote')}</Button>
        </div>
      )}
      {!note && !editing && <p className="mte-notes-none">{t('mt.notesNone')}</p>}
      {editing && (
        <form className="mte-notes-form" onSubmit={save}>
          <Field label={t(note ? 'mt.editNote' : 'mt.writeNote')} hideLabel value={draft} maxLength={max}
            placeholder={t('mt.writeNote')} onChange={(e) => setDraft(e.target.value)} autoFocus />
          <Pressable type="submit" className="mte-notes-send" haptic="confirm" aria-label={t('mt.saveNote')} disabled={!draft.trim() && !note}>
            <HouseIcon.send size={20} />
          </Pressable>
        </form>
      )}
    </SheetShell>
  );
}

/**
 * Each priced place's standing in its list: position from the cheapest, the
 * count, the lowest and highest figure, its own spot on the track (0 to 1)
 * and everyone else's. Places without a figure take no part; a list with
 * fewer than two figures has no ranks.
 *
 *   items  [{ key, fig }]
 */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper shared by the Saved tab
export function priceRanks(items) {
  const priced = items.filter((x) => Number.isFinite(x.fig)).sort((a, b) => a.fig - b.fig);
  const out = new Map();
  if (priced.length < 2) return out;
  const lo = priced[0].fig;
  const hi = priced[priced.length - 1].fig;
  const span = hi - lo || 1;
  const at = (v) => (hi === lo ? 0.5 : (v - lo) / span);
  // Equal figures share a place: the position counts only the cheaper ones.
  const pos = (v) => 1 + priced.filter((y) => Math.round(y.fig) < Math.round(v)).length;
  priced.forEach((x) => {
    out.set(x.key, {
      pos: pos(x.fig), n: priced.length, lo, hi, at: at(x.fig),
      cheapest: Math.round(x.fig) === Math.round(lo), priciest: Math.round(x.fig) === Math.round(hi) && Math.round(hi) !== Math.round(lo),
      others: priced.filter((y) => y.key !== x.key).map((y) => at(y.fig)),
    });
  });
  return out;
}

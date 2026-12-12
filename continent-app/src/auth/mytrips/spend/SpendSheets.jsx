/*
 * The Uitgaven page's sheets (G15), one shell and nine bodies: add,
 * confirm (Klopt dit?), detail, all, nudge (Por), listen, which, scan and
 * receipt. The shell rises once on the house sheet curve and stays mounted
 * while its body changes (add to confirm, all to detail), so only the part
 * that changed moves. It closes on the scrim, Escape or a swipe down from
 * its top, after the same curve back down.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { Button } from '../../../components/ui/index.js';
import { useI18n } from '../../../i18n/index.jsx';
import { useFocusTrap } from '../../../hooks/useFocusTrap.js';
import { prefersReducedMotion } from '../../../lib/motion.js';
import { CURRENCIES, EUR_RATES } from '../../../lib/currency.js';
import { DAY_CATS, ME, splitEqual, splitFromAmounts, makeSpend, draftRateOf } from '../../../lib/spend/model.js';
import { CAT_MARK, Face, SpendRow, eur, formatIn, personName } from './parts.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { PencilIcon } from '../../../components/Icons.jsx';
import {
  CamGlyph, CheckGlyph, ChatGlyph, CopyGlyph, DownGlyph, KeysGlyph, LinkGlyph, LockGlyph, MicGlyph,
  ShareGlyph, SmsGlyph,
} from './icons.jsx';
import { troubleKeys } from './device.js';

const SHEET_MS = 420;

/**
 * The sheet shell. `kind` may change while it is open; the shell itself does
 * not re-mount, so the rise plays once. `onClose` runs after the way down.
 */
export function Sheet({ kind, dark = false, label, onClose, closeRef, children }) {
  const { t } = useI18n();
  const panelRef = useRef(null);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  const drag = useRef({ id: null, y0: 0, dy: 0 });
  const close = React.useCallback(() => {
    if (leaving) return;
    if (prefersReducedMotion()) { onClose(); return; }
    setLeaving(true);
    timer.current = setTimeout(onClose, SHEET_MS);
  }, [leaving, onClose]);
  if (closeRef) closeRef.current = close;
  useEffect(() => () => clearTimeout(timer.current), []);
  useFocusTrap(panelRef, close);
  // A new body starts at its top.
  useEffect(() => { if (panelRef.current) panelRef.current.scrollTop = 0; }, [kind]);

  // Swipe down from the top of the sheet (the grip or when scrolled to the top).
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse') return;
    if (panelRef.current && panelRef.current.scrollTop > 0 && !e.target.closest('.sp-grip')) return;
    if (e.target.closest('input, textarea, .sp-chips')) return;
    drag.current = { id: e.pointerId, y0: e.clientY, dy: 0 };
  };
  const onPointerMove = (e) => {
    if (drag.current.id !== e.pointerId || !panelRef.current) return;
    const dy = Math.max(0, e.clientY - drag.current.y0);
    drag.current.dy = dy;
    if (dy > 4) {
      panelRef.current.style.transition = 'none';
      panelRef.current.style.transform = `translateY(${dy}px)`;
    }
  };
  const onPointerUp = (e) => {
    if (drag.current.id !== e.pointerId || !panelRef.current) return;
    const { dy } = drag.current;
    drag.current.id = null;
    const el = panelRef.current;
    el.style.transition = '';
    el.style.transform = '';
    if (dy > Math.min(140, el.offsetHeight * 0.3)) close();
  };

  return (
    <div className={`sp-scrim${leaving ? ' is-leaving' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={panelRef} className={`sp-sheet${dark ? ' is-dark' : ''}${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true"
        aria-label={label} data-kind={kind}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <span className="sp-grip" aria-hidden="true" />
        {kind !== 'done' && (
          <Pressable type="button" className="sp-x" aria-label={t('a11y.close')} haptic="tick" onClick={close}><HouseIcon.close size={20} /></Pressable>
        )}
        <div className="sp-sheet-body" key={kind}>{children}</div>
      </div>
    </div>
  );
}

/* ───────────── Add ───────────── */

const decimalSep = (lang) => (lang === 'en' ? '.' : ',');
export const draftAmount = (d) => {
  const n = Number(String(d?.amount || '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const draftRate = (d) => draftRateOf(d, EUR_RATES);

/** The split the draft would save, in euro cents ({} when it does not add up). */
export function draftSplit(d, people) {
  const amount = draftAmount(d);
  const cents = Math.round(amount * draftRate(d) * 100);
  if (cents <= 0) return {};
  if (d.mode === 'me' || people.length < 2) return { [ME]: cents };
  if (d.mode === 'each') {
    const typed = Object.fromEntries(Object.entries(d.shares || {}).map(([k, v]) => [k, Number(String(v).replace(',', '.'))]));
    return splitFromAmounts(typed, draftRate(d), cents, d.payer);
  }
  return splitEqual(cents, people.map((p) => p.id), d.payer);
}

/** What is left to share out in Per persoon, in the spend's currency. */
function leftToShare(d) {
  const sum = Object.values(d.shares || {}).reduce((s, v) => s + (Number(String(v).replace(',', '.')) || 0), 0);
  return Math.round((draftAmount(d) - sum) * 100) / 100;
}

export function draftReady(d, people) {
  if (!(draftAmount(d) > 0)) return false;
  if (d.mode === 'each' && people.length > 1) return Math.abs(leftToShare(d)) < 0.005;
  return true;
}

/** The draft as a ledger row, or null. */
export function draftRow(d, people, { id, date }) {
  const shares = {};
  Object.entries(d.shares || {}).forEach(([k, v]) => { shares[k] = Number(String(v).replace(',', '.')) || 0; });
  return makeSpend({
    amount: draftAmount(d), currency: d.currency, rate: draftRate(d), cat: d.cat, desc: d.desc,
    payer: d.payer, mode: d.mode, shares, src: d.src, photoId: d.photoId,
  }, people, { id, date });
}

/** Per persoon amounts as typed text in the reader's notation. */
export const asText = (n, lang) => (Number.isFinite(n) && n > 0 ? String(Math.round(n * 100) / 100).replace('.', decimalSep(lang)) : '');

/** The one loud pill of a sheet: its word, and its mark in a round disc (the comp's "go"). */
export function Go({ children, icon = 'arrow', className = '', ...rest }) {
  const end = icon === 'check' ? <HouseIcon.check size={20} /> : icon === 'plus' ? <HouseIcon.plus size={20} /> : undefined;
  return <Button variant="primary" go block className={`sp-go ${className}`.trim()} iconEnd={end} {...rest}>{children}</Button>;
}

/** The three ways to add a cost, inside the sheet: the one shown is dark. */
export function Ways({ on, onType = null, onSay = null, onScan = null }) {
  const { t } = useI18n();
  const ways = [
    ['type', t('sp.typeIt'), KeysGlyph, onType],
    ['say', t('cst.sayIt'), MicGlyph, onSay],
    ['scan', t('cst.scanIt'), CamGlyph, onScan],
  ].filter((w) => w[0] === on || w[3]);
  if (ways.length < 2) return null;
  return (
    <div className="sp-waysw" role="group" aria-label={t('cst.howAdd')} style={{ '--ways': ways.length }}>
      {ways.map(([k, label, G, go]) => (
        <Pressable key={k} type="button" className={k === on ? 'is-on' : undefined} aria-pressed={k === on} haptic={k === on ? null : 'tick'}
          onClick={k === on ? undefined : go}><G size={20} />{label}</Pressable>
      ))}
    </div>
  );
}

/** Names as one list in the reader's language ("Sam, Jo en Lien"). */
const listWords = (names, lang) => {
  try {
    return new Intl.ListFormat(lang === 'en' ? 'en-GB' : lang, { style: 'long', type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
};

/**
 * The add sheet (K1 Reizen round 2, comp v6 "Kosten toevoegen"): the title
 * and its close disc, the amount big and centred with the currency as a
 * small pill under it, What for as one cream field, the kind as one row of
 * round discs, who paid as faces on a cream card, the split as a three-way
 * control (Everyone, Per person, Only me) with one line under it, and at the
 * foot Say it and Scan it as discs beside the one pill. Per person opens the
 * amount each, with what is left to share, right under the control.
 *
 * title     the sheet's name ("Add a cost")
 * goLabel   the main button once ready (the amount follows it)
 * heard     { text, onAgain }: what was said, shown above the amount with Say it again
 * photoUrl  the scanned receipt, shown above the amount
 * busy      a save is on its way (a shared ledger)
 * onSay, onScan   the other two ways in, the foot's discs (absent while a cost is changed)
 */
export function AddSheet({
  draft, setDraft, people, faces, last, onAgain, onNext, goLabel = null, heard = null, photoUrl = null, busy = false,
  title = '', onSay = null, onScan = null, top = null,
}) {
  const { t, lang } = useI18n();
  const [curOpen, setCurOpen] = useState(false);
  const amtRef = useRef(null);
  const amount = draftAmount(draft);
  const ready = draftReady(draft, people);
  const shared = people.length > 1;
  const sep = decimalSep(lang);
  // The euro sign as formatMoney writes it, for the fields the traveller types in.
  const euroSign = eur(0).replace(/[\d\s.,]/g, '');
  // The amount is typed on the device's own keyboard: digits and one
  // separator, two decimals, seven digits at most (as the keypad allowed).
  const typeAmount = (raw) => setDraft((d) => {
    let s = String(raw).replace(/,/g, '.').replace(/[^\d.]/g, '');
    const dot = s.indexOf('.');
    if (dot >= 0) s = `${s.slice(0, dot)}.${s.slice(dot + 1).replace(/\./g, '').slice(0, 2)}`;
    s = s.replace(/^0+(?=\d)/, '');
    if (s.startsWith('.')) s = `0${s}`;
    if (s.replace('.', '').length > 7) return d;
    return { ...d, amount: s };
  });
  // A keyboard types at once (desktop); a touch screen waits for a tap on the
  // field, so the sheet shows whole. After the shell's own focus.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return undefined;
    const id = window.setTimeout(() => amtRef.current?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(id);
  }, []);
  const evenShares = (d) => {
    const even = splitEqual(Math.round(draftAmount(d) * 100), people.map((p) => p.id), d.payer);
    const shares = {};
    people.forEach((p) => { shares[p.id] = asText((even[p.id] || 0) / 100, lang); });
    return shares;
  };
  const setMode = (mode) => setDraft((d) => {
    if (mode !== 'each' || Object.keys(d.shares || {}).length) return { ...d, mode };
    return { ...d, mode, shares: evenShares(d) };
  });
  const shareEvenly = () => setDraft((d) => ({ ...d, shares: evenShares(d) }));
  const left = leftToShare(draft);
  const placeholder = `0${sep}00`;
  const shown = draft.amount ? String(draft.amount).replace('.', sep) : '';
  const split = draftSplit(draft, people);
  const sharers = draft.mode === 'me' ? people.filter((p) => p.me) : draft.mode === 'each' ? people.filter((p) => split[p.id] > 0) : people;
  const sharerWords = listWords(sharers.map((p) => personName(t, p, people)), lang);
  const goWord = !amount ? t('sp.typeAmount') : !ready ? t('sp.splitIt') : (goLabel || t('sp.next'));
  const modes = [['all', t('sp.everyone')], ['each', t('sp.forEach')], ['me', t('sp.forMe')]];

  return (
    <div className="sp-add" data-testid="cst-add">
      <h2 className="sp-ctitle">{title || t('cst.add')}</h2>
      {/* A kring's costs put the trip picker here (together/circle/CircleCosts.jsx). */}
      {top}
      {last && !amount && (
        <Pressable type="button" className="sp-again" haptic="tick" onClick={onAgain}>
          {t('sp.again', { what: last.desc || t(`sp.cat_${last.cat}`), amount: formatIn(last.amount, last.currency) })}
        </Pressable>
      )}
      {heard?.text && (
        <Pressable type="button" className="sp-heard" haptic="tick" onClick={heard.onAgain}>
          <MicGlyph size={18} /><span>{heard.text}</span><b>{t('cst.sayAgain')}</b>
        </Pressable>
      )}
      <ReceiptThumb url={photoUrl} label={t('sp.receiptWith')} />
      <div className="sp-amtw">
        <label className={`sp-amt${draft.amount ? '' : ' is-empty'}`}>
          {draft.currency === 'EUR' && <span className="sp-amt-cur" aria-hidden="true">{euroSign}</span>}
          {/* The field is as wide as what it holds, so the figure stays centred. */}
          <span className="sp-amt-fit" data-fit={shown || placeholder}>
            <input ref={amtRef} className="sp-amt-in" type="text" inputMode="decimal" autoComplete="off" enterKeyHint="done"
              placeholder={placeholder} aria-label={t('sp.amount')} value={shown} onChange={(e) => typeAmount(e.target.value)} />
          </span>
        </label>
        <Pressable type="button" className="sp-cur" aria-expanded={curOpen} aria-label={t('sp.currency', { c: draft.currency })} haptic="tick"
          onClick={() => setCurOpen((v) => !v)}><span>{draft.currency}<DownGlyph size={14} /></span></Pressable>
      </div>
      {curOpen && (
        <div className="sp-chips sp-curs" role="group" aria-label={t('sp.currency', { c: '' }).trim()}>
          {CURRENCIES.map((c) => (
            <Pressable key={c} type="button" aria-pressed={draft.currency === c} haptic="tick"
              onClick={() => { setDraft((d) => ({ ...d, currency: c })); setCurOpen(false); }}>{c}</Pressable>
          ))}
        </div>
      )}
      <label className="sp-fld">
        <PencilIcon size={20} />
        <input className="sp-what" type="text" value={draft.desc || ''} maxLength={80} enterKeyHint="done"
          placeholder={t('cst.whatFor')} aria-label={t('cst.whatFor')}
          onChange={(e) => setDraft((d) => ({ ...d, desc: e.target.value }))} />
      </label>
      <div className="sp-cats" role="group" aria-label={t('sp.kind')}>
        {DAY_CATS.map((c) => {
          const Mark = CAT_MARK[c] || CAT_MARK.other;
          return (
            <Pressable key={c} type="button" className="sp-cat" aria-pressed={draft.cat === c} haptic="tick" onClick={() => setDraft((d) => ({ ...d, cat: c }))}>
              <span className="sp-cat-disc" aria-hidden="true"><Mark size={24} /></span>
              <span className="sp-cat-n">{t(`sp.cat_${c}`)}</span>
            </Pressable>
          );
        })}
      </div>
      {/* Only me is always paid by you, so the payer card steps aside. */}
      {shared && draft.mode !== 'me' && (
        <div className="sp-payer">
          <span className="sp-payer-l" id="sp-payer-l">{t('sp.paidBy')}</span>
          <span className="sp-payer-faces" role="group" aria-labelledby="sp-payer-l">
            {people.map((p) => (
              <Pressable key={p.id} type="button" className="sp-payer-f" aria-pressed={draft.payer === p.id} haptic="tick"
                onClick={() => setDraft((d) => ({ ...d, payer: p.id }))}>
                <span className="sp-payer-fw">
                  <Face person={p} people={people} faces={faces} size="lg" />
                  {/* Friends round 3 (comp v6 F6): the chosen face ringed and ticked. */}
                  {draft.payer === p.id && <i className="sp-payer-tick" aria-hidden="true"><CheckGlyph size={12} /></i>}
                </span>
                <small>{personName(t, p, people)}</small>
              </Pressable>
            ))}
          </span>
        </div>
      )}
      {shared && (
        <div className="sp-splitw" data-testid="cst-split">
          <div className="sp-seg sp-voor" role="group" aria-label={t('cst.splitBetween')}>
            {modes.map(([m, label]) => (
              <Pressable key={m} type="button" aria-pressed={draft.mode === m} haptic="tick" onClick={() => setMode(m)}>{label}</Pressable>
            ))}
          </div>
          {draft.mode === 'each' ? (
            <>
              <div className="sp-per">
                {people.map((p) => (
                  <label key={p.id} className="sp-prow">
                    <Face person={p} people={people} faces={faces} size="lg" />
                    <span>{personName(t, p, people)}</span>
                    <span className="sp-af">
                      {draft.currency === 'EUR' && <i aria-hidden="true">{euroSign}</i>}
                      <input inputMode="decimal" placeholder="0" value={draft.shares?.[p.id] ?? ''} aria-label={t('sp.shareFor', { name: personName(t, p, people) })}
                        onChange={(e) => { const v = e.target.value.replace(/[^\d.,]/g, ''); setDraft((d) => ({ ...d, shares: { ...d.shares, [p.id]: v } })); }} />
                    </span>
                  </label>
                ))}
              </div>
              <div className={`sp-left${Math.abs(left) < 0.005 ? ' is-done' : ''}`} aria-live="polite">
                {Math.abs(left) < 0.005
                  ? <span><CheckGlyph size={16} />{t('sp.allShared')}</span>
                  : <span>{t(left > 0 ? 'sp.left' : 'sp.over', { amount: formatIn(Math.abs(left), draft.currency) })}</span>}
                <Pressable type="button" className="sp-tl" haptic="tick" onClick={shareEvenly}>{t('sp.even')}</Pressable>
              </div>
            </>
          ) : draft.mode === 'me' ? (
            <p className="sp-privnote"><LockGlyph size={13} />{t('sp.privNote')}</p>
          ) : (
            // K1 Reizen round 3 (W6): who shares it, no "{eur} elk" line.
            <p className="sp-each" aria-live="polite"><span>{sharerWords}</span></p>
          )}
        </div>
      )}
      <div className="sp-addfoot">
        {onSay && (
          <Pressable type="button" className="sp-disc" aria-label={t('cst.sayIt')} haptic="tick" onClick={onSay} data-way="say"><MicGlyph size={22} /></Pressable>
        )}
        {onScan && (
          <Pressable type="button" className="sp-disc" aria-label={t('cst.scanIt')} haptic="tick" onClick={onScan} data-way="scan"><CamGlyph size={22} /></Pressable>
        )}
        <Button variant="primary" className="sp-go sp-addgo" disabled={!ready || busy} aria-busy={busy || undefined} onClick={onNext}>
          {goWord}
          {ready && <span className="sp-addgo-n">{formatIn(amount, draft.currency)}</span>}
        </Button>
      </div>
    </div>
  );
}

/* ───────────── Klopt dit? and the detail ───────────── */

function SplitLines({ split, people, faces }) {
  const { t } = useI18n();
  return (
    <span className="sp-cl">
      {people.filter((p) => split[p.id] > 0).map((p) => (
        <span key={p.id} className="sp-cline">
          <Face person={p} people={people} faces={faces} size="xs" />
          <span>{personName(t, p, people)}</span>
          <b>{eur(split[p.id])}</b>
        </span>
      ))}
    </span>
  );
}

function ReceiptThumb({ url, label }) {
  const [big, setBig] = useState(false);
  if (!url) return null;
  return (
    <Pressable type="button" className={`sp-cph${big ? ' is-big' : ''}`} aria-expanded={big} haptic="tick" onClick={() => setBig((v) => !v)}>
      <img src={url} alt="" />
      <span>{label}</span>
    </Pressable>
  );
}

/** A label and its value on one hairline row (the comp's cost sheet). */
function Dl({ label, children }) {
  return <div className="sp-dl"><span>{label}</span><span>{children}</span></div>;
}

export function ConfirmSheet({ draft, people, faces, photoUrl, onEdit, onSave }) {
  const { t } = useI18n();
  const split = draftSplit(draft, people);
  const payer = people.find((p) => p.id === (draft.mode === 'me' ? ME : draft.payer)) || people[0];
  const cents = Math.round(draftAmount(draft) * draftRate(draft) * 100);
  const SrcG = draft.src === 'mic' ? MicGlyph : draft.src === 'scan' ? CamGlyph : null;
  return (
    <>
      <h2 className="sp-ctitle">{t('sp.check')}</h2>
      <p className="sp-big">{formatIn(draftAmount(draft), draft.currency)}</p>
      {draft.currency !== 'EUR' && <p className="sp-hint">{eur(cents)}</p>}
      <div className="sp-dls">
        <Dl label={t('cst.whatFor')}>
          {draft.desc || t(`sp.cat_${draft.cat}`)}
          <small className="sp-src">{SrcG && <SrcG size={13} />}{t(draft.src === 'mic' ? 'sp.srcMic' : draft.src === 'scan' ? 'sp.srcScan' : 'sp.srcHand')}</small>
        </Dl>
        {people.length > 1 && (
          <>
            <Dl label={t('sp.paidBy')}>
              <span className="sp-fp"><Face person={payer} people={people} faces={faces} size="xs" />{personName(t, payer, people)}</span>
            </Dl>
            <Dl label={t('cst.splitBetween')}><SplitLines split={split} people={people} faces={faces} /></Dl>
          </>
        )}
      </div>
      <ReceiptThumb url={photoUrl} label={t('sp.receiptWith')} />
      {draft.mode === 'me' && people.length > 1 && <p className="sp-privnote"><LockGlyph size={13} />{t('sp.privNote')}</p>}
      <div className="sp-two">
        <Pressable type="button" className="sp-ob" haptic="tick" onClick={onEdit}><PencilIcon size={16} />{t('sp.edit')}</Pressable>
        <Go icon="check" onClick={onSave}>{t('sp.confirm')}</Go>
      </div>
    </>
  );
}

/** A cost, tapped: its amount, who paid, who shares it and for how much, its receipt, Edit and Delete. */
export function DetailSheet({ row, people, faces, photoUrl, dayLabel, onDelete, onEdit, extra = null }) {
  const { t } = useI18n();
  if (!row) return null;
  const payer = people.find((p) => p.id === row.payer);
  return (
    <>
      <h2 className="sp-ctitle">{row.desc || t(`sp.cat_${row.cat}`)}</h2>
      <p className="sp-big">{formatIn(row.amount, row.currency)}</p>
      <div className="sp-dls">
        {payer && people.length > 1 && !row.priv && (
          <Dl label={t('sp.paidBy')}>
            <span className="sp-fp"><Face person={payer} people={people} faces={faces} size="xs" />{personName(t, payer, people)}</span>
          </Dl>
        )}
        {!row.priv && <Dl label={t('cst.splitBetween')}><SplitLines split={row.split} people={people} faces={faces} /></Dl>}
        {dayLabel && <Dl label={t('cst.when')}>{dayLabel}</Dl>}
      </div>
      {row.priv && <p className="sp-privnote"><LockGlyph size={13} />{t('sp.privNote')}</p>}
      <ReceiptThumb url={photoUrl} label={t('sp.receipt')} />
      {(onEdit || onDelete) && (
        <div className="sp-two is-even">
          {onEdit && <Pressable type="button" className="sp-ob" haptic="tick" onClick={onEdit} data-testid="cst-edit"><PencilIcon size={16} />{t('sp.edit')}</Pressable>}
          {onDelete && <Pressable type="button" className="sp-ob is-quiet" onClick={onDelete} data-testid="cst-delete"><HouseIcon.bin size={16} />{t('sp.delete')}</Pressable>}
        </div>
      )}
      {/* A kring's cost moves to another trip from here (together/circle/CircleCosts.jsx). */}
      {extra}
    </>
  );
}

/* ───────────── All spending ───────────── */

export function AllSheet({ rows, people, faces, dayLabel, onOpen }) {
  const { t } = useI18n();
  const days = useMemo(() => {
    const by = new Map();
    rows.filter((r) => !r.priv).forEach((r) => {
      const k = r.day || '';
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(r);
    });
    return [...by.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [rows]);
  return (
    <>
      <h2 className="sp-ctitle">{t('sp.allSpends')}</h2>
      {days.map(([day, list]) => (
        <section key={day || 'none'} className="sp-allday">
          <h3 className="sp-dayh"><span>{dayLabel(day)}</span><span>{eur(list.reduce((s, r) => s + r.cents, 0))}</span></h3>
          <div className="cst-lines">
            {list.map((r) => <SpendRow key={r.id} row={r} people={people} faces={faces} onOpen={onOpen} />)}
          </div>
        </section>
      ))}
    </>
  );
}

/* ───────────── Por ───────────── */

export function NudgeSheet({ list, people, faces, trip, payLink, onDone }) {
  const { t } = useI18n();
  const all = list.length > 1;
  const byId = (id) => people.find((p) => p.id === id);
  const first = list[0];
  const firstName = first ? personName(t, byId(first.from), people) : '';
  const base = all
    ? [t('sp.msgAll', { trip }), ...list.map((x) => `${personName(t, byId(x.from), people)}: ${eur(x.cents)}`)].join('\n')
    : t('sp.msgOne', { name: firstName, amount: eur(first?.cents), trip });
  const [msg, setMsg] = useState(payLink ? `${base}\n${t('sp.msgLink', { url: payLink })}` : base);
  const [remind, setRemind] = useState(true);
  const enc = encodeURIComponent(msg);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const done = (way) => onDone({ way, remind });
  const copy = async () => {
    try { await navigator.clipboard.writeText(msg); } catch { /* the toast still says what to do */ }
    done('copy');
  };
  const share = async () => {
    try { await navigator.share({ text: msg }); done('share'); } catch { /* cancelled */ }
  };
  if (!first) return null;
  return (
    <>
      <h2 className="sp-ctitle">{all ? t('sp.remindAll') : t('sp.nudgeAria', { name: firstName })}</h2>
      {all ? (
        <div className="sp-cl">
          {list.map((x) => (
            <div key={x.from} className="sp-cline">
              <Face person={byId(x.from)} people={people} faces={faces} size="xs" />
              <span>{personName(t, byId(x.from), people)}</span>
              <b>{eur(x.cents)}</b>
            </div>
          ))}
        </div>
      ) : (
        <div className="sp-pbig"><Face person={byId(first.from)} people={people} faces={faces} size="lg" /><b>{eur(first.cents)}</b></div>
      )}
      <textarea className="sp-msg" rows={all ? 4 : 3} aria-label={t('sp.message')} value={msg} onChange={(e) => setMsg(e.target.value)} />
      {payLink && <p className="sp-plink"><LinkGlyph size={15} /><span>{payLink.replace(/^https:\/\//, '')}</span><em>{t('sp.payLink')}</em></p>}
      <div className={`sp-ways${canShare ? ' has-four' : ''}`}>
        <a className="sp-way is-main" href={`https://wa.me/?text=${enc}`} target="_blank" rel="noopener noreferrer" onClick={() => done('WhatsApp')}>
          <ChatGlyph size={18} />WhatsApp
        </a>
        <a className="sp-way" href={`sms:?&body=${enc}`} onClick={() => done(t('sp.waySms'))}><SmsGlyph size={18} />{t('sp.waySms')}</a>
        <Pressable type="button" className="sp-way" onClick={copy}><CopyGlyph size={18} />{t('sp.wayCopy')}</Pressable>
        {canShare && <Pressable type="button" className="sp-way" onClick={share}><ShareGlyph size={18} />{t('sp.wayShare')}</Pressable>}
      </div>
      <label className="sp-auto">
        <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} />
        <span>{t('sp.remindMe')}</span>
      </label>
    </>
  );
}

/* ───────────── Speech ───────────── */

/**
 * Say it, tapped in the add sheet: a round mic that breathes while it
 * listens, the words as they come. `state` 'error' with `trouble`
 * (device.js speechErrKind: a blocked mic, Dictation off, no connection)
 * names the reason instead of "nothing heard".
 */
export function ListenSheet({ notice, heard, state, trouble = null, exampleName, onStart, onStop, onRetry, onType, onScan = null }) {
  const { t } = useI18n();
  if (notice) {
    return (
      <div className="sp-listen is-notice">
        <h2 className="sp-ctitle">{t('cst.sayIt')}</h2>
        <span className="sp-listen-mic"><MicGlyph size={30} /></span>
        <p className="sp-notice">{t('sp.speechNotice')}</p>
        <Go onClick={onStart}>{t('sp.speechOk')}</Go>
      </div>
    );
  }
  return (
    <div className="sp-listen">
      <h2 className="sp-ctitle">{t('cst.sayIt')}</h2>
      <Ways on="say" onType={onType} onScan={onScan} />
      <div className="sp-mic">
        <span className={`sp-listen-mic${state === 'listening' ? ' is-live' : ''}`}><MicGlyph size={30} /></span>
        {state === 'listening' && (
          <span className="sp-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
        )}
      </div>
      <p className="sp-said" aria-live="polite">
        {state === 'error' ? t(troubleKeys(trouble)[0]) : state === 'empty' ? t('sp.heardNothing') : heard || t('sp.sayIt')}
      </p>
      {state === 'error' && <p className="sp-hint">{t(troubleKeys(trouble)[1])}</p>}
      {state === 'listening' && (
        <>
          <p className="sp-hint">{exampleName ? t('sp.sayHint', { name: exampleName }) : t('sp.sayHintSolo')}</p>
          <Pressable type="button" className="sp-quiet" haptic="tick" onClick={onStop}>{t('sp.stop')}</Pressable>
        </>
      )}
      {(state === 'empty' || state === 'error') && (
        <div className="sp-two">
          <Pressable type="button" className="sp-ob" haptic="tick" onClick={onType}>{t('sp.typeIt')}</Pressable>
          <Go onClick={onRetry}>{t('sp.tryAgain')}</Go>
        </div>
      )}
    </div>
  );
}

export function WhichSheet({ heard, which, currency, onPick, onType }) {
  const { t } = useI18n();
  return (
    <>
      <h2 className="sp-ctitle">{t('sp.which')}</h2>
      <p className="sp-heardq">&ldquo;{heard}&rdquo;</p>
      <div className="sp-which">
        {which.map((a) => <Pressable key={a} type="button" haptic="tick" onClick={() => onPick(a)}>{formatIn(a, currency)}</Pressable>)}
      </div>
      <Pressable type="button" className="sp-quiet" haptic="tick" onClick={onType}>{t('sp.typeIt')}</Pressable>
    </>
  );
}

/* ───────────── The receipt ───────────── */

export function ScanSheet({ onShot, onFile }) {
  const { t } = useI18n();
  const videoRef = useRef(null);
  const [live, setLive] = useState(null); // null starting, true streaming, false none
  useEffect(() => {
    let stream = null;
    let gone = false;
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
    if (!md?.getUserMedia) { setLive(false); return undefined; }
    md.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then((s) => {
      if (gone) { s.getTracks().forEach((x) => x.stop()); return; }
      stream = s;
      if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}); }
      setLive(true);
    }).catch(() => setLive(false));
    return () => { gone = true; if (stream) stream.getTracks().forEach((x) => x.stop()); };
  }, []);
  const shoot = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) onShot(b); }, 'image/jpeg', 0.9);
  };
  return (
    <>
      <h2 className="sp-ctitle">{t('sp.cam')}</h2>
      <div className="sp-vf" role="img" aria-label={t('sp.camera')}>
        <video ref={videoRef} muted playsInline className={live ? 'is-on' : ''} />
        {!live && <span className="sp-vf-paper" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>}
        <span className="sp-corner is-tl" /><span className="sp-corner is-tr" /><span className="sp-corner is-bl" /><span className="sp-corner is-br" />
        <span className="sp-scanline" aria-hidden="true" />
      </div>
      <p className="sp-vfhint">{live === false ? t('sp.camOff') : t('sp.scanHint')}</p>
      <div className="sp-camb">
        <label className="sp-quiet sp-upl">
          {t('sp.fromPhotos')}
          <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
        </label>
        {live ? (
          <Pressable type="button" className="sp-shut" aria-label={t('cst.takePhoto')} haptic="tick" onClick={shoot} />
        ) : (
          <label className="sp-shut sp-upl">
            <span className="sr-only">{t('sp.scan')}</span>
            <input type="file" accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
          </label>
        )}
        <span className="sp-camb-sp" aria-hidden="true" />
      </div>
    </>
  );
}

export function ReceiptSheet({ scan, photoUrl, onPick, onNext }) {
  const { t } = useI18n();
  const cur = scan.currency || 'EUR';
  if (scan.state === 'reading') {
    return (
      <div className="sp-listen">
        {photoUrl && <img className="sp-rthumb" src={photoUrl} alt="" />}
        <p className="sp-said" aria-live="polite">{t('sp.reading')}</p>
        <span className="sp-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((scan.progress || 0) * 100)} aria-label={t('sp.reading')}>
          <i style={{ transform: `scaleX(${scan.progress || 0})` }} />
        </span>
      </div>
    );
  }
  if (scan.state === 'failed' || !scan.lines?.length) {
    return (
      <>
        {photoUrl && <img className="sp-rthumb" src={photoUrl} alt="" />}
        <p className="sp-said">{t('sp.readFailed')}</p>
        <Go onClick={() => onNext(null)}>{t('sp.next')}</Go>
      </>
    );
  }
  const picked = scan.lines[scan.pick];
  return (
    <>
      <h2 className="sp-ctitle">{t('sp.onReceipt')}</h2>
      <div className="sp-paper">
        {(scan.place || scan.dateLabel) && (
          <div className="sp-phead">{scan.place && <b>{scan.place}</b>}{scan.dateLabel && <span>{scan.dateLabel}</span>}</div>
        )}
        <div className="sp-lines">
          {scan.lines.map((l, i) => (
            <Pressable key={`${i}-${l.cents}`} type="button" className={`sp-ln${i === scan.total ? ' is-tot' : ''}${i === scan.pick ? ' is-on' : ''}`}
              aria-pressed={i === scan.pick} haptic="tick"
              onClick={() => onPick(i)}>
              <span>{l.label}</span>
              <b className="sp-amtc">{i === scan.pick && <CheckGlyph size={14} />}{formatIn(l.cents / 100, cur)}</b>
            </Pressable>
          ))}
        </div>
      </div>
      <Go disabled={!picked} onClick={() => onNext(picked)}>
        {t('sp.nextWith', { amount: picked ? formatIn(picked.cents / 100, cur) : '' })}
      </Go>
    </>
  );
}

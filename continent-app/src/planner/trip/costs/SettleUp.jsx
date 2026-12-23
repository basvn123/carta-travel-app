/*
 * Verrekenen as a gesture (K1 trip overview, phase 5a point 6, comp v4
 * section 4, the owner's notes 47 to 50): what is left to settle counts down
 * at the top over a progress of one part a payment; a card a payment, the
 * payer, the amount over a moving dashed arrow, the receiver; under it a
 * track "Slide when paid" with the reminder bell beside it.
 *
 * Past halfway a light tick; released past about 82 % a coin, coins fly from
 * payer to receiver and the card folds to a green row with Undo; released
 * early the handle springs back. After the last payment a stamp lands:
 * everyone is at zero. Reduced motion keeps every end state, without the
 * flight and the stamp's fall. The handle is a button: Enter or Space marks
 * the payment paid without a drag (keyboard and switch users).
 *
 * Marking paid and Undo are the ledger's own markPaid and unmarkPaid
 * (CostsTab passes them in), so the balances move exactly as before.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Face, eur } from '../../../auth/mytrips/spend/parts.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { ExternalIcon } from '../../../components/Icons.jsx';
import { prefersReducedMotion, tokenMs } from '../../../lib/motion.js';
import { primeAudio, feelTick, feelCoin, feelChord } from './settleFeel.js';
import { BellGlyph, UndoGlyph, SlideArrowGlyph, TickGlyph } from './costGlyphs.jsx';
import { ME } from '../../../lib/spend/model.js';

// Past this share of the track a release pays; before it the handle springs back.
const PAY_AT = 0.82;
const keyOf = (x) => `${x.from}>${x.to}`;

/** The slide: a round handle on a track, a fill that follows it, the words fading. */
function SlideToPay({ label, doneLabel, ariaLabel, onPaid }) {
  const track = useRef(null);
  const handle = useRef(null);
  const fill = useRef(null);
  const words = useRef(null);
  const st = useRef({ drag: false, x: 0, x0: 0, max: 0, ticked: false, moved: false, id: null });
  const [done, setDone] = useState(false);

  const set = (v) => {
    const s = st.current;
    s.x = Math.max(0, Math.min(s.max, v));
    const hw = handle.current?.offsetWidth || 44;
    if (handle.current) handle.current.style.transform = `translateX(${s.x}px)`;
    if (fill.current) {
      fill.current.style.width = `${s.x + hw + 6}px`;
      fill.current.style.opacity = String(Math.min(1, s.max ? (s.x / s.max) * 1.2 : 0));
    }
    if (words.current) words.current.style.opacity = String(Math.max(0, 1 - (s.max ? (s.x / s.max) * 1.6 : 0)));
    if (!s.ticked && s.max && s.x > s.max * 0.5) { s.ticked = true; feelTick(); }
  };
  const settle = (paid) => {
    const el = track.current;
    el?.classList.remove('is-drag');
    if (paid) {
      set(st.current.max);
      if (words.current) words.current.style.opacity = '1';
      setDone(true);
      feelCoin();
      onPaid().then((ok) => {
        if (ok) return;
        // Not written (offline, refused): back to the start.
        setDone(false);
        set(0);
      });
    } else {
      set(0);
      if (fill.current) fill.current.style.opacity = '0';
    }
  };
  const down = (e) => {
    if (done || (e.button != null && e.button !== 0)) return;
    primeAudio();
    const s = st.current;
    const pad = 3;
    s.max = Math.max(0, (track.current?.clientWidth || 0) - (handle.current?.offsetWidth || 44) - pad * 2);
    s.drag = true; s.ticked = false; s.moved = false; s.id = e.pointerId;
    s.x0 = e.clientX - s.x;
    track.current?.classList.add('is-drag');
    try { handle.current?.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  };
  const move = (e) => {
    const s = st.current;
    if (!s.drag || e.pointerId !== s.id) return;
    if (Math.abs(e.clientX - s.x0 - s.x) > 2) s.moved = true;
    set(e.clientX - s.x0);
  };
  const up = (e) => {
    const s = st.current;
    if (!s.drag || e.pointerId !== s.id) return;
    s.drag = false;
    settle(s.max > 0 && s.x > s.max * PAY_AT);
  };
  // A key press (detail 0) pays at once; a pointer click is the drag's own end.
  const key = (e) => { if (e.detail !== 0 || done) return; primeAudio(); st.current.max = Math.max(0, (track.current?.clientWidth || 0) - (handle.current?.offsetWidth || 44) - 6); settle(true); };
  return (
    <div ref={track} className={`cst-slide${done ? ' is-done' : ''}`} data-testid="cst-slide">
      <i ref={fill} className="cst-slide-fill" aria-hidden="true" />
      <span ref={words} className="cst-slide-txt" aria-hidden="true">{done ? doneLabel : label}</span>
      <Pressable ref={handle} type="button" className="cst-slide-h cst-mark" aria-label={ariaLabel} disabled={done}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={key}>
        {done ? <TickGlyph size={20} /> : <SlideArrowGlyph size={20} />}
      </Pressable>
    </div>
  );
}

/**
 *   transfers   the open payments (kasTransfers)
 *   canMark(x)  this phone may mark it paid
 *   onPay(x)    -> Promise<{ entryId } | null>, null when it was not written
 *   onUndo(id)  -> Promise<boolean>
 *   bellFor(x)  -> null | { label, done, onClick } (the reminder)
 *   linkFor(x)  -> { href, label, aria } | null (the payer's pay link)
 */
export function SettleUp({ transfers, people, faces, nameOf, byId, canMark, onPay, onUndo, bellFor, linkFor }) {
  const { t } = useI18n();
  const reduced = prefersReducedMotion();
  const order = useRef(new Map());
  transfers.forEach((x) => { if (!order.current.has(keyOf(x))) order.current.set(keyOf(x), order.current.size); });
  const [paid, setPaid] = useState([]);
  const [folded, setFolded] = useState(() => new Set());
  const [stamp, setStamp] = useState(false);
  const rootRef = useRef(null);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };

  const open = transfers.filter((x) => !paid.some((p) => p.key === keyOf(x)));
  const items = [...paid.map((p) => ({ ...p, isPaid: true })), ...open.map((x) => ({ ...x, key: keyOf(x), isPaid: false }))]
    .sort((a, b) => (order.current.get(a.key) ?? 99) - (order.current.get(b.key) ?? 99));
  const left = open.reduce((n, x) => n + x.cents, 0);

  // What is left counts down to its new figure.
  const [shown, setShown] = useState(left);
  const shownRef = useRef(left);
  useEffect(() => {
    const from = shownRef.current;
    if (from === left) return undefined;
    if (reduced) { shownRef.current = left; setShown(left); return undefined; }
    const t0 = performance.now();
    const len = tokenMs('--dur-arrival', 700);
    let raf = 0;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / len);
      const v = Math.round(from + (left - from) * (1 - (1 - k) ** 3));
      shownRef.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [left, reduced]);

  // The stamp: once the last payment here is marked, gone again on Undo.
  const allDone = paid.length > 0 && open.length === 0;
  useLayoutEffect(() => { if (!allDone) setStamp(false); }, [allDone]);

  const coins = (card) => {
    if (reduced || !card) return;
    const faces2 = card.querySelectorAll('.cst-who .sp-face');
    if (faces2.length < 2) return;
    const a = faces2[0].getBoundingClientRect();
    const b = faces2[faces2.length - 1].getBoundingClientRect();
    const len = tokenMs('--dur-arrival', 700);
    for (let i = 0; i < 6; i += 1) {
      const c = document.createElement('span');
      c.className = 'cst-coin';
      c.setAttribute('aria-hidden', 'true');
      document.body.appendChild(c);
      const x0 = a.left + a.width / 2 - 10;
      const y0 = a.top + a.height / 2 - 10;
      const x1 = b.left + b.width / 2 - 10;
      const y1 = b.top + b.height / 2 - 10;
      const anim = c.animate([
        { transform: `translate(${x0}px, ${y0}px) scale(.4)`, opacity: 0 },
        { transform: `translate(${(x0 + x1) / 2}px, ${y0 - 50 - i * 8}px) scale(1)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x1}px, ${y1}px) scale(.6)`, opacity: 0 },
      ], { duration: len + i * 60, delay: i * 55, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'both' });
      anim.onfinish = () => c.remove();
      anim.oncancel = () => c.remove();
    }
  };

  const pay = (x, cardEl) => async () => {
    const got = await onPay(x);
    if (!got) return false;
    coins(cardEl);
    const k = keyOf(x);
    const last = open.length === 1;
    setPaid((list) => [...list, { key: k, from: x.from, to: x.to, cents: x.cents, entryId: got.entryId || null }]);
    later(() => {
      setFolded((s) => new Set(s).add(k));
      if (last) later(() => { setStamp(true); feelChord(); }, reduced ? 0 : tokenMs('--dur-4', 480));
    }, reduced ? 0 : tokenMs('--dur-arrival', 700));
    return true;
  };
  const undo = async (p) => {
    if (!p.entryId) return;
    const ok = await onUndo(p.entryId);
    if (!ok) return;
    setPaid((list) => list.filter((q) => q.key !== p.key));
    setFolded((s) => { const n = new Set(s); n.delete(p.key); return n; });
  };

  const paidLine = (x) => (x.to === ME ? t('cst5.paidYou', { from: nameOf(x.from) })
    : x.from === ME ? t('cst5.youPaidTo', { to: nameOf(x.to) }) : t('cst5.paidTo', { from: nameOf(x.from), to: nameOf(x.to) }));

  return (
    <div className="cst-st cst-vr" ref={rootRef} data-left-cents={left}>
      <h2 className="sp-ctitle">{t('tg2.settleUp')}</h2>
      <div className="cst-vtop">
        <span className="cst-lbl">{t('cst5.left')}</span>
        <b className={`cst-vbig${left === 0 && paid.length ? ' is-zero' : ''}`} aria-live="polite">{eur(shown)}</b>
        {items.length > 1 && (
          <span className="cst-vprog cst-prog" role="img" aria-label={t('cst.progressN', { done: paid.length, n: items.length })}>
            {items.map((x, i) => <i key={x.key} className={i < paid.length ? 'is-on' : ''} />)}
          </span>
        )}
      </div>
      <div className="cst-cards">
        {items.map((x) => {
          const from = byId(x.from);
          const to = byId(x.to);
          const isFolded = x.isPaid && folded.has(x.key);
          const bell = !x.isPaid ? bellFor(x) : null;
          const link = !x.isPaid ? linkFor(x) : null;
          return (
            <div key={x.key} className={`cst-mom${isFolded ? ' is-paid' : ''}`} data-transfer={x.key} data-paid={x.isPaid || undefined}>
              {isFolded ? (
                <div className="cst-paidrow" data-testid="cst-paidrow">
                  <span className="cst-paidrow-ck" aria-hidden="true"><TickGlyph size={16} /></span>
                  <span className="cst-paidrow-t">{paidLine(x)}</span>
                  <b>{eur(x.cents)}</b>
                  {x.entryId && (
                    <Pressable type="button" className="cst-paidrow-u" haptic="tick" onClick={() => undo(x)}
                      aria-label={`${t('saved.undo')}: ${paidLine(x)} ${eur(x.cents)}`}><UndoGlyph size={18} /></Pressable>
                  )}
                </div>
              ) : (
                <CardBody x={x} from={from} to={to} people={people} faces={faces} nameOf={nameOf} t={t}
                  slide={canMark(x) ? { pay } : null} bell={bell} link={link} paidNow={x.isPaid} />
              )}
            </div>
          );
        })}
      </div>
      {stamp && (
        <div className={`cst-stamp${reduced ? '' : ' is-in'}`} data-testid="cst-done" role="status">
          <span>{t('cst5.zero')}</span>
        </div>
      )}
    </div>
  );
}

function CardBody({ x, from, to, people, faces, nameOf, t, slide, bell, link, paidNow }) {
  const card = useRef(null);
  return (
    <div ref={card} className="cst-mom-in">
      <div className="cst-mom-r">
        <span className="cst-who"><Face person={from} people={people} faces={faces} size="lg" />{nameOf(x.from)}</span>
        <span className="cst-mid">
          <b>{eur(x.cents)}</b>
          <svg className="cst-arw" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
            <path className="cst-arw-dash" d="M4 6H92" />
            <path d="M88 1.5 95 6l-7 4.5" />
          </svg>
        </span>
        <span className="cst-who"><Face person={to} people={people} faces={faces} size="lg" />{nameOf(x.to)}</span>
      </div>
      {(slide || bell) && (
        <div className="cst-srow">
          {slide ? (
            <SlideToPay label={t('cst5.slide')} doneLabel={t('cst5.paid')}
              ariaLabel={t('sp.markPaid', { from: nameOf(x.from), to: nameOf(x.to), amount: eur(x.cents) })}
              onPaid={() => (paidNow ? Promise.resolve(true) : slide.pay(x, card.current)())} />
          ) : <span className="cst-srow-sp" />}
          {bell && (
            <Pressable type="button" className={`cst-bell${bell.done ? ' is-done' : ''}${bell.due ? ' is-due' : ''}`} haptic="tick" onClick={bell.onClick} aria-label={bell.label}>
              {bell.done ? <TickGlyph size={18} /> : <BellGlyph size={18} />}
            </Pressable>
          )}
        </div>
      )}
      {link && (
        <a className="cst-pay" href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.aria}>
          {link.label}<ExternalIcon size={14} />
        </a>
      )}
    </div>
  );
}

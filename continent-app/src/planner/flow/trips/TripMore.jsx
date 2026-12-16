import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../../i18n/index.jsx';
import { Button, IconButton } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { MoreIcon, TrashIcon } from '../../../components/Icons.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { useFocusTrap } from '../../../hooks/useFocusTrap.js';
import { useDialogExit } from '../../../lib/motion.js';
import { haptic } from '../../../lib/haptics.js';
import { useBcp47 } from '../flowHooks.js';
import { TripCover } from './Postcard.jsx';
import '../../../styles/97-plan-r1b-m.css';

/** A swipe down the grab this far (px) lets the sheet go. */
const SWIPE_CLOSE_PX = 90;

/**
 * A trip's "More" (T809; K1, Plan round 1b, owner note 77 e, comp v6-3 and
 * v6-4): the disc opens a bottom sheet on sand, not a popover. The trip's
 * cover and name on top, then its rows: Open (Keep planning on a draft or
 * an upcoming trip, in terracotta), Delete trip, and on a draft, when there
 * are empty drafts, "Clear empty drafts" (T904). Delete and Clear ask on
 * the row itself (Keep beside Delete, Delete in ink): a trip on this device
 * has no Undo to hold. Focus stays in the sheet; Escape, the scrim and the
 * grab (a tap, or a swipe down on touch) close it, and focus returns to the
 * disc. What a row does runs once the sheet has left, so the card it
 * belongs to does not vanish under it.
 *
 *   trip        { id, name, cover, stopCount, start, account }
 *   sub         the line under the name (edited, or the dates)
 *   onOpen      opens the trip; openKey names the row
 *   onDelete    deletes it, after the ask
 *   clearCount  empty drafts; onClear deletes them all, after the ask
 */
export function TripMore({ trip, sub = '', onOpen = null, openKey = 'pf.home.next.go', onDelete, tone = 'photo', clearCount = 0, onClear = null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const label = t('pf.home.tripMore', { name: trip.name });
  return (
    <div className="pf-trip-more ptr-more">
      <IconButton tone={tone} label={label} haptic="tick"
        aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <MoreIcon size={18} />
      </IconButton>
      {open && (
        <TripSheet trip={trip} sub={sub} label={label} onOpen={onOpen} openKey={openKey} onDelete={onDelete}
          clearCount={onClear ? clearCount : 0} onClear={onClear} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

function TripSheet({ trip, sub, label, onOpen, openKey, onDelete, clearCount, onClear, onClose }) {
  const { t } = useI18n();
  const bcp47 = useBcp47();
  const panelRef = useRef(null);
  const firstRef = useRef(null);
  // What to run once the sheet has gone (open, delete, clear).
  const after = useRef(null);
  const exit = useDialogExit(() => { onClose(); const go = after.current; after.current = null; go?.(); });
  useFocusTrap(panelRef, exit.close, { initialFocusRef: firstRef });
  // 'delete' or 'clear' while that row asks.
  const [asking, setAsking] = useState(null);
  const askedFrom = useRef(null);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    // Keep is the safe answer, so the ask opens on it; a Keep goes back to its row.
    if (asking) panel.querySelector('.ptm-keep')?.focus();
    else if (askedFrom.current) panel.querySelector(`[data-row="${askedFrom.current}"]`)?.focus();
  }, [asking]);
  const leave = (go) => { after.current = go; exit.close(); };
  const ask = (row) => { askedFrom.current = row; setAsking(row); };

  const drag = useRef(null);
  const onGrabDown = (e) => {
    if (e.pointerType === 'mouse') return;
    drag.current = { id: e.pointerId, y0: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onGrabMove = (e) => {
    if (drag.current?.id !== e.pointerId || !panelRef.current) return;
    panelRef.current.style.transition = 'none';
    panelRef.current.style.transform = `translateY(${Math.max(0, e.clientY - drag.current.y0)}px)`;
  };
  const onGrabUp = (e) => {
    if (drag.current?.id !== e.pointerId) return;
    const dy = e.clientY - drag.current.y0;
    drag.current = null;
    if (panelRef.current) { panelRef.current.style.transition = ''; panelRef.current.style.transform = ''; }
    if (dy > SWIPE_CLOSE_PX) exit.close();
  };

  const askRow = (row, question, onYes) => (
    <div className="ptm-row is-asking" role="group" aria-label={question} key={row}>
      <p className="ptm-ask">{question}</p>
      <div className="ptm-two">
        <Button variant="quiet" className="ptm-keep" onClick={() => setAsking(null)}>{t('pf.home.more.keep')}</Button>
        <Button variant="quiet" className="ptm-yes" haptic="confirm" onClick={() => leave(onYes)}>{t('pf.home.clearGo')}</Button>
      </div>
    </div>
  );

  return createPortal(
    <div className={`ptm-scrim${exit.leaving ? ' is-leaving' : ''}`}
      onClick={(e) => { if (e.target === e.currentTarget) exit.close(); }}>
      <div className={`ptm-sheet${exit.leaving ? ' is-leaving' : ''}`} ref={panelRef}
        role="dialog" aria-modal="true" aria-label={label}>
        <Pressable className="ptm-grab" aria-label={t('pf.close')} onClick={() => exit.close()}
          onPointerDown={onGrabDown} onPointerMove={onGrabMove} onPointerUp={onGrabUp} onPointerCancel={onGrabUp}>
          <span aria-hidden="true" />
        </Pressable>
        <div className="ptm-who">
          <span className="ptm-cv" aria-hidden="true"><TripCover trip={trip} bcp47={bcp47} sizes="56px" small /></span>
          <span className="ptm-who-txt">
            <b className="ptm-name">{trip.name}</b>
            {sub && <small className="ptm-sub">{sub}</small>}
          </span>
        </div>
        <div className="ptm-rows">
          {onOpen && (
            <Pressable className="ptm-row is-go" ref={firstRef} data-row="open"
              onClick={() => { haptic('tick'); leave(onOpen); }}>
              <span className="ptm-ic" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
              <span className="ptm-txt">{t(openKey)}</span>
            </Pressable>
          )}
          {asking === 'delete'
            ? askRow('delete', t(trip.account ? 'pf.home.more.askAccount' : 'pf.home.more.ask'), onDelete)
            : (
              <Pressable className="ptm-row" data-row="delete" ref={onOpen ? undefined : firstRef}
                onClick={() => ask('delete')}>
                <span className="ptm-ic" aria-hidden="true"><TrashIcon size={20} /></span>
                <span className="ptm-txt">{t('pf.home.delete')}</span>
              </Pressable>
            )}
          {clearCount > 0 && (asking === 'clear'
            ? askRow('clear', t(clearCount === 1 ? 'pf.home.clearAskOne' : 'pf.home.clearAsk', { n: clearCount }), onClear)
            : (
              <Pressable className="ptm-row" data-row="clear" onClick={() => ask('clear')}>
                <span className="ptm-ic" aria-hidden="true"><TrashIcon size={20} /></span>
                <span className="ptm-txt">
                  {t('pf.home.more.clear')}
                  <small>{t(clearCount === 1 ? 'pf.home.more.clearSubOne' : 'pf.home.more.clearSub', { n: clearCount })}</small>
                </span>
              </Pressable>
            ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

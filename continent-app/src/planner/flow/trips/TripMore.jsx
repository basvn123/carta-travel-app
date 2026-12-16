import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Button, IconButton } from '../../../components/ui/index.js';
import { MoreIcon, TrashIcon } from '../../../components/Icons.jsx';

/**
 * A trip's "More" (T809, moved from PlanHome in Plan round 1): Delete, which
 * asks once in place (a trip on this device has no Undo to hold), and on a
 * draft, when there are empty drafts, "N empty drafts" (T904), which opens
 * ClearEmpty over the list. Escape, a tap outside or tabbing out closes it;
 * Escape returns focus. T989: a blur with no next focus (Safari does not
 * focus a tapped button) does not close it, so the tap on Delete lands. An
 * account trip's ask says it leaves the account, not this device.
 */
export function TripMore({ name, onDelete, tone = 'photo', account = false, clearCount = 0, onClear = null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const boxRef = useRef(null);
  const btnRef = useRef(null);
  const close = (refocus = true) => {
    setOpen(false);
    setAsking(false);
    if (refocus) btnRef.current?.focus();
  };
  useEffect(() => {
    if (!open) return undefined;
    boxRef.current?.querySelector(asking ? '.pf-trip-keep' : '[role="menuitem"]')?.focus();
    const onDown = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) close(false); };
    // Capture phase, and the key stops here: App keeps its own Escape stack.
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, asking]);
  const label = t('pf.home.tripMore', { name });
  const ask = t(account ? 'pf.home.deleteAskAccount' : 'pf.home.deleteAsk');
  return (
    <div className="pf-trip-more ptr-more" ref={boxRef}
      onBlur={(e) => { if (open && e.relatedTarget && !boxRef.current?.contains(e.relatedTarget)) close(false); }}>
      <IconButton ref={btnRef} tone={tone} label={label} haptic="tick"
        aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <MoreIcon size={18} />
      </IconButton>
      {open && !asking && (
        <div className="pf-trip-pop" role="menu" aria-label={label}>
          <Button variant="quiet" role="menuitem" className="pf-trip-item is-danger"
            iconStart={<TrashIcon size={16} />} onClick={() => setAsking(true)}>
            {t('pf.home.delete')}
          </Button>
          {clearCount > 0 && onClear && (
            <Button variant="quiet" role="menuitem" className="pf-trip-item is-danger"
              iconStart={<TrashIcon size={16} />} onClick={() => { close(false); onClear(); }}>
              {t(clearCount === 1 ? 'pf.home.clearOne' : 'pf.home.clear', { n: clearCount })}
            </Button>
          )}
        </div>
      )}
      {open && asking && (
        <div className="pf-trip-pop pf-trip-ask" role="group" aria-label={ask}>
          <p className="pf-trip-ask-text">{ask}</p>
          <div className="pf-trip-ask-row">
            <Button variant="secondary" size="sm" className="pf-trip-keep" onClick={() => close()}>{t('pf.cancel')}</Button>
            <Button variant="danger" size="sm" haptic="confirm" onClick={() => { close(false); onDelete(); }}>{t('pf.home.delete')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * T904: the drafts with nothing in them (no places, no dates, on this
 * device) go in one step, after this one small card asks: Cancel and
 * Delete side by side (T989).
 */
export function ClearEmpty({ trips, onDelete, onClose }) {
  const { t } = useI18n();
  const cardRef = useRef(null);
  useEffect(() => { cardRef.current?.querySelector('.ptr-clear-keep')?.focus(); }, []);
  if (!trips.length) return null;
  const n = trips.length;
  return (
    <div className="ptr-clear" role="group" aria-labelledby="ptr-clear-q" ref={cardRef}>
      <span className="ptr-clear-icon" aria-hidden="true"><TrashIcon size={20} /></span>
      <p className="ptr-clear-q" id="ptr-clear-q">{t(n === 1 ? 'pf.home.clearAskOne' : 'pf.home.clearAsk', { n })}</p>
      <div className="ptr-clear-acts">
        <Button variant="secondary" className="ptr-clear-keep" onClick={onClose}>{t('pf.cancel')}</Button>
        <Button variant="danger" haptic="confirm" onClick={() => { onClose(); trips.forEach(onDelete); }}>{t('pf.home.clearGo')}</Button>
      </div>
    </div>
  );
}

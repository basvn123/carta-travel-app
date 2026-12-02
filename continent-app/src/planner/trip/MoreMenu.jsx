import { useI18n } from '../../i18n/index.jsx';
import { useState, useRef } from 'react';
import { Button, IconButton } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';

/**
 * The trip page's More (K1, reel tabs v2, checkpoint D2+D3): the dots on the
 * photo open a sheet of rows, each with a disc, its name and a line under it
 * that says what it will do ("Undo", "Pinhão removed"; "Start over", "Asks
 * first, and says what you lose"). Undo and Redo are here at every width
 * (the wide buttons at the tab row went); an item that cannot run now stays
 * in the list, dimmed, with the line saying why. A destructive item keeps
 * its own confirm (the Start over sheet).
 *
 *   items   [{ key, label, sub, Icon, onClick, disabled, danger, className }]
 *   label   the button's accessible name
 */
export function MoreMenu({ items, label = '' }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const shown = items.filter(Boolean);
  if (!shown.length) return null;
  const pick = (it) => { setOpen(false); it.onClick(); };
  return (
    <>
      <IconButton
        ref={btnRef}
        tone="surface"
        className="trip-more-btn tpg-disc"
        label={label || t('trip.moreActionsAria')}
        aria-haspopup="dialog"
        aria-expanded={open}
        haptic="tick"
        onClick={() => setOpen(true)}
      >
        <HouseIcon.moreSolid size={18} />
      </IconButton>
      {open && (
        <SheetShell title={t('trip.moreActions')} onClose={() => { setOpen(false); btnRef.current?.focus(); }} anchorRef={btnRef} width={420} className="tff-card-sheet trip-more-sheet" labelId="trip-more-title">
          <ul className="tff-menu-rows trip-more-menu">
            {shown.map((it) => {
              const Icon = it.Icon || HouseIcon.moreSolid;
              return (
                <li key={it.key}>
                  <Button variant="quiet" className={`tff-card-item trip-more-item${it.danger ? ' is-danger' : ''} ${it.className || ''}`}
                    haptic="tick" disabled={it.disabled} title={it.title} onClick={() => pick(it)}>
                    <span className="tff-menu-disc" aria-hidden="true"><Icon size={20} /></span>
                    <span className="tff-menu-t">{it.label}{it.sub && <small>{it.sub}</small>}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </SheetShell>
      )}
    </>
  );
}

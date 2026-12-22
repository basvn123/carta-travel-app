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
 * its own confirm (the Start over sheet). An item with `divider` opens a
 * quieter group under a hairline (judgement plan B3: the picture's rows first).
 *
 *   items   [{ key, label, sub, Icon, onClick, disabled, danger, className, href }]
 *           an item with `href` is an outside link (Check hours) with the
 *           outside mark, opening in a new tab
 *   label   the button's accessible name
 *   title   the sheet's heading (default "More"); a stop's menu names the stop
 *   btnClass  the dots button's classes (a stop's menu sits in its row)
 *   sheetClass  a class on the sheet (the pass's More draws its rows as one cream card)
 *   anchored  hang the sheet from the dots on a pointer screen (false: the centred sheet, for a
 *             menu low on the page whose rows would run past the screen's foot)
 *   onOpen    runs as the sheet opens (a stay's row also shows its town on the map)
 *   children  choices that stay open while they change (a day's "This day":
 *             the detail and the pace), above the rows
 */
export function MoreMenu({ items, label = '', title = '', btnClass = 'trip-more-btn tpg-disc', sheetClass = '', anchored = true, onOpen = null, children = null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const shown = items.filter(Boolean);
  if (!shown.length && !children) return null;
  const pick = (it) => { setOpen(false); it.onClick(); };
  return (
    <>
      <IconButton
        ref={btnRef}
        tone="surface"
        className={btnClass}
        label={label || t('trip.moreActionsAria')}
        aria-haspopup="dialog"
        aria-expanded={open}
        haptic="tick"
        onClick={() => { setOpen(true); onOpen?.(); }}
      >
        <HouseIcon.moreSolid size={18} />
      </IconButton>
      {open && (
        <SheetShell title={title || t('trip.moreActions')} onClose={() => { setOpen(false); btnRef.current?.focus(); }} anchorRef={anchored ? btnRef : null} width={420} className={`tff-card-sheet trip-more-sheet ${sheetClass}`} labelId="trip-more-title">
          {children}
          <ul className="tff-menu-rows trip-more-menu">
            {shown.map((it) => {
              const Icon = it.Icon || HouseIcon.moreSolid;
              if (it.href) {
                return (
                  <li key={it.key} className={it.divider ? 'trip-more-later' : undefined}>
                    <Button variant="quiet" href={it.href} external className={`tff-card-item trip-more-item is-out ${it.className || ''}`}
                      onClick={() => setOpen(false)} iconAfter={<HouseIcon.outLink size={16} className="trip-more-out" aria-hidden="true" />}>
                      <span className="tff-menu-disc" aria-hidden="true"><Icon size={20} /></span>
                      <span className="tff-menu-t">{it.label}{it.sub && <small>{it.sub}</small>}</span>
                    </Button>
                  </li>
                );
              }
              return (
                <li key={it.key} className={it.divider ? 'trip-more-later' : undefined}>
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

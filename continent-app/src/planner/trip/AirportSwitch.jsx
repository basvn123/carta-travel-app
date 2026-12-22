import { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { formatMoney } from '../../lib/money.js';
import { airportChoices } from './airportChoices.js';

/**
 * "Another airport" on the flight there's ticket (K1 all-tabs polish, owner
 * notes 86 and 87; it replaces the line "Flies from Brussels, your nearest
 * airport", T861). The button opens the airports the traveller ticked, the
 * one the trip flies from marked, each with what it costs or saves door to
 * door (the fare and the way to the airport and back) against that one; a
 * tap flies the trip from there. When one of them is cheaper the button says
 * so. Shown only when there is another airport to pick.
 *
 *   cartaFlight  priced.cartaFlight (home, nearest, airports)
 *   nameOf(iata) the airport's town, in the reader's language
 *   onSwap(iata) pins the trip to that airport (the planner's anchorOrigin)
 */
export function AirportSwitch({ cartaFlight, nameOf, onSwap = null }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const { rows, saving } = airportChoices(cartaFlight);
  if (!onSwap || rows.length < 2) return null;
  const money = (eur) => formatMoney(Math.abs(eur), { precision: 'whole', locale: lang });
  const worth = (row) => {
    if (row.current) return t('tp.air.now');
    if (Math.abs(row.diff || 0) >= 1) return t(row.diff < 0 ? 'tp.air.cheaper' : 'tp.air.dearer', { price: money(row.diff) });
    return row.nearest ? t('tp.air.closest') : '';
  };
  const close = () => { setOpen(false); btnRef.current?.focus(); };
  // Another airport may turn a priced ticket into an open one, which redraws
  // the button: the focus goes to the one that stands there then.
  const pick = (iata) => {
    close();
    onSwap(iata);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => document.querySelector('.ftk-air')?.focus({ preventScroll: true })));
  };
  return (
    <>
      <Pressable ref={btnRef} className="ftk-air" haptic="tick" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <span>{t('tp.air.other')}</span>
        {saving >= 1 && <small>{t('tp.air.cheaper', { price: money(saving) })}</small>}
      </Pressable>
      {open && (
        <SheetShell title={t('tp.air.other')} onClose={close} anchorRef={btnRef} width={420} className="tff-card-sheet trip-more-sheet pass-menu ftk-air-sheet">
          <ul className="tff-menu-rows trip-more-menu">
            {rows.map((row) => (
              <li key={row.iata}>
                <Button variant="quiet" className={`tff-card-item trip-more-item${row.current ? ' is-lead is-now' : ''}`} haptic="tick"
                  aria-pressed={row.current} data-airport={row.iata} onClick={() => (row.current ? close() : pick(row.iata))}>
                  <span className="tff-menu-disc" aria-hidden="true">{row.current ? <HouseIcon.check size={20} /> : <HouseIcon.wayFly size={20} />}</span>
                  <span className="tff-menu-t">{`${nameOf(row.iata)} (${row.iata})`}{worth(row) && <small>{worth(row)}</small>}</span>
                </Button>
              </li>
            ))}
          </ul>
        </SheetShell>
      )}
    </>
  );
}

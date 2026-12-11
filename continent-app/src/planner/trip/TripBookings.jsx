import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Tabs } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { TripExtras } from '../TripExtras.jsx';
import { bookingKind } from './tripKit.js';
import '../../styles/78-trip-kit.css';

const KIND_ICON = { flight: HouseIcon.flight, stay: HouseIcon.bed, leg: HouseIcon.train, car: HouseIcon.car, other: HouseIcon.ticket };

/**
 * Notities | Boekingen (K1 round 2, L11, comp `Notities.dc.html`): the
 * Notities tab's own switch, centred, the same look as Kosten | Saldo's
 * (a cream track with a hairline, the chosen one terracotta).
 */
export function NotesSwitch({ value, onChange, panelId }) {
  const { t } = useI18n();
  return (
    <div className="kit-sw-wrap">
      <Tabs className="kit-sw" label={t('kit.notesOrBookings')} value={value} onChange={onChange} panelId={panelId}
        tabs={[{ id: 'notes', label: t('tp.notes.title') }, { id: 'books', label: t('plan.toolBookings') }]} />
    </div>
  );
}

/**
 * Boekingen (K1 round 2, L11: it left the Reiskit for Notities). The trip's
 * bookings as rows on one cream card: a disc with its kind, the title, the
 * date line and a chevron; a booked one has a terracotta disc and says
 * Geboekt. A row opens its record (booked, reference, price, link: the
 * Reiskit sheet's own editor); "Boeking toevoegen" opens the booking reader
 * (paste the mail, scan or upload) with a row typed by hand as the other way.
 *
 *   rows      the trip's bookable parts [{ key, label, estimate, when }]
 *   extras, onChange   the trip's extras record and its writer
 *   days, importContext   as TripExtras takes them
 */
export function TripBookings({ rows = [], extras, onChange, days = [], importContext = null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(null);
  const bookings = extras.bookings || {};
  const custom = Object.keys(bookings).filter((k) => k.startsWith('custom:')).sort()
    .map((key) => ({ key, custom: true, label: bookings[key]?.label || '', when: '' }));
  const all = [...rows, ...custom];
  const sheetRow = open && open !== 'add' ? all.find((r) => r.key === open) : null;
  return (
    <section className="tbk" aria-label={t('plan.toolBookings')} data-tbk="list">
      {all.length > 0 && (
        <ul className="tbk-card">
          {all.map((r) => {
            const b = bookings[r.key] || {};
            const Icon = KIND_ICON[bookingKind(r.key)];
            const sub = [r.when, b.done ? (b.ref ? `${t('kit.booked')} ${b.ref}` : t('kit.booked')) : ''].filter(Boolean);
            return (
              <li key={r.key}>
                <Pressable className={`tbk-row${b.done ? ' is-booked' : ''}`} haptic="tick" aria-haspopup="dialog" onClick={() => setOpen(r.key)} data-tbk="row">
                  <span className="tbk-disc" aria-hidden="true">{b.done ? <HouseIcon.check size={20} /> : <Icon size={22} />}</span>
                  <span className="tbk-tx">
                    <b>{r.label || t('kit.ownBooking')}</b>
                    {sub.length > 0 && <span>{sub.map((s, i) => <span key={i}>{s}</span>)}</span>}
                  </span>
                  <HouseIcon.next size={18} className="tbk-go" />
                </Pressable>
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="primary" block className="tbk-add" haptic="tick" iconStart={<HouseIcon.plus size={20} />} aria-haspopup="dialog" onClick={() => setOpen('add')} data-tbk="add">
        {t('kit.addBooking')}
      </Button>
      <p className="tbk-how">{t('kit.addBookingHow')}</p>
      {open && (open === 'add' || sheetRow) && (
        <SheetShell title={open === 'add' ? t('kit.addBooking') : (sheetRow.label || t('kit.ownBooking'))} onClose={() => setOpen(null)}
          labelId="tbk-sheet-title" width={520} className="itin-tool-sheet tbk-sheet">
          <TripExtras
            only="bookings"
            rows={rows}
            extras={extras}
            onChange={onChange}
            days={days}
            importContext={importContext}
            rowKey={open === 'add' ? null : open}
            importOnly={open === 'add'}
            onAdded={(key) => setOpen(key)}
          />
        </SheetShell>
      )}
    </section>
  );
}

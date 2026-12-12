import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Tabs } from '../../components/ui/index.js';
import '../../styles/78-trip-kit.css';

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

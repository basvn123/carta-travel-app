import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Button } from '../../../components/ui/index.js';
import { PartyControl, useSettings } from '../../../components/SettingsLine.jsx';
import table from '../../../assets/clay/table.webp';

/** Wie: adults, children and babies on the app's own steppers, under the table. */
export function PartyChoice({ close }) {
  const { t } = useI18n();
  const s = useSettings();
  if (!s) return null;
  return (
    <>
      <img className="cho-hero" src={table} alt="" />
      <PartyControl s={s} />
      <Button variant="primary" block className="cho-done" onClick={close}>{t('settings.done')}</Button>
    </>
  );
}

import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Button } from '../../../components/ui/index.js';
import { OriginControl, useSettings } from '../../../components/SettingsLine.jsx';

/** Thuis: the app's own departure picker, with the airports in reach. It
 *  stays open after a pick, because the airports are the second half. */
export function HomeChoice({ close }) {
  const { t } = useI18n();
  const s = useSettings();
  if (!s) return null;
  return (
    <>
      <OriginControl s={s} />
      <Button variant="primary" block className="cho-done" onClick={close}>{t('settings.done')}</Button>
    </>
  );
}

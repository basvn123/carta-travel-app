import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { EMAILS_OFF, loadEmailPrefs, saveEmailPrefs } from './emailPrefs.js';
import { Group, ReadFailed, SwitchRow } from './parts.jsx';

/** The comp's order: the news a traveller waits for first. */
const MAILS = [['price_drops', 'acp.mailPrice'], ['trip_reminders', 'acp.mailTrip']];

/**
 * E-mails (comp 05), behind EMAILS_ON (lib/pricing.js): the two mails, off
 * until switched on, each saving at once (emailPrefs.js, migration 060).
 */
export function EmailsView({ userId }) {
  const { t, lang } = useI18n();
  const [prefs, setPrefs] = useState(null);
  const [state, setState] = useState('loading');
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setState('loading');
    loadEmailPrefs(userId).then((res) => { if (live) { setState(res.state); setPrefs(res.prefs || null); } });
    return () => { live = false; };
  }, [userId, tick]);
  const flip = async (id, on) => {
    const was = prefs;
    const next = { ...EMAILS_OFF, ...prefs, [id]: on };
    setPrefs(next);
    setFailed(false);
    const res = await saveEmailPrefs(userId, next, lang);
    if (res.state !== 'ok') { setPrefs(was); setFailed(true); }
  };
  if (state === 'error' || state === 'missing') {
    return <ReadFailed line={t('acp.readFailed')} again={t('acp.again')} onAgain={() => setTick((n) => n + 1)} />;
  }
  return (
    <>
      <Group id="ap-mails">
        {MAILS.map(([id, label]) => (
          <SwitchRow key={id} label={t(label)} checked={!!prefs?.[id]} disabled={!prefs} onChange={(on) => flip(id, on)} />
        ))}
      </Group>
      {failed && <p className="ap-err" role="alert">{t('ac2.emailsError')}</p>}
    </>
  );
}

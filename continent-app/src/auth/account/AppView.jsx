import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { ChoiceRows } from '../../components/ui/index.js';
import { PriceViewSwitch } from '../../components/PriceViewSwitch.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { hapticsAvailable, hapticsOn, onHapticsSetting, setHapticsSetting } from '../../lib/haptics.js';
import { ApIcon } from './icons.jsx';
import { Group, Row, SwitchRow } from './parts.jsx';

/** "Trillen bij tikken": only where this device can vibrate, so nobody gets a
 *  setting that does nothing. Kept per device. */
function HapticsRow() {
  const { t } = useI18n();
  const [on, setOn] = useState(hapticsOn);
  const [available] = useState(hapticsAvailable);
  useEffect(() => onHapticsSetting(() => setOn(hapticsOn())), []);
  if (!available) return null;
  return <SwitchRow label={t('settings.haptics')} checked={on} onChange={(next) => setHapticsSetting(next ? 'on' : 'off')} />;
}

/** App (comp 05): the language, how prices read when more than one travels,
 *  and the vibration. */
export function AppView() {
  const { t, lang, setLang, languages } = useI18n();
  const [open, setOpen] = useState(false);
  const langRef = useRef(null);
  const party = useSettings()?.party ?? 2;
  const current = languages.find((l) => l.code === lang) || languages[0];
  return (
    <Group id="ap-app">
      <Row icon={ApIcon.chat} label={t('account.language')} value={current.label} expanded={open} rowRef={langRef} onClick={() => setOpen((o) => !o)} />
      {open && (
        <div className="ap-open is-list">
          <ChoiceRows
            label={t('account.language')}
            value={[lang]}
            options={languages.map((l) => ({ value: l.code, icon: null, label: l.label }))}
            onPick={(code) => { setLang(code); setOpen(false); langRef.current?.focus(); }}
          />
        </div>
      )}
      {party > 1 && <Row icon={ApIcon.euro} label={t('ac.showPrices')}><PriceViewSwitch className="ap-seg" /></Row>}
      <HapticsRow />
    </Group>
  );
}

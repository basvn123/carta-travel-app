import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { ApIcon } from './icons.jsx';
import { Group, ReadFailed, Row, SwitchRow } from './parts.jsx';

/** The four switches in the comp's order, with the names Vrienden gives them. */
const SEES = [
  ['showCountries', 'fr.swCountries'], ['showTips', 'fr.swTips'],
  ['showMeet', 'fr.swMeet'], ['showSaves', 'fr.swSaves'],
];

/** Friends and privacy (comp 04): all four switches right here, and the
 *  handle friends find you by.
 *
 *    sees  useSees */
export function FriendsPrivacyView({ sees, profile, hrefOf, go }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const flip = async (key, on) => {
    setFailed(false);
    try { await sees.set({ [key]: on }); } catch { setFailed(true); }
  };
  return (
    <>
      <Group id="ap-see-h" title={t('acp.seeYou')}>
        {SEES.map(([key, label]) => (
          <SwitchRow key={key} label={t(label)} checked={sees.ready && !!sees.visibility[key]} disabled={!sees.ready} onChange={(on) => flip(key, on)} />
        ))}
      </Group>
      {failed && <p className="ap-err" role="alert">{t('ac2.emailsError')}</p>}
      {profile.state === 'failed' && <ReadFailed line={t('acp.profileFailed')} again={t('acp.again')} onAgain={profile.retry} />}
      {profile.state === 'ok' && (
        <Group id="ap-find-h" title={t('acp.find')}>
          <Row
            icon={ApIcon.person}
            label={t('profile.handle')}
            value={profile.handle ? `@${profile.handle}` : t('choice.pick')}
            href={hrefOf('profile')}
            onClick={() => go('profile', 'together')}
          />
        </Group>
      )}
    </>
  );
}

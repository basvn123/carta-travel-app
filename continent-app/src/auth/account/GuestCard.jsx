import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import trunk from '../../assets/clay/trunk.webp';
import { GoogleButton } from '../GoogleButton.jsx';

/**
 * Signed out (comp 06): one reason to sign in and the two ways to do it. In a
 * build without accounts it says so, where the page once left the card out
 * without a word.
 */
export function GuestCard({ canSignIn, onEmail }) {
  const { t } = useI18n();
  return (
    <section className="ap-guest" aria-labelledby="ap-guest-h">
      <img src={trunk} alt="" />
      <div className="ap-guest-bx">
        <h2 id="ap-guest-h">{t(canSignIn ? 'acp.guest' : 'acp.guestOff')}</h2>
        {canSignIn ? (
          <>
            <GoogleButton />
            <Pressable className="ap-pill is-go" haptic="tick" onClick={onEmail}>{t('ac.signInEmail')}</Pressable>
          </>
        ) : <p>{t('acp.guestOffP')}</p>}
      </div>
    </section>
  );
}

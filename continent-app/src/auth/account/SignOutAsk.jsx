import React, { useEffect, useRef } from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';

/**
 * Before any sign-out, here or everywhere: does this device's copy of the
 * traveller's trips go too (T1054, P-09)? Right on a shared phone, a loss on
 * their own, and not everything on the device is in the account, so it is
 * their call. It stands where it was asked and takes the focus there.
 *
 *   onAnswer(true)   sign out and remove
 *   onAnswer(false)  sign out, keep them here
 */
export function SignOutAsk({ busy = false, error = '', onAnswer, onCancel }) {
  const { t } = useI18n();
  const box = useRef(null);
  const head = useRef(null);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return (
    <div className="ap-ask" role="group" aria-labelledby="ap-ask-h" ref={box}>
      <h3 id="ap-ask-h" ref={head} tabIndex={-1} data-focus-quiet="">{t('account.outAsk')}</h3>
      <p>{t('account.outAskP')}</p>
      {error && <p className="ap-err" role="alert">{error}</p>}
      <Pressable className="ap-pill is-go" haptic="confirm" disabled={busy} onClick={() => onAnswer(true)}>{t('account.outClear')}</Pressable>
      <Pressable className="ap-pill" haptic="confirm" disabled={busy} onClick={() => onAnswer(false)}>{t('account.outKeep')}</Pressable>
      <Pressable className="ap-pill is-bare" haptic="tick" disabled={busy} onClick={onCancel}>{t('auth.cancel')}</Pressable>
    </div>
  );
}

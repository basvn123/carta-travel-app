import React, { useState } from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { MIN_PASSWORD_LENGTH, passwordMeetsRules } from '../../lib/passwordStrength.js';
import { useAuth } from '../AuthContext.jsx';
import { authErrorText, reauthErrorText } from '../authErrors.js';
import { PasswordField } from '../PasswordField.jsx';
import { FieldMark, Notice, PasswordChecklist } from './fields.jsx';

/**
 * Change the password, in place under its row. The current one is checked
 * first: holding a session is not proof of identity, an unlocked phone is
 * enough for that. An account made with Google has none, and gets a link by
 * e-mail to set one.
 */
export function PasswordForm({ hasPassword, name, email }) {
  const { t } = useI18n();
  const { reauthenticate, updatePassword, signOutOtherDevices, sendPasswordReset } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  // Errors that belong to one field sit under that field; `error` is only for
  // what the form as a whole failed at, which in practice means the network.
  const [fieldError, setFieldError] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  // Off by default: signing out the other devices is the right thing to offer
  // here and the wrong thing to do to somebody who only wanted a new password.
  const [others, setOthers] = useState(false);
  // The reset link says what it is about to do before it does it: a reset mail
  // nobody quite meant to ask for is a small fright.
  const [forgot, setForgot] = useState(false);

  // One source for the checklist and the button, so the button can never be
  // pressable over a rule the list still shows as unmet.
  const context = { name, email };
  const rulesMet = passwordMeetsRules(next, context);
  const matches = !!confirm && next === confirm;
  const clear = (field) => setFieldError((cur) => (cur[field] ? { ...cur, [field]: '' } : cur));

  const submit = async (e) => {
    e.preventDefault();
    // A second submit while the first is in flight would write the password
    // against a session that is already moving.
    if (busy) return;
    setError('');
    setNotice('');
    setFieldError({});
    if (!current) { setFieldError({ current: t('account.errCurrentPasswordMissing') }); return; }
    if (!rulesMet) { setFieldError({ next: t('account.errPasswordRules') }); return; }
    if (!matches) { setFieldError({ confirm: t('account.errPasswordMismatch') }); return; }
    if (next === current) { setFieldError({ next: t('account.errPasswordSame') }); return; }
    setBusy(true);
    try {
      try {
        await reauthenticate(current);
      } catch (err) {
        setFieldError({ current: reauthErrorText(err, t) });
        return;
      }
      await updatePassword(next);
      // The password is changed either way. If the sweep of the other devices
      // fails, say so instead of letting the notice imply a laptop was signed
      // out when it was not.
      let swept = false;
      if (others) {
        try { await signOutOtherDevices(); swept = true; } catch { setError(t('account.errSignOutOthers')); }
      }
      setNotice(t(swept ? 'account.passwordUpdatedOthers' : 'account.passwordUpdated'));
      setCurrent('');
      setNext('');
      setConfirm('');
      setOthers(false);
    } catch (err) {
      setError(authErrorText(err, t, 'account.errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  // The link the sign-in screen sends too, to the address already on file.
  const sendReset = async () => {
    if (busy) return;
    setError('');
    setNotice('');
    setFieldError({});
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setForgot(false);
      setNotice(t('account.resetSent', { email }));
    } catch (err) {
      setError(authErrorText(err, t, 'account.errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const errorLine = error && <div className="auth-error" role="alert">{error}</div>;
  if (!hasPassword) {
    return (
      <div className="ap-open">
        {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
        <p>{t('account.noPasswordHint')}</p>
        {errorLine}
        <Pressable className="ap-pill" haptic="confirm" onClick={sendReset} disabled={busy} aria-busy={busy || undefined}>
          {busy ? t('account.pleaseWait') : t('account.sendSetPassword')}
        </Pressable>
      </div>
    );
  }
  return (
    /* noValidate: every rule is checked live and reported in the page's own
       voice; the browser's bubble would talk over it in the browser's
       language. `required` stays, for the semantics and the screen reader. */
    <form className="ap-open auth-form" onSubmit={submit} noValidate>
      {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
      <PasswordField
        id="acct-current-pw"
        label={t('account.currentPassword')}
        value={current}
        onChange={(v) => { setCurrent(v); clear('current'); }}
        autoComplete="current-password"
        placeholder={t('account.currentPasswordPlaceholder')}
        required
        error={fieldError.current || ''}
      />
      {!forgot ? (
        <Pressable className="ap-textlink" haptic="tick" onClick={() => setForgot(true)} disabled={busy}>{t('account.forgotPassword')}</Pressable>
      ) : (
        <div className="ap-forgot">
          <p>{t('account.forgotConfirm', { email })}</p>
          <div className="ap-acts">
            <Pressable className="ap-pill" haptic="tick" onClick={() => setForgot(false)}>{t('account.forgotCancel')}</Pressable>
            <Pressable className="ap-pill is-go" haptic="confirm" onClick={sendReset} disabled={busy}>
              {busy ? t('account.pleaseWait') : t('account.forgotSend')}
            </Pressable>
          </div>
        </div>
      )}
      <PasswordField
        id="acct-new-pw"
        label={t('account.newPassword')}
        value={next}
        onChange={(v) => { setNext(v); clear('next'); }}
        autoComplete="new-password"
        placeholder={t('account.newPasswordPlaceholder', { n: MIN_PASSWORD_LENGTH })}
        required
        error={fieldError.next || ''}
        hint={next ? <PasswordChecklist password={next} context={context} /> : null}
      />
      <PasswordField
        id="acct-confirm-pw"
        label={t('account.confirmNewPassword')}
        value={confirm}
        onChange={(v) => { setConfirm(v); clear('confirm'); }}
        autoComplete="new-password"
        placeholder={t('account.confirmNewPasswordPlaceholder')}
        required
        error={fieldError.confirm || ''}
        mark={confirm ? <FieldMark show ok={matches} okLabel={t('account.reqMatch')} badLabel={t('account.errPasswordMismatch')} /> : null}
        // The tick alone carries the good news; only the bad news needs a sentence.
        hint={confirm && !matches ? <p className="pw-match">{t('account.errPasswordMismatch')}</p> : null}
      />
      <label className="auth-check">
        <input type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} />
        <span>{t('account.signOutOthers')}</span>
      </label>
      {errorLine}
      <Pressable type="submit" className="ap-pill is-go" disabled={busy || !current || !rulesMet || !matches} aria-busy={busy || undefined}>
        {busy ? t('account.pleaseWait') : t('account.updatePassword')}
      </Pressable>
    </form>
  );
}

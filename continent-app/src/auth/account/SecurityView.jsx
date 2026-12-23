import React, { useState } from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { useAuth } from '../AuthContext.jsx';
import { authErrorText } from '../authErrors.js';
import { ApIcon } from './icons.jsx';
import { IS_ACCOUNT_MOCK } from './accountMock.js';
import { PasswordForm } from './PasswordForm.jsx';
import { SignOutAsk } from './SignOutAsk.jsx';
import { Group, Row } from './parts.jsx';
import { YourData } from './YourData.jsx';

/** Google on the account: linked or not, and the one thing to do about it. */
function GoogleRow({ user }) {
  const { t } = useI18n();
  const { linkGoogle, unlinkGoogle } = useAuth();
  const linked = Array.isArray(user.identities) && user.identities.length
    ? user.identities.map((i) => i.provider) : (user.app_metadata?.providers || []);
  // The mock flips Google in memory; a real account reads its identities.
  const [mock, setMock] = useState(null);
  const on = mock ?? linked.includes('google');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reason = (e) => {
    const code = String(e?.code || '');
    const msg = String(e?.message || '');
    if (code === 'manual_linking_disabled' || /manual linking/i.test(msg)) return t('ac2.linkOff');
    if (code === 'identity_already_exists' || /already linked|already exists/i.test(msg)) return t('ac2.linkTaken');
    if (code === 'single_identity_not_deletable') return t('ac2.unlinkLast');
    return authErrorText(e, t, 'account.errGeneric');
  };
  const flip = async () => {
    setError('');
    if (IS_ACCOUNT_MOCK) { setMock(!on); setOpen(false); return; }
    setBusy(true);
    try {
      if (on) await unlinkGoogle(); else await linkGoogle();
      setOpen(false);
    } catch (e) {
      setError(reason(e));
    } finally {
      setBusy(false);
    }
  };
  const label = t('ac.google');
  const value = t(on ? 'ac.connected' : 'ac.notConnected');
  // The only way into the account cannot be unlinked, so the row just says it.
  if (on && !linked.some((p) => p !== 'google')) return <Row icon={ApIcon.link} label={label} value={value} />;
  return (
    <>
      <Row icon={ApIcon.link} label={label} value={value} expanded={open} onClick={() => { setError(''); setOpen((o) => !o); }} />
      {open && (
        <div className="ap-open">
          {error && <div className="auth-error" role="alert">{error}</div>}
          <Pressable className={`ap-pill${on ? '' : ' is-go'}`} haptic="confirm" disabled={busy} aria-busy={busy || undefined} onClick={flip}>
            {t(on ? 'ac2.disconnectGoogle' : 'ac2.connectGoogle')}
          </Pressable>
        </div>
      )}
    </>
  );
}

/**
 * Security and data (comp 03): signing in, the devices, your data. Signing
 * out everywhere is its own choice here; "Uitloggen" on the front page ends
 * this device only (owner, 2026-12-22). Both ask about this device's trips
 * first, where they were tapped.
 *
 *   out  useSignOut (AccountPanel): { ask, busy, error, start, answer, cancel }
 */
export function SecurityView({ user, hasPassword, name, facts, entitlement, hrefOf, go, out, onDeleted }) {
  const { t } = useI18n();
  const [pwOpen, setPwOpen] = useState(false);
  const email = user.email || '';
  return (
    <>
      <Group id="ap-in-h" title={t('acp.signIn')}>
        <Row icon={ApIcon.mail} label={t('account.email')} value={email} href={hrefOf('profile')} onClick={() => go('profile', 'security')} />
        <Row icon={ApIcon.lock} label={t('ac.password')} value={hasPassword ? null : t('ac.notSet')} expanded={pwOpen} onClick={() => setPwOpen((o) => !o)} />
        {pwOpen && <PasswordForm hasPassword={hasPassword} name={name} email={email} />}
        <GoogleRow user={user} />
      </Group>
      <Group id="ap-dev-h" title={t('acp.devices')}>
        {out.ask === 'all'
          ? <SignOutAsk busy={out.busy} error={out.error} onAnswer={out.answer} onCancel={out.cancel} />
          : <Row icon={ApIcon.out} label={t('acp.outAll')} rowRef={out.allRef} onClick={() => out.start('all')} />}
      </Group>
      <YourData
        hasPassword={hasPassword}
        email={email}
        facts={facts}
        entitlement={entitlement}
        aiHref={hrefOf('ai')}
        onAi={() => go('ai')}
        onDeleted={onDeleted}
      />
    </>
  );
}

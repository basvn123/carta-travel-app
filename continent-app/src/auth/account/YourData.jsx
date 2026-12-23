import React, { useState } from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { PASSES_ON } from '../../lib/pricing.js';
import { useAuth } from '../AuthContext.jsx';
import { authErrorText, reauthErrorText } from '../authErrors.js';
import { ApIcon } from './icons.jsx';
import { Notice, ProveIt } from './fields.jsx';
import { LegalRow } from './LegalRow.jsx';
import { Group, Row } from './parts.jsx';
import { leaveForCleanAddress } from '../signOut.js';

/** Hand the data over as a file. A Blob and an object URL rather than a data:
 *  address, because a large trip archive would overflow what an address can
 *  carry; indented, because a person using a data right should be able to
 *  open the file and read it. */
function saveFile(data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `viantra-data-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Download and delete ask the same question first: the password, or the
 * address typed out when the account has none (fields.jsx, ProveIt). The file
 * is the whole account in one place, so an open session is not enough.
 */
function useProof({ hasPassword, email }) {
  const { t } = useI18n();
  const { reauthenticate } = useAuth();
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reset = () => { setPassword(''); setTyped(''); setError(''); };
  /** Runs `act` once the proof holds; true when it went through. */
  const run = async (act) => {
    setError('');
    if (hasPassword && !password) { setError(t('account.errCurrentPasswordMissing')); return false; }
    if (!hasPassword && typed.trim().toLowerCase() !== email.toLowerCase()) { setError(t('account.errDeleteEmail')); return false; }
    setBusy(true);
    try {
      if (hasPassword) {
        try { await reauthenticate(password); } catch (err) { setError(reauthErrorText(err, t)); return false; }
      }
      await act();
      return true;
    } catch (err) {
      // Most likely the function on the server is missing. Said out loud: a
      // data right never fails in silence.
      setError(authErrorText(err, t, 'account.errGeneric'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, reset, run, fields: { hasPassword, email, password, onPassword: setPassword, typed, onTyped: setTyped } };
}

const KEPT = ['keepAccount', 'keepPassport', 'keepDeleted', 'keepLogs', 'keepWaitlist', 'keepRecords'];
const COUNTS = [
  ['trips', 'ac.nTrips'], ['saves', 'ac.nSaves'], ['photos', 'ac.nPhotos'],
  ['dayPlans', 'ac.nDayPlans'], ['friends', 'ac.nFriends'], ['chats', 'ac.nChats'],
];

/** Your data: take it along, see what is kept, read the terms, delete it all. */
export function YourData({ hasPassword, email, facts, entitlement, aiHref, onAi, onDeleted }) {
  const { t } = useI18n();
  const { exportUserData, deleteAccount } = useAuth();
  const [open, setOpen] = useState('');
  const [done, setDone] = useState(false);
  const take = useProof({ hasPassword, email });
  const remove = useProof({ hasPassword, email });
  const toggle = (id) => {
    take.reset();
    remove.reset();
    setDone(false);
    setOpen((cur) => (cur === id ? '' : id));
  };

  const onExport = async () => {
    if (await take.run(async () => saveFile(await exportUserData()))) { toggle('take'); setDone(true); }
  };
  const onDelete = async () => {
    if (await remove.run(deleteAccount)) { onDeleted(); leaveForCleanAddress(); }
  };
  // What deleting does to a pass, said inside the question, while passes are sold.
  const passNote = !PASSES_ON || !entitlement.known ? ''
    : entitlement.tier === 'year' ? t('ac.deleteEndsYear') : entitlement.tier === 'trip' ? t('ac.deleteEndsTrip') : '';
  const counts = COUNTS.filter(([k]) => facts[k]);

  return (
    <Group id="ap-data-h" title={t('account.dataTitle')}>
      <Row icon={ApIcon.load} label={t('account.exportBtn')} expanded={open === 'take'} onClick={() => toggle('take')} />
      {open === 'take' && (
        <div className="ap-open">
          <p>{t('account.exportConfirmHint')}</p>
          <ProveIt id="acct-export" {...take.fields} />
          {take.error && <div className="auth-error" role="alert">{take.error}</div>}
          <div className="ap-acts">
            <Pressable className="ap-pill" haptic="tick" onClick={() => toggle('take')}>{t('account.exportCancel')}</Pressable>
            <Pressable className="ap-pill is-go" haptic="confirm" onClick={onExport} disabled={take.busy}>
              {take.busy ? t('account.pleaseWait') : t('account.exportConfirm')}
            </Pressable>
          </div>
        </div>
      )}
      {done && <div className="ap-open"><Notice onClose={() => setDone(false)}>{t('account.exportDone')}</Notice></div>}
      <Row icon={ApIcon.info} label={t('account.keepBtn')} expanded={open === 'kept'} onClick={() => toggle('kept')} />
      {open === 'kept' && (
        <div className="ap-open">
          {counts.length > 0 && (
            <dl className="ap-counts">
              {counts.map(([k, label]) => <div key={k}><dt>{t(label)}</dt><dd>{facts[k]}</dd></div>)}
            </dl>
          )}
          {/* The plain version of docs/legal/ARTICLE30.md section 2a. */}
          <ul className="ap-kept">{KEPT.map((k) => <li key={k}>{t(`account.${k}`)}</li>)}</ul>
        </div>
      )}
      <LegalRow><Row label={t('ac.ai')} href={aiHref} onClick={onAi} /></LegalRow>
      <Row icon={ApIcon.close} label={t('account.deleteBtn')} expanded={open === 'remove'} onClick={() => toggle('remove')} />
      {open === 'remove' && (
        <div className="ap-open">
          <p>{t('account.deleteHint')}</p>
          {passNote && <p>{passNote}</p>}
          <ProveIt id="acct-delete" {...remove.fields} />
          {remove.error && <div className="auth-error" role="alert">{remove.error}</div>}
          <div className="ap-acts">
            <Pressable className="ap-pill" haptic="tick" onClick={() => toggle('remove')}>{t('account.deleteKeep')}</Pressable>
            <Pressable className="ap-pill is-ink" haptic="confirm" onClick={onDelete} disabled={remove.busy}>
              {remove.busy ? t('account.pleaseWait') : t('account.deleteForever')}
            </Pressable>
          </div>
        </div>
      )}
    </Group>
  );
}

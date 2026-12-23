import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useAuth } from '../AuthContext.jsx';
import { leaveForCleanAddress } from '../signOut.js';
import { IS_ACCOUNT_MOCK } from './accountMock.js';

/**
 * The two ways out and the question before them.
 *
 *   ask     null | 'here' | 'all': which question is open
 *   start   opens it; nothing is signed out yet
 *   answer  (clearDevice) signs out: this device, or every one
 *   cancel  closes it and gives the focus back to what was tapped
 */
export function useSignOut({ onOut }) {
  const { t } = useI18n();
  const { signOut, signOutEverywhere } = useAuth();
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const hereRef = useRef(null);
  const allRef = useRef(null);
  const back = useRef(null);

  // The button returns to the page only after the question has gone.
  useEffect(() => {
    if (ask || !back.current) return;
    (back.current === 'all' ? allRef : hereRef).current?.focus();
    back.current = null;
  }, [ask]);

  const start = (which) => { setError(''); setAsk(which); };
  const cancel = () => { back.current = ask; setAsk(null); };
  const answer = async (clearDevice) => {
    if (busy) return;
    if (IS_ACCOUNT_MOCK) { cancel(); return; }
    setError('');
    setBusy(true);
    try {
      await (ask === 'all' ? signOutEverywhere : signOut)({ clearDevice });
      setAsk(null);
      onOut();
      // A fresh page drops the copies already held in memory by open screens.
      if (clearDevice) leaveForCleanAddress();
    } catch {
      setError(t(ask === 'all' ? 'acp.outAllFailed' : 'acp.outFailed'));
    } finally {
      setBusy(false);
    }
  };
  return { ask, busy, error, start, answer, cancel, hereRef, allRef };
}

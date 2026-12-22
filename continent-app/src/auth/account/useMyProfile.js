import { useCallback, useEffect, useState } from 'react';
import { fetchMyProfile } from '../profiles.js';
import { ACCOUNT_MOCK, IS_ACCOUNT_MOCK, MOCK_PROFILE } from './accountMock.js';

/**
 * The traveller's own profile row: the handle friends find them by and the
 * emoji friends see. It lives in public.profiles, apart from the auth user.
 *
 *   state   loading | ok | missing | failed
 *
 * `missing` is a project without the table: nothing to show and nothing the
 * traveller can do. `failed` is a read that did not come back: the page says
 * so and offers `retry`, where it once hid the username without a word.
 */
export function useMyProfile(userId) {
  const [row, setRow] = useState({ state: 'loading', handle: '', emoji: '' });
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!userId) { setRow({ state: 'missing', handle: '', emoji: '' }); return undefined; }
    if (IS_ACCOUNT_MOCK) {
      const state = ACCOUNT_MOCK === 'failed' ? 'failed' : 'ok';
      setRow({ state, handle: MOCK_PROFILE.handle, emoji: MOCK_PROFILE.avatarEmoji });
      return undefined;
    }
    let live = true;
    setRow({ state: 'loading', handle: '', emoji: '' });
    fetchMyProfile(userId).then(
      (r) => { if (live) setRow({ state: r ? 'ok' : 'missing', handle: r?.handle || '', emoji: r?.avatar_emoji || '' }); },
      (err) => {
        console.warn('[account] could not read your profile:', err?.message || err);
        if (live) setRow({ state: 'failed', handle: '', emoji: '' });
      },
    );
    return () => { live = false; };
  }, [userId, tick]);

  /** What was just saved, so the page shows it without reading again. */
  const saved = useCallback((patch) => setRow((cur) => ({ ...cur, ...patch })), []);
  return { ...row, retry, saved };
}

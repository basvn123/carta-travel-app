import { useState } from 'react';
import { togetherActions, useTogether } from '../../together/useTogether.js';
import { DEFAULT_VISIBILITY, VISIBILITY_KEYS } from '../friendVisibility.js';
import { IS_ACCOUNT_MOCK } from './accountMock.js';

/** What friends see, from the one store Vrienden writes. `ready` is false
 *  until it is read, so nothing is claimed about switches nobody read yet. */
export function useSees() {
  const tg = useTogether();
  const [mock, setMock] = useState({ ...DEFAULT_VISIBILITY });
  const visibility = IS_ACCOUNT_MOCK ? mock : tg.visibility;
  return {
    visibility,
    ready: IS_ACCOUNT_MOCK || (tg.signedIn && tg.loaded),
    missing: !IS_ACCOUNT_MOCK && tg.visibilityMissing,
    on: VISIBILITY_KEYS.filter((k) => visibility[k]).length,
    total: VISIBILITY_KEYS.length,
    set: async (patch) => {
      if (IS_ACCOUNT_MOCK) { setMock((cur) => ({ ...cur, ...patch })); return; }
      await togetherActions.setVisibility(patch);
    },
  };
}

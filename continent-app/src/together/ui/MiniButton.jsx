import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';

/**
 * The small button of Friends (K1, reel tabs v2, checkpoint E,
 * `friends-button-states.png`): Accept, Join, Ask to join, Propose in a
 * circle. 44 high. A network call shows what it came to, on the button:
 *
 *   state null       the word: terracotta, or `quiet` (cream with a hairline)
 *   'working'        closes to a 44 circle with a spinner (aria-busy)
 *   'done'           a cream pill with a tick and `doneLabel` ("Friends",
 *                    "Requested"); no longer a button
 *   'failed'         the outlined "Try again" with the retry mark; the
 *                    caller prints its one line under the row
 *
 * The haptic plays on the tap (Pressable), never after the call.
 */
export function MiniButton({ quiet = false, state = null, doneLabel = '', haptic = 'confirm', onClick, className = '', children, ...rest }) {
  const { t } = useI18n();
  if (state === 'done') {
    return (
      <span className={`fr-mini fr-mini-ok ${className}`.trim()} role="status">
        <HouseIcon.check size={18} />
        <span>{doneLabel || children}</span>
      </span>
    );
  }
  if (state === 'working') {
    return (
      <Pressable className={`fr-mini fr-mini-busy ${className}`.trim()} aria-busy="true" aria-disabled="true" {...rest}>
        <span className="sr-only">{children}</span>
        <span className="fr-mini-spin" aria-hidden="true" />
      </Pressable>
    );
  }
  if (state === 'failed') {
    return (
      <Pressable className={`fr-mini fr-mini-q fr-mini-fail ${className}`.trim()} haptic="warn" onClick={onClick} {...rest}>
        <HouseIcon.retry size={18} />
        <span>{t('fr.tryAgain')}</span>
      </Pressable>
    );
  }
  return (
    <Pressable className={`fr-mini${quiet ? ' fr-mini-q' : ''} ${className}`.trim()} haptic={haptic} onClick={onClick} {...rest}>
      {children}
    </Pressable>
  );
}

/**
 * Runs one network call and keeps its state for a MiniButton or the kit's
 * go pill: `[state, run, reset]`. `run(fn)` resolves true when the call
 * settled without throwing. State never moves on a faked wait.
 */
// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs to the button
export function useSend() {
  const [state, setState] = useState(null);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  const run = useCallback(async (fn) => {
    setState('working');
    try {
      await fn();
      if (live.current) setState('done');
      return true;
    } catch {
      if (live.current) setState('failed');
      return false;
    }
  }, []);
  const reset = useCallback(() => setState(null), []);
  return [state, run, reset];
}

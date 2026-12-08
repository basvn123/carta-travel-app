import { useEffect, useRef, useState } from 'react';
import { createPending, PENDING_MS } from './pending.js';

/**
 * The React side of the delayed commit (`pending.js`): one per screen.
 *   const p = usePending({ send: !example });
 *   p.hold(key, () => togetherActions.remove(id), t('…'), t('…failed'));
 *   items.filter((x) => !p.isHidden(x.id)); <DarkLine text={p.line?.text} onUndo={p.line && !p.line.failed ? p.undo : null} />
 * The held call runs when the line ends, on a second hold, when the page is
 * hidden or left (pagehide, visibilitychange) and on unmount, so a decline
 * is never lost because the app went to the background.
 */
export function usePending({ send = true, ms = PENDING_MS } = {}) {
  const [snap, setSnap] = useState(() => ({ hidden: new Set(), line: null }));
  const ref = useRef(null);
  if (!ref.current) ref.current = createPending({ ms, send, onChange: setSnap });
  const core = ref.current;

  useEffect(() => {
    const flush = () => { core.flush(); };
    const onVis = () => { if (document.visibilityState === 'hidden') core.flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
      core.flush();
    };
  }, [core]);

  return {
    hold: core.hold,
    undo: core.undo,
    dismiss: core.dismiss,
    isHidden: (key) => snap.hidden.has(key),
    line: snap.line,
  };
}

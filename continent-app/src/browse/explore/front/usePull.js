/*
 * A sheet's head as its handle (K1, the final round's comp): it follows the
 * finger down and lets go of itself past 110 px, else it settles back.
 *
 *   const pull = usePullDown(panelRef, close);
 *   <div className="head" {...pull}>
 */
import React from 'react';

const SHUT = 110;

export function usePullDown(ref, onShut) {
  const from = React.useRef(null);
  const shut = React.useRef(onShut);
  shut.current = onShut;
  return React.useMemo(() => {
    const end = (e, cancelled) => {
      if (from.current == null) return;
      const dy = e.clientY - from.current;
      from.current = null;
      const el = ref.current;
      if (el) { el.classList.remove('is-held'); el.style.removeProperty('--pull'); }
      if (!cancelled && dy > SHUT) shut.current?.();
    };
    return {
      onPointerDown: (e) => {
        if (e.button > 0 || e.target.closest('button')) return;
        from.current = e.clientY;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        ref.current?.classList.add('is-held');
      },
      onPointerMove: (e) => {
        if (from.current == null) return;
        ref.current?.style.setProperty('--pull', `${Math.max(0, e.clientY - from.current)}px`);
      },
      onPointerUp: (e) => end(e, false),
      onPointerCancel: (e) => end(e, true),
    };
  }, [ref]);
}

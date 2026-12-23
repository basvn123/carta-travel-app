import { haptic } from '../../../lib/haptics.js';

/** A plain click stays in the app (with its tick); a modified click opens the address. */
export function door(go) {
  return (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    haptic('tick');
    go();
  };
}

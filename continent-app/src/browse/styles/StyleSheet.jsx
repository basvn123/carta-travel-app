import React, { Suspense, lazy } from 'react';
import { loadPane } from './sheet/loadPane.js';
import { useStyleSheet } from './styleSheetStore.js';

const StylePane = lazy(() => loadPane().then((m) => ({ default: m.StylePane })));

/**
 * The style sheet's host (K1, Explore's final round, lane S). Rendered once,
 * in shell/AppOverlays.jsx; every price and every style card opens it with
 * openStyleSheet() (styleSheetStore.js).
 */
export function StyleSheetHost() {
  const s = useStyleSheet();
  if (!s.open) return null;
  return (
    <Suspense fallback={null}>
      <StylePane at={s} />
    </Suspense>
  );
}

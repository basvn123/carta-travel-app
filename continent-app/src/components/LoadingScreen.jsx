/*
 * LoadingScreen (G5, K1, HANDBOOK "Opening screen"): what the app shows while
 * it waits on the session or the travel data. The opening screen itself is
 * the static #boot-splash in index.html (src/lib/bootSplash.js runs it); this
 * component only holds it up while mounted, hands it the slow line in the
 * reader's language, and lets the gate open when it unmounts.
 *
 * If the page has no #boot-splash (an index.html cached from before it), it
 * draws the same first frame itself, at rest: terracotta, the cream Gate V
 * and the name, from the same classes.
 */
import React, { useLayoutEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { holdBootSplash, releaseBootSplash, setBootSplashWords } from '../lib/bootSplash.js';
import { BrandWordmark } from './BrandMarks.jsx';

// The Gate V as one contour (arch, then up and down the V): no edge runs along
// the V's base, so the mark's seam stroke never draws a line across it.
const GATE_V = 'M96 448V224A160 160 0 0 1 416 224V448H334L256 236L178 448Z';

export default function LoadingScreen() {
  const { t } = useI18n();
  const [hasSplash] = useState(() => typeof document !== 'undefined' && !!document.getElementById('boot-splash'));
  const slow = t('shell.slowLoad');

  // Layout effects run before the root's settle (a passive effect), so the
  // splash is held before anything could open it.
  useLayoutEffect(() => {
    if (!hasSplash) return undefined;
    holdBootSplash();
    return releaseBootSplash;
  }, [hasSplash]);

  useLayoutEffect(() => {
    if (hasSplash) setBootSplashWords({ slow });
  }, [hasSplash, slow]);

  if (hasSplash) return null;
  return (
    <div className="boot-splash no-intro" data-state="held" aria-busy="true">
      <i className="boot-pane boot-pane-t" /><i className="boot-pane boot-pane-b" />
      <i className="boot-pane boot-pane-l" /><i className="boot-pane boot-pane-r" />
      <div className="boot-gate" aria-hidden="true">
        <svg className="boot-frame" viewBox="16 -16 480 544" focusable="false">
          <path fillRule="evenodd" d={`M16 -16H496V528H16Z${GATE_V}`} />
        </svg>
        <svg className="boot-mark" viewBox="96 64 320 384" focusable="false">
          <path fillRule="evenodd" d={GATE_V} />
        </svg>
      </div>
      <div className="boot-name"><BrandWordmark className="boot-wordmark-fallback" /></div>
    </div>
  );
}

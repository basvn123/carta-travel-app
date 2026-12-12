import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { ExamplePill } from '../../components/ExamplePill.jsx';
import '../../styles/92-friends-r4-hub.css';

/**
 * Hun reizen with nothing shared yet (K1, Friends round 4, comp v8
 * V8Mensen; owner notes 62 a and 63 e: "Nog niets gedeeld" is not an empty
 * state). A drawn pair of suitcases on a soft ground with a sun, one line,
 * and the example pill every tab uses, which fills Friends with the example
 * (read only: every action there stays on the page). It reads right with one
 * friend or many.
 *
 *   onExample()   opens the example; absent hides the pill
 */
export function TheirTripsEmpty({ onExample = null }) {
  const { t } = useI18n();
  return (
    <div className="f4-their-none" role="status">
      <svg className="f4-their-art" viewBox="0 0 300 210" aria-hidden="true" focusable="false">
        <ellipse className="is-blob" cx="150" cy="104" rx="140" ry="100" />
        <ellipse className="is-shade" cx="150" cy="180" rx="150" ry="16" />
        <circle className="is-sun" cx="236" cy="28" r="26" />
        <path className="is-handle" d="M114 44V30a8 8 0 0 1 8-8h22a8 8 0 0 1 8 8v14" />
        <rect className="is-case" x="74" y="42" width="128" height="142" rx="22" />
        <rect className="is-band" x="98" y="42" width="12" height="142" />
        <rect className="is-band" x="166" y="42" width="12" height="142" />
        <circle className="is-disc" cx="138" cy="104" r="18" />
        <path className="is-arrow" d="M130 112l16-16M134 96h12v12" />
        <circle className="is-wheel" cx="92" cy="186" r="8" />
        <circle className="is-wheel" cx="184" cy="186" r="8" />
        <g transform="rotate(8 218 148)">
          <path className="is-bag-handle" d="M206 104V94a7 7 0 0 1 7-7h12a7 7 0 0 1 7 7v10" />
          <rect className="is-bag" x="174" y="102" width="92" height="88" rx="18" />
          <rect className="is-strap" x="174" y="122" width="92" height="12" />
          <rect className="is-label" x="190" y="150" width="32" height="18" rx="5" />
        </g>
      </svg>
      <p className="f4-their-line">{t('f4.theirNone')}</p>
      {onExample && <ExamplePill onClick={onExample} />}
    </div>
  );
}

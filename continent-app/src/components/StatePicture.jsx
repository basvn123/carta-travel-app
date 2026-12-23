/*
 * A designed state (K1, reel tabs v2, checkpoint D2+D3, owner note 2: "show
 * messages in a visually designed way, on every step"). StatePicture is the
 * picture: one big cut-paper glyph in terracotta on a soft tinted shape, a
 * dashed path behind it and a second, small glyph on a cream disc. StateScreen
 * puts the picture over one line, an optional second line and chips, with the
 * one main action and one quiet way at the foot.
 *
 * Used where a screen has nothing to show (could not load, nothing found,
 * nothing after filters). The words are the caller's, already translated; the
 * picture is decoration (aria-hidden), the line carries the meaning.
 *
 * Styling: src/styles/27-states.css (.state-pic, .state-screen).
 */
import React from 'react';
import { Button } from './ui/index.js';
import { ExamplePill } from './ExamplePill.jsx';

/**
 *   main    the big glyph (a HouseIcon component)
 *   small   the glyph on the small disc (a HouseIcon component), optional
 *   size    'lg' (a whole screen) or 'sm' (inside a list)
 */
export function StatePicture({ main: Main, small: Small = null, size = 'lg', className = '' }) {
  return (
    <span className={`state-pic is-${size}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <span className="state-pic-blob" />
      <svg className="state-pic-arc" viewBox="0 0 196 150" focusable="false">
        <path d="M18 124 C 44 62, 118 22, 182 40" />
      </svg>
      <span className="state-pic-dot" />
      <span className="state-pic-leaf" />
      <span className="state-pic-main"><Main size={size === 'sm' ? 52 : 78} /></span>
      {Small && <span className="state-pic-small"><Small size={size === 'sm' ? 18 : 24} /></span>}
    </span>
  );
}

/**
 *   picture   { main, small } for StatePicture
 *   line      the one line that says what happened
 *   sub       an optional second line
 *   children  chips or a row under the lines (the answers searched)
 *   action    { label, onClick, state, haptic } the one main button (Button go)
 *   quiet     { label, onClick, example } the quiet second way, optional;
 *             `example` draws it as the one example pill (ExamplePill)
 *   role      'alert' for a failure, 'status' for an empty result
 */
export function StateScreen({ picture, line, sub = '', children = null, action = null, quiet = null, role = 'status', className = '' }) {
  return (
    <div className={`state-screen${className ? ` ${className}` : ''}`}>
      <div className="state-screen-body" role={role}>
        <StatePicture {...picture} />
        <p className="state-screen-line">{line}</p>
        {sub && <p className="state-screen-sub">{sub}</p>}
        {children && <div className="state-screen-extra">{children}</div>}
      </div>
      {(action || quiet) && (
        <div className="state-screen-foot">
          {action && (
            <Button variant="primary" go block state={action.state || null} loading={Boolean(action.loading)}
              onClick={action.onClick} data-foot="main" haptic={action.haptic || 'confirm'}>
              {action.label}
            </Button>
          )}
          {quiet?.example && <ExamplePill onClick={quiet.onClick} label={quiet.label} />}
          {quiet && !quiet.example && (
            <Button variant="quiet" block className="state-screen-quiet" data-foot="quiet" haptic="tick" onClick={quiet.onClick}>
              {quiet.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

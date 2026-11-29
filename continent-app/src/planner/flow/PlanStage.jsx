import React, { useContext } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Blaze, IconButton } from '../../components/ui/index.js';
import { usePaintOnStep } from './paintGuard.js';
import { ArrowLeftIcon, CloseIcon } from '../../components/Icons.jsx';
import { StepNextContext } from './stepNext.js';

/**
 * PlanStage (T654, T748): the planner's one layout. The step sits on the
 * Plan place's warm paper: straight on it on a phone, on a white card
 * centred on the page from 769 px. T654 put a map of Europe behind it; it
 * showed no stops on any step, so T748 took it out (owner 2026-10-27).
 *
 *   bar       round buttons, top right (settings, share)
 *   wide      a wider card on desktop, for steps that hold a list of places
 *   rail      T893: the step list (FlowRail), left of the question from
 *             1100 px; with it the stage is three columns (the studio)
 *   side      T894: Your trip so far (FlowSide), right of the question
 */
export function PlanStage({ bar = null, wide = false, rail = null, side = null, sheetLabel, children }) {
  const studio = Boolean(rail || side);
  return (
    <div className={`pf-stage${wide ? ' is-wide' : ''}${studio ? ' is-studio' : ''}`}>
      {bar && <div className="pf-bar">{bar}</div>}
      {rail && <aside className="pf-rail">{rail}</aside>}
      <section className="pf-sheet" aria-label={sheetLabel}>
        {children}
      </section>
      {side && <aside className="pf-side" aria-label={sheetLabel}>{side}</aside>}
    </div>
  );
}

/**
 * The head of a step on the sheet: a round back control on the left, the
 * position in the middle, a close on the right (Polarsteps' question sheet).
 * Either side may be absent; the middle stays centred.
 *
 * `marks` (T858): one mark a question, [{ key, done, now }], drawn over the
 * position: a question the words or a screen already answered shows ticked,
 * so a skipped question reads as done instead of the count jumping. The
 * position text stays the spoken one.
 *
 * `end` puts another round control (the trip's settings gear) where the
 * close would stand, so it lines up with the back control (owner, plan flow
 * walk) instead of floating in a bar above the step.
 *
 * `here` and `next` (K1 step D, the approved flow comp): the step's own
 * name beside the position ("Who, 3 of 6") and the one after it ("Then:
 * When"), on a line under the waymark path. Either may be absent.
 */
export function SheetHead({ onBack, backLabel, onClose, closeLabel, position = '', marks = null, end = null, here = '', next = '' }) {
  const { t } = useI18n();
  const nowStep = marks?.find((m) => m.now)?.key ?? position;
  const paint = usePaintOnStep(nowStep);
  return (
    <div className={`pf-head${here || next ? ' has-line' : ''}`}>
      <span className="pf-head-side">
        {onBack && (
          <IconButton tone="surface" label={backLabel} onClick={onBack} className="pf-round">
            <ArrowLeftIcon size={18} />
          </IconButton>
        )}
      </span>
      <span className="pf-head-pos">
        {marks?.length > 1 && (
          <span className="pf-marks" aria-hidden="true">
            {marks.map((m, i) => (
              <React.Fragment key={m.key}>
                {/* The path between two waymarks: walked in terracotta up to the step asked now. */}
                {i > 0 && <span className={`pf-seg${marks.slice(i).some((x) => x.now) ? ' is-done' : ''}`} />}
                <span className={`pf-mark${m.now ? ' is-now' : m.done ? ' is-done' : ''}`}>
                  {m.now && <Blaze size="sm" className={paint ? 'hs-paint' : ''} />}
                  {m.done && !m.now && (
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
                      strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  )}
                </span>
              </React.Fragment>
            ))}
          </span>
        )}
        <span className="pf-pos-line">
          <span className="pf-pos-text">{here && position ? t('pf.head.at', { step: here, pos: position }) : position}</span>
          {next && <span className="pf-pos-next">{t('pf.head.then', { name: next })}</span>}
        </span>
      </span>
      <span className="pf-head-side is-end">
        {end}
        {!end && onClose && (
          <IconButton tone="surface" label={closeLabel} onClick={onClose} className="pf-round">
            <CloseIcon size={16} />
          </IconButton>
        )}
      </span>
    </div>
  );
}

/**
 * A question's title, big, with the terracotta stroke painted under its
 * last word (K1 step D, the flow comp; the same hand-made mark as Plan
 * home's question). Split on the last space, so it works in every
 * language; the title's text stays the question, the stroke is drawn.
 */
export const StepTitle = React.forwardRef(function StepTitle({ text, className = '', live = false }, ref) {
  return (
    <h2 className={`pf-title ${className}`.trim()} tabIndex={-1} ref={ref} aria-live={live ? 'polite' : undefined}>
      <StrokeText text={text} />
    </h2>
  );
});

/**
 * The words of a title with the stroke under the last one, for a heading
 * that is not a question's own (the Plan your days sheet, Your days).
 */
export function StrokeText({ text }) {
  const cut = text.lastIndexOf(' ');
  const head = cut > 0 ? text.slice(0, cut + 1) : '';
  const last = cut > 0 ? text.slice(cut + 1) : text;
  return (
    <>
      {head}
      {last && (
        <span className="pf-stroke">
          {last}
          <svg viewBox="0 0 120 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path pathLength="1" d="M3 10 C 30 4, 70 3, 117 8" />
          </svg>
        </span>
      )}
    </>
  );
}

/**
 * The words beside Continue in a question's glass bar: "Next" over the
 * name of the step after this one (StepNextContext). Nothing when the step
 * is the last, or when the question sits in a sheet.
 */
export function FootNext() {
  const { t } = useI18n();
  const next = useContext(StepNextContext);
  if (!next) return null;
  return (
    <span className="pf-foot-next">
      <small>{t('pf.foot.next')}</small>
      <b>{next}</b>
    </span>
  );
}

import React, { useContext } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import '../../styles/99-plan-r2-flow.css';
import { StepNextContext } from './stepNext.js';

/**
 * PlanStage (T654, T748): the planner's one layout. The step sits on the
 * Plan place's warm ground: straight on it on a phone, between the step list
 * and Your trip so far where there is room (the studio).
 *
 *   bar       round buttons, top right (settings, share)
 *   wide      a wider card on desktop, for steps that hold a list of places
 *   rail      T893: the step list (FlowRail), left of the question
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
 * The head of a step. On a question (K1, reel tabs v2, checkpoint D1): the
 * back disc on the left, one dash a question between (the one asked now
 * wider), the cross as the right-most control; under it a row with the
 * count ("Basics, 2 of 5") and the pill "Trip settings".
 *
 *   onBack, backLabel     one question back
 *   onClose, closeLabel   the cross: out of the questions, the answers kept
 *   dashes                { x, n }: the question asked now and how many there are
 *   count                 the count in words
 *   onSettings, settingsRef   the pill "Trip settings"
 *
 * The screens that are not questions (the trips, the flights first) still
 * pass `position` (a line of text in the middle) and `end` (their own round
 * control where the cross would stand).
 */
// K1 Plan round 2 (c01, bugs 13 and 20, comp v4): no "Basis, x van n" and no
// dashes any more; `dashes` and `count` are still accepted from older
// callers and drawn as nothing. "Reisinstellingen" is a pill with the
// sliders, in the head row between back and the cross.
export function SheetHead({
  onBack, backLabel, onClose, closeLabel, position = '', end = null,
  onSettings = null, settingsRef = null,
}) {
  const { t } = useI18n();
  return (
    <div className={`pf-head r2-head${onSettings ? ' has-settings' : ''}`}>
      <span className="pf-head-side">
        {onBack && (
          <IconButton tone="surface" label={backLabel} onClick={onBack} haptic="tick" className="pf-round pf-head-back">
            <HouseIcon.prev size={20} />
          </IconButton>
        )}
      </span>
      <span className="pf-head-pos">
        {position && <span className="pf-pos-text">{position}</span>}
      </span>
      <span className="pf-head-side is-end">
        {onSettings && (
          <Pressable ref={settingsRef} className="r2-setp" haptic="tick" aria-haspopup="dialog" onClick={onSettings}>
            <HouseIcon.filters size={18} />
            <span>{t('pf.settings')}</span>
          </Pressable>
        )}
        {end}
        {!end && onClose && (
          <IconButton tone="surface" label={closeLabel} onClick={onClose} haptic="tick" className="pf-round pf-head-close">
            <HouseIcon.close size={20} />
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
 * The foot of a question (K1, reel tabs v2, checkpoint D1): one loud pill
 * and at most one quiet line under it. What they say comes from the flow
 * (StepNextContext: "Next: When", "Show my trips" with "Fine-tune first"
 * under it on the last basic, "Show my trips" as the quiet way past a
 * fine-tune question). In a sheet the context is null and the foot is the
 * sheet's own button ("Save").
 *
 *   onGo       store the answer and move on (the body's own commit)
 *   disabled   nothing chosen yet
 *   label      the body's own word for the button (a sheet's "Save", Tell's
 *              "Skip, ask me", "Show the flights"); else the flow's
 *   loading, state   the pill's real result (Create trip: working, then
 *              'done' or 'failed'), passed to the kit Button
 */
export function StepFoot({ onGo, disabled = false, label = '', loading = false, state = null }) {
  const { t } = useI18n();
  const next = useContext(StepNextContext);
  if (!next) {
    return (
      <div className="pf-foot">
        <Button variant="primary" block disabled={disabled} onClick={onGo} data-foot="main">{label || t('pf.continue')}</Button>
      </div>
    );
  }
  const quiet = next.quiet;
  return (
    <div className="pf-foot is-step">
      {/* `block` keeps the class the older walk scripts look for (.btn-primary.btn-block). */}
      <Button variant="primary" go block disabled={disabled} loading={loading} state={state} onClick={onGo} data-foot="main" haptic={next.main === 'next' ? 'tick' : 'confirm'}>
        {label || next.label}
      </Button>
      {quiet && (
        // "Fine-tune first" stores this answer too, so it waits for one;
        // "Show my trips" goes with what is stored.
        <Button variant="quiet" className="pf-foot-quiet" data-foot="quiet" haptic="tick"
          disabled={quiet.withAnswer ? disabled : false} onClick={() => quiet.onClick(onGo)}>
          {quiet.label}
        </Button>
      )}
    </div>
  );
}

import React from 'react';
import { createPortal } from 'react-dom';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { useSettings } from '../../components/SettingsLine.jsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { useDialogExit } from '../../lib/motion.js';
import { useI18n } from '../../i18n/index.jsx';
import { useStyleFigures, styleName } from './styleBits.jsx';
import { StyleOverview } from './StyleOverview.jsx';
import { StudioTaste } from './StudioTaste.jsx';
import { StyleWizard } from './StyleWizard.jsx';
import { SCREENS, STEPS } from './studioSteps.js';
import '../../styles/79-style-studio.css';
import '../../styles/79-style-page.css';

/**
 * Reisstijlen, the travel style page (G12, owner 2026-11-18; K1 round 4,
 * decision-b.md section 1, comp v8): the one place a travel style is seen,
 * switched, made and changed. Every door (the corner disc, a price's
 * "where you sleep and eat", the planner, Explore's "Priced for") opens it
 * through `ts.setOpen`, and nothing else edits a style.
 *
 * A full page on --plan-sand from the top edge (no sheet, no scrim, no
 * dead strip), over everything the doors open it from, with two views:
 * the overview (your styles as cover cards) and the five-screen wizard.
 * It keeps the sheet's promises: a focus trap with one Escape that the
 * view in front answers first, the leave on --dur-2, focus back where the
 * traveller was, and the browser's Back closes it (App's popstate).
 *
 *   <StyleStudio onClose={() => ts.setOpen(false)} />
 *
 * It reads `useSettings().travelStyles` and opens where `ts.open` says:
 * { view: 'overview' }, { view: 'create' } or { view: 'edit', id, step }.
 * Load it lazily: it carries Motion, which stays out of the first load.
 */
export function StyleStudio({ onClose }) {
  const app = useSettings();
  const ts = app?.travelStyles;
  const { t } = useI18n();
  const [view, setView] = React.useState(() => targetOf(ts?.open, ts));
  // A door pressed while the studio is open (the planner behind it, a
  // price) moves the studio there.
  const lastOpen = React.useRef(ts?.open);
  React.useEffect(() => {
    if (ts?.open && ts.open !== lastOpen.current) setView(targetOf(ts.open, ts));
    lastOpen.current = ts?.open;
  }, [ts?.open]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new door moves the view

  const destinations = app?.data?.destinations || null;
  const figures = useStyleFigures(ts?.list || [], destinations);
  // Focus goes back where the traveller was. The trap's own return runs
  // while the page is still there, when the corner disc is hidden
  // (89-dock.css hides it under any modal), so it can fail; this one runs
  // once the page is gone: the opener if it is still there and visible,
  // else the corner disc, else the Trip dock's button.
  const [opener] = React.useState(() => (typeof document !== 'undefined' ? document.activeElement : null));
  const closeAndReturn = React.useCallback(() => {
    onClose?.();
    const back = () => {
      const seen = (el) => el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
      const now = document.activeElement;
      if (now && now !== document.body && now.isConnected) return;
      const to = [opener, document.querySelector('.dock--corner .dock-trigger')].find(seen);
      to?.focus();
    };
    requestAnimationFrame(() => requestAnimationFrame(back));
  }, [onClose, opener]);
  const exit = useDialogExit(closeAndReturn);

  // Escape is one key with several meanings: an open sheet or question
  // closes, a changed draft asks first, otherwise the page leaves. The view
  // in front registers what it does with Escape here.
  const escRef = React.useRef(null);
  const panelRef = React.useRef(null);
  useFocusTrap(panelRef, () => { if (!escRef.current?.()) exit.close(); });

  // The phone's keyboard shrinks the visual viewport, not the layout one, so
  // the page follows visualViewport and its pinned foot stays above the
  // keys (iOS ignores dvh for the keyboard).
  React.useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const el = panelRef.current;
    if (!vv || !el) return undefined;
    const fit = () => el.style.setProperty('--sst-vvh', `${Math.round(vv.height)}px`);
    fit();
    vv.addEventListener('resize', fit);
    return () => vv.removeEventListener('resize', fit);
  }, []);

  // Done or Save lands on the overview with the style risen in and a short
  // status line, which then fades (4 s) so it never piles up.
  const [after, setAfter] = React.useState({ fresh: '', status: '' });
  React.useEffect(() => {
    if (!after.status) return undefined;
    const id = setTimeout(() => setAfter((a) => ({ ...a, status: '' })), 4000);
    return () => clearTimeout(id);
  }, [after.status]);

  // A new view starts at the top of the page.
  const viewKey = view.view === 'edit' ? `e${view.id}` : view.view;
  React.useLayoutEffect(() => { panelRef.current?.scrollTo?.(0, 0); }, [viewKey]);

  if (!ts) return null;
  const editing = view.view === 'edit' ? ts.list.find((s) => s.id === view.id) : null;
  const wizard = view.view === 'create' || (view.view === 'edit' && editing);

  const done = (id, draft, how) => {
    const name = styleName(t, draft);
    const active = how === 'created' || id === ts.activeId;
    const status = !active ? t('studio.saved', { name })
      : how === 'saved' && ts.held ? t('studio.savedHeld', { name })
        : t('studio.nowPricing', { name });
    setAfter({ fresh: how === 'created' ? id : '', status });
    setView({ view: 'overview' });
  };

  return createPortal(
    <div
      ref={panelRef}
      className={`sst-page${wizard ? ' is-wizard' : ''}${exit.leaving ? ' is-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sst-title"
    >
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          {wizard ? (
            <StyleWizard
              key={viewKey}
              ts={ts}
              style={editing}
              startStep={view.step}
              destinations={destinations}
              meta={app?.data?.meta}
              escRef={escRef}
              onBack={() => setView({ view: 'overview' })}
              onClose={exit.close}
              onDone={done}
            />
          ) : (
            <StyleOverview
              ts={ts}
              figures={figures}
              taste={<StudioTaste destinations={destinations} />}
              fresh={after.fresh}
              escRef={escRef}
              onClose={exit.close}
              onCreate={() => { setAfter({ fresh: '', status: '' }); setView({ view: 'create' }); }}
              onEdit={(id) => { setAfter({ fresh: '', status: '' }); setView({ view: 'edit', id, step: 'name' }); }}
            />
          )}
        </MotionConfig>
      </LazyMotion>
      {/* One polite live region for the whole page, mounted from the
          start so the status line is announced when it arrives. */}
      <p className="sst-status" role="status">
        {after.status && !wizard ? <span className="sst-status-line">{after.status}</span> : null}
      </p>
    </div>,
    document.body,
  );
}

/** Where a `ts.open` value lands: the overview unless it names a create or
 *  an edit of a style that exists (a deleted style falls back). A door's
 *  step may be a G12 step ('spend') or a screen ('extras'). */
function targetOf(open, ts) {
  if (open && typeof open === 'object') {
    if (open.view === 'create') return { view: 'create' };
    if (open.view === 'edit' && ts?.list?.some((s) => s.id === open.id)) {
      const known = STEPS.includes(open.step) || SCREENS.includes(open.step);
      return { view: 'edit', id: open.id, step: known ? open.step : 'name' };
    }
  }
  return { view: 'overview' };
}

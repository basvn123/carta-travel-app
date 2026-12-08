import React, { useEffect, useRef } from 'react';
import { setTripStyleDoor } from './tripStyleDoor.js';
import { useI18n } from '../../i18n/index.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { Button } from '../../components/ui/index.js';
import { ArrowRightIcon, SparkIcon } from '../../components/Icons.jsx';
import { styleName } from '../../browse/styles/styleBits.jsx';
import { holdForTrip, restyleTrip, styleDraftOfTrip } from './styleSeed.js';

/**
 * The settings context with the app's choices setter beside it (G12 B3:
 * holdForTrip('sleep') writes the bed through setChoices, which lives in
 * the first-run context, not the settings context).
 */
// eslint-disable-next-line react-refresh/only-export-components -- a hook shared by the bar and the assumption chips
export function useHoldApp() {
  const app = useSettings();
  const ctx = useFirstRun();
  return app ? { ...app, setChoices: ctx?.setChoices || app.setChoices } : null;
}

/**
 * The held strip under a question's title (K1, reel tabs v2, checkpoint D1):
 * a style picked in the Studio from a question is for this trip, and this
 * strip says so with the two ways out. It shows while the hold lasts (the
 * pill's rule, unchanged), so Keep and Undo are never lost: Keep makes the
 * picked style the app's, Undo goes back to the app's own and re-seeds the
 * trip from it.
 */
export function StyleHeld({ settings, save }) {
  const { t } = useI18n();
  const app = useHoldApp();
  const ts = app?.travelStyles || null;
  if (!ts) return null;
  const held = Boolean(ts.held && settings.style && settings.style !== ts.activeId);
  if (!held) return null;
  const st = (ts.list || []).find((x) => x.id === settings.style) || null;
  const undo = () => {
    ts.revert?.();
    save(restyleTrip(settings, ts.active || null));
  };
  return (
    <div className="pf-held" role="status">
      <span className="pf-held-name">{t('pf.style.heldFor', { name: st ? styleName(t, st) : t('pf.style.none') })}</span>
      <span className="pf-held-acts">
        <Button variant="quiet" size="sm" haptic="confirm" onClick={() => ts.keep?.()}>{t('pf.style.keepAll')}</Button>
        <Button variant="quiet" size="sm" haptic="tick" onClick={undo}>{t('studio.heldUndo')}</Button>
      </span>
    </div>
  );
}

/**
 * While a question shows, a pick in the Style Studio is for this trip
 * (tripStyleDoor): held through holdForTrip, exactly as the pill's sheet
 * did. Cleared when the question leaves, so a later Studio visit from
 * Explore switches the app's style again. Not for a trip under way.
 */
// eslint-disable-next-line react-refresh/only-export-components -- a hook beside the strip it feeds
export function useTripStyleDoor(on, settings, save) {
  const app = useHoldApp();
  const live = useRef(null);
  live.current = { settings, save, app };
  const styleId = settings.style || '';
  useEffect(() => {
    if (!on) return undefined;
    setTripStyleDoor({
      styleId,
      pick: (id) => {
        const cur = live.current;
        const next = holdForTrip(cur.settings, 'style', id, cur.app);
        if (next !== cur.settings) cur.save(next);
      },
    });
    return () => setTripStyleDoor(null);
  }, [on, styleId]);
}

/**
 * "Save as travel style" after the first result (G12 §12): a traveller with
 * no style answered the style questions once; saving them makes a style
 * (createFrom, then the studio on its name), so the next trip skips them.
 * Shown only while the traveller has no style at all.
 */
export function SaveStyleOffer({ settings, line = false }) {
  const { t } = useI18n();
  const app = useSettings();
  const ctx = useFirstRun();
  const ts = app?.travelStyles;
  if (!ts?.createFrom || ts.list?.length) return null;
  const go = () => {
    const id = ts.createFrom(styleDraftOfTrip(settings, ctx?.choices || {}));
    ts.setOpen(id ? { view: 'edit', id, step: 'name' } : { view: 'create' });
  };
  // K1 step D, stage 3: inside the refine card it is one follow-up line,
  // so two lookalike cards no longer stack (the flow comp, simpler 3).
  if (line) {
    return (
      <div className="pf-savestyle pf-refine-follow">
        <p className="pf-refine-follow-t"><b id="pf-savestyle-title">{t('pf.saveStyle.title')}</b> {t('pf.saveStyle.sub')}</p>
        <Button variant="quiet" size="sm" iconEnd={<ArrowRightIcon size={16} />} onClick={go} aria-describedby="pf-savestyle-title">{t('pf.saveStyle.go')}</Button>
      </div>
    );
  }
  return (
    <section className="pf-refine pf-savestyle" aria-labelledby="pf-savestyle-title">
      <span className="pf-refine-icon" aria-hidden="true"><SparkIcon size={20} /></span>
      <div className="pf-refine-text">
        <h3 className="pf-refine-title" id="pf-savestyle-title">{t('pf.saveStyle.title')}</h3>
        <p className="pf-refine-sub">{t('pf.saveStyle.sub')}</p>
      </div>
      <div className="pf-refine-acts">
        <Button variant="secondary" size="sm" iconEnd={<ArrowRightIcon size={16} />} onClick={go}>{t('pf.saveStyle.go')}</Button>
      </div>
    </section>
  );
}

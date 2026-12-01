import React, { useId, useMemo, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { ChevronDownIcon, ChevronRightIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { personaFit, personaMatches, picksOf } from '../../lib/recommend/persona.js';

/**
 * Your trip so far (T894, the owner's plan flow studio board 2026-10-30):
 * once travellers are picked, how many places fit them and the three that
 * fit best on top, then every answer of the trip, each a way back to its
 * step, in one column beside the question from 1100 px. The places move
 * as travellers are ticked (Kayak's live map, Zillow's count on the button). Below 1100 px the same
 * column folds behind one button over the question (SideFold).
 */

/** The places that fit the persona answer, the best three with the pick each fits most. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function usePersonaFit(spec) {
  const ctx = useFirstRun();
  const destinations = ctx?.data?.destinations;
  const key = JSON.stringify(spec);
  return useMemo(() => {
    const m = destinations ? personaMatches(spec, destinations, { n: 3 }) : null;
    if (!m) return null;
    const picks = picksOf(spec);
    const top = m.top.map((x) => {
      const by = picks
        .map((p) => ({ id: p.id, v: personaFit(p.id, x.id, destinations) ?? 0 }))
        .sort((a, b) => b.v - a.v)[0]?.id || null;
      return { ...x, d: destinations[x.id], by: picks.length > 1 ? by : null };
    }).filter((x) => x.d);
    return { count: m.count, top };
  }, [key, destinations]); // eslint-disable-line react-hooks/exhaustive-deps -- the spec is read through its key
}

/**
 *   rows   [{ id, label, answer, now, onClick }]
 *   fit    usePersonaFit() or null
 *   onSettings, settingsSub   K1 (checkpoint D1): the last row opens Trip
 *                             settings; the line under it says what waits
 *                             there once the trip exists
 */
export function FlowSide({ rows, fit = null, heading = true, onSettings = null, settingsSub = '' }) {
  const { t, lang } = useI18n();
  const nf = useMemo(() => new Intl.NumberFormat(lang), [lang]);
  // K1 step D review: only what was answered; the trail already shows the
  // steps to come, and "Not yet" is the word for a missing figure.
  const shown = rows.filter((r) => r.answer);
  if (!shown.length && !fit && !onSettings) return null;
  return (
    <div className="pf-side-in">
      {heading && <h2 className="pf-side-h">{t('pf.side.title')}</h2>}
      {fit && (
        <div className="pf-fit" aria-live="polite">
          <p className="pf-fit-n"><b>{nf.format(fit.count)}</b> <span>{t('pf.side.fitUnit')}</span></p>
          {fit.top.length > 0 && (
            <>
              <p className="pf-fit-h">{t('pf.side.lead')}</p>
              <ul className="pf-fit-top">
                {fit.top.map((x) => (
                  <li key={x.id} className="pf-fit-place">
                    <HeroImage url={x.d.image?.url} city={x.d.city} iso2={x.d.iso2} className="pf-fit-img" ratio={[1, 1]} maxWidth={120} />
                    <span className="pf-fit-txt">
                      <b>{x.d.city}</b>
                      {x.by && <small>{t('pf.side.fits', { name: t(`pf.persona.${x.by}`) })}</small>}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {shown.length > 0 && (
      <dl className="pf-side-rows">
        {shown.map((r) => (
          <div key={r.id} className={`pf-side-row${r.now ? ' is-now' : ''}`}>
            <dt>{r.label}</dt>
            <dd>
              {r.onClick ? (
                <Button variant="quiet" size="sm" className="pf-side-val" onClick={r.onClick}>
                  {r.answer}
                </Button>
              ) : (
                <span className="pf-side-val">{r.answer}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      )}
      {onSettings && (
        <Button variant="quiet" className="pf-side-settings" aria-haspopup="dialog" haptic="tick"
          iconEnd={<ChevronRightIcon size={16} />} onClick={onSettings}>
          <span className="pf-side-set">
            <span className="pf-side-set-t">{t('pf.settings')}</span>
            {settingsSub && <span className="pf-side-set-s">{settingsSub}</span>}
          </span>
        </Button>
      )}
    </div>
  );
}

/** Your trip so far below 1100 px: one button over the question, the column under it when open. */
export function SideFold({ summary, children }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="pf-fold">
      <Button variant="secondary" className="pf-fold-btn" aria-expanded={open} aria-controls={id}
        iconEnd={<ChevronDownIcon size={16} />} onClick={() => setOpen((v) => !v)}>
        <span className="pf-fold-t">{t('pf.side.title')}</span>
        {summary && <span className="pf-fold-s">{summary}</span>}
      </Button>
      {open && <div className="pf-fold-body" id={id}>{children}</div>}
    </div>
  );
}

import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';

/**
 * The step list beside a question from 1024 px (T893, the owner's plan
 * flow studio board 2026-10-30; K1, reel tabs v2, checkpoint D1): the steps
 * in two groups, Basics and Fine-tune. A step done carries a tick and its
 * answer and is a way back; the one in hand carries a ring; the steps still
 * to come fold into one line ("4 more"), so the list reads as where you
 * are, not as a wall. Named steps rather than a bar: a steady progress bar
 * does not keep people in a questionnaire (Villar, Callegaro and Yang
 * 2013), knowing what is next does.
 *
 *   groups   [{ key, label, items: [{ id, n, label, answer, done, now, onClick }] }]
 */
export function FlowRail({ groups, label }) {
  const { t } = useI18n();
  return (
    <nav className="pf-rail-in" aria-label={label}>
      {groups.map((g) => {
        // A step done, in hand or open to a tap stays; the later ones fold.
        const shown = g.items.filter((it) => it.now || it.done || it.onClick);
        const more = g.items.length - shown.length;
        return (
          <div className="pf-rail-g" key={g.key}>
            {g.label && <p className="pf-rail-h">{g.label}</p>}
            <ol className="pf-rail-list">
              {shown.map((it) => (
                <li key={it.id}>
                  <Button
                    variant="quiet"
                    className={`pf-rail-step${it.now ? ' is-now' : it.done ? ' is-done' : ''}`}
                    aria-current={it.now ? 'step' : undefined}
                    disabled={!it.onClick && !it.now}
                    onClick={it.onClick || undefined}
                  >
                    <span className="pf-rail-dot" aria-hidden="true">{it.now ? null : it.done ? <HouseIcon.check size={12} /> : it.n}</span>
                    <span className="pf-rail-txt">
                      <span className="pf-rail-name">{it.label}</span>
                      {it.answer && <span className="pf-rail-ans">{it.answer}</span>}
                    </span>
                  </Button>
                </li>
              ))}
              {more > 0 && <li className="pf-rail-more">{t('pf.rail.more', { n: more })}</li>}
            </ol>
          </div>
        );
      })}
    </nav>
  );
}

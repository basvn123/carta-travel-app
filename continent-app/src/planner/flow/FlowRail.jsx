import React from 'react';
import { Button } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';

/**
 * The step list beside a question from 1024 px (T893, the owner's plan
 * flow studio board 2026-10-30; K1, reel tabs v2, checkpoint D1): the steps
 * in two groups, Basics and Fine-tune. A step done carries a tick and its
 * answer and is a way back; the one in hand carries a ring; the steps still
 * to come show by name, the next three only, with no count, so the list reads as where you
 * are, not as a wall. Named steps rather than a bar: a steady progress bar
 * does not keep people in a questionnaire (Villar, Callegaro and Yang
 * 2013), knowing what is next does.
 *
 *   groups   [{ key, label, items: [{ id, n, label, answer, done, now, onClick }] }]
 */
/** How many steps to come are named ahead of the one in hand. */
const AHEAD = 3;

export function FlowRail({ groups, label }) {
  return (
    <nav className="pf-rail-in" aria-label={label}>
      {groups.map((g) => {
        // A step done, in hand or open to a tap stays; then the next few by
        // name, quiet. K1 Plan round 2 (owner: no counts): the rest is not
        // folded into "n more", it simply is not listed yet.
        const reach = g.items.filter((it) => it.now || it.done || it.onClick);
        const ahead = g.items.filter((it) => !reach.includes(it)).slice(0, AHEAD);
        const shown = g.items.filter((it) => reach.includes(it) || ahead.includes(it));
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
                    <span className="pf-rail-dot" aria-hidden="true">{it.done && !it.now ? <HouseIcon.check size={12} /> : null}</span>
                    <span className="pf-rail-txt">
                      <span className="pf-rail-name">{it.label}</span>
                      {it.answer && <span className="pf-rail-ans">{it.answer}</span>}
                    </span>
                  </Button>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </nav>
  );
}

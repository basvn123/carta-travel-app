import React from 'react';
import { Face } from './Face.jsx';

/**
 * Faces round a ring (K1, checkpoint E: a group card on the home,
 * `friends-home-end.png`, and later step 1 of a circle): the people sit on
 * the circle from the top, clockwise, evenly; the centre holds what the
 * caller passes (a count, a photo). A joined face is solid; `open` people
 * (invited, no answer yet) wear the dashed ring.
 *
 *   people   [{ id, name, emoji, open }]
 *   size     the ring's width as a CSS length (a token)
 */
export function FaceRing({ people = [], me, size = 'var(--fr-group-ring)', face = 's', children = null, className = '' }) {
  const n = Math.max(people.length, 1);
  return (
    <span className={`fr-ring ${className}`.trim()} style={{ '--ring': size }} aria-hidden="true">
      <span className="fr-ring-line" />
      {people.map((p, i) => {
        const a = (i / n) * 2 * Math.PI - Math.PI / 2;
        return (
          <Face key={p.id || i} id={p.id} me={me} name={p.name} emoji={p.emoji} size={face} state={p.open ? 'open' : ''}
            className="fr-ring-f" style={{ left: `${50 + 50 * Math.cos(a)}%`, top: `${50 + 50 * Math.sin(a)}%` }} />
        );
      })}
      {children && <span className="fr-ring-c">{children}</span>}
    </span>
  );
}

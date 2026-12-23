import React from 'react';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Face } from './Face.jsx';

/**
 * Faces round a ring (K1, checkpoint E: a group card on the home,
 * `friends-home-end.png`, and later step 1 of a circle): the people sit on
 * the dashed circle from the top, clockwise, evenly; the centre holds what
 * the caller passes (a photo, a count). A person who is in wears the
 * terracotta tick; `open` people (invited, no answer yet) are dashed and empty.
 *
 *   people   [{ id, name, emoji, open, in }]
 *   size     the ring's width as a CSS length (a token)
 *   face     the faces' size (Face's sizes)
 */
export function FaceRing({ people = [], me, size = 'var(--fr-group-ring)', face = 'tally', children = null, className = '' }) {
  const n = Math.max(people.length, 1);
  return (
    <span className={`fr-ring ${className}`.trim()} style={{ '--ring': size, '--ring-f': `var(--fr-face-${face})` }} aria-hidden="true">
      <span className="fr-ring-line" />
      {children && <span className="fr-ring-c">{children}</span>}
      {people.map((p, i) => {
        const a = (i / n) * 2 * Math.PI - Math.PI / 2;
        // On the dashed line (inset 12%: a radius of 38% of the ring).
        const at = { left: `${50 + 38 * Math.cos(a)}%`, top: `${50 + 38 * Math.sin(a)}%` };
        return (
          <React.Fragment key={p.id || i}>
            <Face id={p.id} me={me} name={p.name} emoji={p.emoji} size={face} state={p.open ? 'open' : ''} className="fr-ring-f" style={at} />
            {p.in && !p.open && <span className="fr-ring-tick" style={at}><HouseIcon.check size={12} /></span>}
          </React.Fragment>
        );
      })}
    </span>
  );
}

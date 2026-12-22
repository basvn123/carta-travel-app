import React from 'react';
import { toneOf } from '../parts.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';

/**
 * One face on Friends (K1, reel tabs v2, checkpoint E, `friends-home.png`):
 * a disc in the person's tone with one initial (or their emoji). The tone
 * follows `toneOf`, so a friend wears the same one on every screen; you are
 * the brown. Decorative: the name beside it is what a screen reader reads.
 *
 *   size    xs 28, s 34, tally 44, m 58, l 62, xl 124 (tokens --fr-face-*)
 *   wait    something waits on you from this person: the terracotta ring
 *   count   the number on the face (what waits, per person); 0 shows none
 *   state   'open' (asked, not yet a friend: dashed and empty), 'asked' (asked
 *           into a group, not in yet: a filled face with a plus, note 86 (14))
 */
const SIZES = ['xs', 's', 'tally', 'm', 'l', 'xl'];

// eslint-disable-next-line react-refresh/only-export-components -- one helper beside its part
export function initialOf(name) {
  const n = String(name || '').replace(/^@/, '').trim();
  return n ? n[0].toUpperCase() : '?';
}

export function Face({ id, me, name, emoji = '', size = 'm', wait = false, count = 0, state = '', className = '', style }) {
  const sz = SIZES.includes(size) ? size : 'm';
  const tone = toneOf(id, me).replace('tg-tone-', 'fr-tone-');
  const cls = ['fr-face', `fr-face-${sz}`, state === 'open' ? 'is-open' : state === 'asked' ? 'is-asked' : tone, wait && 'is-wait', className].filter(Boolean).join(' ');
  return (
    <span className={cls} aria-hidden="true" style={style}>
      {state === 'asked' ? <HouseIcon.plus size={16} /> : <span className="fr-face-i">{emoji || initialOf(name)}</span>}
      {count > 0 && <span className="fr-face-n num">{count}</span>}
    </span>
  );
}

/**
 * A circle's face in the strip: up to four of its members, small, in one
 * sand disc ("Unif" in the picture). `wait` rings it like a person's face.
 */
export function FaceCluster({ people = [], me, wait = false }) {
  return (
    <span className={`fr-cluster${wait ? ' is-wait' : ''}`} aria-hidden="true">
      {people.slice(0, 4).map((p, i) => (
        <Face key={p.id || i} id={p.id} me={me} name={p.name} emoji={p.emoji} size="xs" className={`fr-cl-${i}`} />
      ))}
    </span>
  );
}

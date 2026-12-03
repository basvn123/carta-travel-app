import React, { useContext } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { placeOf } from '../vrienden.js';
import { FaceRing } from '../ui/FaceRing.jsx';
import { ExCtx, domId } from './homeCtx.js';
import { useMomentWords } from './Moments.jsx';

/**
 * Groups on the home (K1, checkpoint E, `friends-home-end.png`): each circle
 * and group trip as its ring of faces round the leading place's photo, its
 * name, and the line the app has for it today (who leads, the dates or the
 * members). A tick is someone who is in; a friend still invited is dashed.
 * The card opens the circle or the group, as its title did.
 */
export function GroupCards({ items, me, meName, friendIds, destinations, onOpen }) {
  const { t } = useI18n();
  const ex = useContext(ExCtx);
  const words = useMomentWords();
  return (
    <ul className="fr-groups">
      {items.map((m) => {
        const w = words(m);
        const members = m.src.members || [];
        // You first, then the friends on it (people who are not your friends
        // stay out, judge v3-1 fix 1); a friend still invited is dashed.
        const people = [{ id: me, name: meName, in: true }];
        for (const x of members) {
          if (x.userId === me || !friendIds.has(x.userId)) continue;
          people.push({ id: x.userId, name: x.name || '', emoji: x.emoji || '', in: x.status !== 'invited', open: x.status === 'invited' });
        }
        const { photo } = placeOf(destinations, m.placeIds);
        const body = (
          <>
            <FaceRing people={people.slice(0, 8)} me={me} size="var(--fr-ring-size)">
              {photo?.image?.url
                ? <HeroImage url={photo.image.url} image={photo.image} className="fr-ring-img" maxWidth={640} ratio={[1, 1]} sizes="96px" />
                : <span className="fr-ring-none" />}
            </FaceRing>
            <span className="fr-gc-n">{ex && <span className="sr-only">{t('mt.example')}: </span>}{w.title}</span>
            {w.fact && <span className="fr-gc-s">{w.fact}</span>}
          </>
        );
        return (
          <li key={m.id} id={domId(m.id)}>
            {ex ? <span className="fr-gc">{body}</span> : <Pressable className="fr-gc" haptic="tick" onClick={() => onOpen(m)}>{body}</Pressable>}
          </li>
        );
      })}
    </ul>
  );
}

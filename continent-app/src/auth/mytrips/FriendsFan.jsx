import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { activeLocale } from '../../lib/localeState.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { FaceStack } from '../FriendFaces.jsx';

/** "Sam and Jo", "Sam, Jo and Lien" in the reader's language; first names only. */
function namesLine(people) {
  const names = people.map((p) => String(p.name || '').replace(/^@/, '').split(' ')[0]).filter(Boolean).slice(0, 3);
  try { return new Intl.ListFormat(activeLocale(), { style: 'long', type: 'conjunction' }).format(names); } catch { return names.join(', '); }
}

/**
 * What friends showed you, as their photos (K1, reel tabs v2, checkpoint E
 * round 4): up to three of their trips' photos fanned, the count, who they
 * are from and one arrow. The whole row opens Friends, as the line did.
 * Without a photo it shows their faces, as before.
 */
export function FriendsFan({ count, people = [], photos = [], onOpen }) {
  const { t } = useI18n();
  if (!(count > 0) || !onOpen) return null;
  const from = namesLine(people);
  return (
    <Pressable className="mte-fan-row mt-friends-line" haptic="tick" onClick={onOpen} data-mte="fan">
      {photos.length > 0 ? (
        <span className={`mte-fan is-${Math.min(3, photos.length)}`} aria-hidden="true">
          {photos.slice(0, 3).map((src) => <img key={src} src={src} alt="" loading="lazy" />)}
        </span>
      ) : <FaceStack people={people} />}
      <span className="mte-fan-text">
        <b>{t(count === 1 ? 'mte.friendTrips1' : 'mte.friendTripsN', { n: count })}</b>
        {from && <span>{t('mte.fromNames', { names: from })}</span>}
      </span>
      <span className="mte-go2 is-quiet" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
    </Pressable>
  );
}

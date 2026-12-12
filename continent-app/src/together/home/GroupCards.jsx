import React, { useContext } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { placeOf } from '../vrienden.js';
import { dateLocale } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { PaperHorizon, horizonOf } from '../ui/PaperHorizon.jsx';
import { ExCtx, domId, useName } from './homeCtx.js';
import '../../styles/92-friends-r4-hub.css';
import { useMomentWords } from './Moments.jsx';

/**
 * Groups on Friends (K1, Friends round 3, comp v6 board C3; owner notes 57
 * and 58): a grid of tiles, two across on a phone. The first tile is the one
 * way to a new group (the dashed tile with the terracotta plus). Each group
 * is its leading place's photo, its faces, its name and one plain line; no
 * state chips. A group with a date wears a calendar leaf (month over day) in
 * its corner. A tile opens the group, as the card did.
 */
function Leaf({ iso, lang }) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  const loc = dateLocale(lang);
  const mon = new Intl.DateTimeFormat(loc, { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
  const day = new Intl.DateTimeFormat(loc, { day: 'numeric', timeZone: 'UTC' }).format(d);
  return (
    <span className="f3-leaf" aria-hidden="true">
      <span className="f3-leaf-m">{mon}</span><b className="f3-leaf-d num">{day}</b>
    </span>
  );
}

export function GroupCards({ items, me, meName, friendIds, destinations, onOpen, onNew, newRef, newOpen }) {
  const { t, lang } = useI18n();
  const ex = useContext(ExCtx);
  const words = useMomentWords();
  const name = useName();
  return (
    <ul className="f3-tiles">
      {onNew && (
        <li>
          <Pressable ref={newRef} className="f3-tile f3-tile-new" haptic="tick" aria-haspopup="menu" aria-expanded={newOpen} onClick={onNew}>
            <span className="f3-tile-plus" aria-hidden="true"><HouseIcon.plus size={26} /></span>
            <span className="f3-tile-new-t">{t('vr.newCircle')}</span>
          </Pressable>
        </li>
      )}
      {items.map((m) => {
        const w = words(m);
        const members = m.src.members || [];
        // You first, then the friends in it (people who are not your friends
        // stay out, judge v3-1 fix 1); a friend still invited shows dashed.
        const people = [{ id: me, name: meName }];
        for (const x of members) {
          if (x.userId === me || !friendIds.has(x.userId)) continue;
          people.push({ id: x.userId, name: x.name || '', emoji: x.emoji || '', open: x.status === 'invited' });
        }
        const { photo } = placeOf(destinations, m.placeIds);
        const line = m.kind === 'circle'
          ? (m.lead ? t('f3.leads', { place: name(m.lead.destId) }) : t('vr.noLead'))
          : w.fact;
        const body = (
          <>
            {photo?.image?.url
              ? <HeroImage url={photo.image.url} image={photo.image} className="f3-tile-img" maxWidth={640} ratio={[4, 5]} sizes="(min-width: 1024px) 260px, 45vw" />
              : <PaperHorizon variant={horizonOf(m.src?.id || m.id)} />}
            {m.start && <Leaf iso={m.start} lang={lang} />}
            <span className="f3-tile-foot">
              <span className="f3-tile-faces" aria-hidden="true">
                {people.slice(0, 4).map((p) => (
                  <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="xs" state={p.open ? 'open' : ''} className="f3-tile-face" />
                ))}
              </span>
              <span className="f3-tile-n">{ex && <span className="sr-only">{t('mt.example')}: </span>}{w.title}</span>
              {line && <span className="f3-tile-s">{line}</span>}
            </span>
          </>
        );
        return (
          <li key={m.id} id={domId(m.id)}>
            {/* Round 4 (owner note 62 b, V7Groepen): a group without a photo wears the paper horizon. */}
            {ex ? <span className={`f3-tile${photo ? ' has-photo' : ' has-paper'}`}>{body}</span>
              : <Pressable className={`f3-tile fr-gc${photo ? ' has-photo' : ' has-paper'}`} haptic="tick" onClick={() => onOpen(m)}>{body}</Pressable>}
          </li>
        );
      })}
    </ul>
  );
}

import React, { useContext } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { placeOf } from '../vrienden.js';
import { dateLocale } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { ClayCover, clayOf, clayClass } from '../ui/ClayCover.jsx';
import { useCircleCovers } from '../circle/hubData.js';
import { ExCtx, domId, useName } from './homeCtx.js';
import table from '../../assets/clay/table.webp';
import { useMomentWords } from './Moments.jsx';

/**
 * Groups on Friends (K1, Friends round 3, comp v6 board C3; owner notes 57
 * and 58; the look of comp 09, notes 86 (14) and 87): a grid of tiles, two
 * across on a phone. Over it the one way to a new group: a wide clay card, a
 * table with empty stools. Each group is its own photo (085), else its
 * leading place's, else one of four clay covers (ui/ClayCover.jsx), with its
 * faces, its name and one plain line; no state chips. A group with a date wears a calendar leaf (month over day) in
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
  // An example writes and asks nothing (VriendenHome): it has no covers to read.
  const covers = useCircleCovers(ex ? [] : items.filter((m) => m.kind === 'circle' && m.src?.id).map((m) => m.src.id));
  return (
    <ul className="f3-tiles">
      {onNew && (
        <li className="fv-new-li">
          <Pressable ref={newRef} className="fv-new" haptic="tick" aria-haspopup="menu" aria-expanded={newOpen} onClick={onNew}>
            <img src={table} alt="" width="640" height="640" />
            <b>{t('vr.newCircle')}</b>
            <span className="fv-new-plus" aria-hidden="true"><HouseIcon.plus size={22} /></span>
          </Pressable>
        </li>
      )}
      {items.map((m) => {
        const w = words(m);
        const members = m.src.members || [];
        // You first, then the friends in it (people who are not your friends
        // stay out, judge v3-1 fix 1); a friend still invited shows as a plus.
        const people = [{ id: me, name: meName }];
        for (const x of members) {
          if (x.userId === me || !friendIds.has(x.userId)) continue;
          people.push({ id: x.userId, name: x.name || '', emoji: x.emoji || '', open: x.status === 'invited' });
        }
        const own = covers.of(m.src?.id);
        const { photo } = placeOf(destinations, own?.place ? [own.place] : m.placeIds);
        const placePhoto = own?.photo ? null : photo?.image?.url ? photo.image : null;
        const hasPhoto = Boolean(own?.photo || placePhoto);
        const clay = clayOf(m.src?.id || m.id);
        const line = m.kind === 'circle'
          ? (m.lead ? t('f3.leads', { place: name(m.lead.destId) }) : t('vr.noLead'))
          : w.fact;
        const body = (
          <>
            {own?.photo && <img className="f3-tile-img" src={own.photo} alt="" />}
            {placePhoto && <HeroImage url={placePhoto.url} image={placePhoto} className="f3-tile-img" maxWidth={640} ratio={[4, 5]} sizes="(min-width: 1024px) 260px, 45vw" />}
            {!hasPhoto && covers.ready && <ClayCover variant={clay} />}
            <span className={`f3-tile-faces${m.start && people.length > 3 ? ' is-tight' : ''}`} aria-hidden="true">
              {people.slice(0, 4).map((p) => (
                <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="s" state={p.open ? 'asked' : ''} className="f3-tile-face" />
              ))}
            </span>
            {m.start && <Leaf iso={m.start} lang={lang} />}
            <span className="f3-tile-foot">
              <span className="f3-tile-n">{ex && <span className="sr-only">{t('mt.example')}: </span>}{w.title}</span>
              {line && <span className="f3-tile-s">{line}</span>}
            </span>
          </>
        );
        const look = hasPhoto ? 'has-photo' : `has-clay ${clayClass(clay)}`;
        return (
          <li key={m.id} id={domId(m.id)}>
            {ex ? <span className={`f3-tile ${look}`}>{body}</span>
              : <Pressable className={`f3-tile fr-gc ${look}`} haptic="tick" onClick={() => onOpen(m)}>{body}</Pressable>}
          </li>
        );
      })}
    </ul>
  );
}

import React, { useContext, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { Button } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { fmtWhere } from '../../auth/friendFacts.js';
import { laneGeometry } from '../overlaps.js';
import { fmtShort, firstName, toneOf } from '../parts.jsx';
import { placeOf } from '../vrienden.js';
import { joinNames } from '../PlaceName.jsx';
import { Face } from '../ui/Face.jsx';
import { MiniButton } from '../ui/MiniButton.jsx';
import { ExCtx, MeetCtx, useName, daysIn, reduced } from './homeCtx.js';

/**
 * The home's moments (K1, reel tabs v2, checkpoint E, `friends-home.png`
 * lower half, `friends-home-end.png`): the days together as one photo edge
 * to edge with both faces over its foot, the ribbons under it with one
 * terracotta column through both where you overlap, and "Plan a day
 * together"; every later moment as a photo card with its dates and title on
 * the photo and one face on its corner.
 */

// eslint-disable-next-line react-refresh/only-export-components -- the names a card reads, beside the cards
export function useWho() {
  const { t, lang } = useI18n();
  return (people) => {
    const names = people.map((p) => firstName(p.name)).filter(Boolean);
    if (names.length <= 2) return joinNames(names, lang);
    return joinNames([names[0], names[1], t('vr.othersN', { n: names.length - 2 })], lang);
  };
}

/** A moment's words: { title, dates, fact } (fact is what a card without dates says). */
// eslint-disable-next-line react-refresh/only-export-components -- one helper beside its cards
export function useMomentWords() {
  const { t, lang } = useI18n();
  const name = useName();
  const who = useWho();
  return (m) => {
    const places = joinNames(m.placeIds.slice(0, 2).map((id) => name(id)), lang) || m.city || fmtWhere(m.src?.cities || []);
    const place = m.placeIds[0] ? name(m.placeIds[0], m.city) : m.city;
    const dates = m.start ? fmtShort(m.start, m.end, lang, t('friends.dateJoin')) : '';
    let title = '';
    let fact = dates;
    if (m.kind === 'overlap') title = t('vr.youAndIn', { who: who(m.people), city: place });
    else if (m.kind === 'coplan' || m.kind === 'myTrip') {
      title = m.people.length ? t('vr.youAndIn', { who: who(m.people), city: places }) : t('vr.youIn', { place: places });
    } else if (m.kind === 'friendTrip') title = t('vr.inPlace', { who: who(m.people), place });
    else if (m.kind === 'circle') {
      title = m.src.name;
      fact = [m.lead ? t('vr.placeLeads', { place: name(m.lead.destId), n: m.lead.score }) : t('vr.noLead'), dates].filter(Boolean).join(', ');
    } else if (m.kind === 'group') {
      title = m.src.title;
      const n = m.src.members.length;
      fact = dates || t(n === 1 ? 'vr.member1' : 'vr.members', { n });
    } else if (m.kind === 'list') {
      title = m.src.name;
      const n = (m.src.items || []).length;
      fact = t(n === 1 ? 'vr.place1' : 'vr.placesN', { n });
    }
    return { title, dates, fact };
  };
}

// Past this many days a column would drop under 24 px on a phone: only the
// shared days and the two ends carry their weekday and date (K1 round 2).
const LANE_LABELS_ALL = 11;

/**
 * The ribbons: the days across, a row per person with their face and a bar
 * in their tone, and one terracotta column through both where the days are
 * shared. `draw` replays the column's drop (a tap on the photo).
 */
function Ribbons({ o, me, meName, draw }) {
  const { t, lang } = useI18n();
  const g = laneGeometry(o);
  const days = g.days;
  const n = days.length;
  const at = (d) => Math.max(0, Math.min(n - 1, days.indexOf(d) < 0 ? (d < days[0] ? 0 : n - 1) : days.indexOf(d)));
  const span = (a, b) => `${at(a) + 2} / ${at(b) + 3}`;
  const inOver = (d) => d >= o.start && d <= o.end;
  const labelled = (d, i) => n <= LANE_LABELS_ALL || inOver(d) || i === 0 || i === n - 1;
  const wd = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' });
  const j = t('friends.dateJoin');
  const tone = (id) => toneOf(id, me).replace('tg-tone-', 'fr-tone-');
  return (
    <div className={`fr-rib${draw ? ' is-draw' : ''}`} key={draw} style={{ '--n': n }} role="img" aria-label={t('vr.lanesLabel', {
      a: fmtShort(o.mine.start, o.mine.end, lang, j), who: firstName(o.friendName),
      b: fmtShort(o.theirs.start, o.theirs.end, lang, j), c: fmtShort(o.start, o.end, lang, j),
    })}>
      <span className="fr-rib-col" aria-hidden="true" style={{ gridColumn: span(o.start, o.end) }} />
      {days.map((d, i) => (
        <span key={d} className={`fr-rib-d${inOver(d) ? ' is-on' : ''}`} aria-hidden="true" style={{ gridColumn: i + 2 }}>
          {labelled(d, i) && <>{wd.format(new Date(`${d}T12:00:00Z`)).replace('.', '').slice(0, 2)}<b className="num">{Number(d.slice(8))}</b></>}
        </span>
      ))}
      <Face id={me} me={me} name={meName || t('tg.you')} size="xs" className="fr-rib-f is-you" />
      <i className={`fr-rib-bar is-you ${tone(me)}`} aria-hidden="true" style={{ gridColumn: span(o.mine.start, o.mine.end) }} />
      <Face id={o.friendId} me={me} name={o.friendName} emoji={o.emoji} size="xs" className="fr-rib-f is-them" />
      <i className={`fr-rib-bar is-them ${tone(o.friendId)}`} aria-hidden="true" style={{ gridColumn: span(o.theirs.start, o.theirs.end) }} />
    </div>
  );
}

/** The photo of a moment, or a sand slab with its face when the place has none. */
function Photo({ m, destinations, sizes, me, face }) {
  const { photo } = placeOf(destinations, m.placeIds);
  if (photo?.image?.url) {
    return <HeroImage url={photo.image.url} image={photo.image} className="fr-m-img" maxWidth={1280} ratio={[3, 2]} sizes={sizes} />;
  }
  return <span className="fr-m-none" aria-hidden="true">{face && <Face id={face.id} me={me} name={face.name} emoji={face.emoji} size="l" />}</span>;
}

/** The days together: the soonest overlap (friends-home.png, "May"). */
export function MeetHero({ m, me, meName, destinations, open, onOpen, onPlanDay, onMore }) {
  const { t } = useI18n();
  const ex = useContext(ExCtx);
  const words = useMomentWords()(m);
  const [draw, setDraw] = useState(0);
  const moreRef = useRef(null);
  const together = m.src?.start ? daysIn(m.src.start, m.src.end || m.src.start) : 0;
  // The lanes stand at rest; a tap on the photo plays the column's drop again.
  const tap = () => {
    if (!reduced()) setDraw((d) => d + 1);
    // The example has no trip to open: a tap only draws the column.
    if (!ex) onOpen(m);
  };
  const duo = [{ id: me, name: meName }, ...m.people].slice(0, 2);
  return (
    <article className="fr-meet" data-fr="meet">
      <div className="fr-meet-ph fr-m-ph">
        <Photo m={m} destinations={destinations} me={me} face={m.people[0]}
          sizes="(min-width: 1024px) 40vw, (min-width: 768px) 90vw, 100vw" />
        <div className="fr-meet-top">
          {together > 0 && (
            <span className="fr-pill">{together === 1 ? t('vr.dayTogether') : t('vr.daysTogether', { n: together })}</span>
          )}
          <Pressable ref={moreRef} className="fr-disc fr-meet-more" haptic="tick" aria-haspopup="menu"
            aria-label={t('fr.moreFor', { name: words.title })} onClick={() => onMore(m, moreRef.current, words.title)}>
            <HouseIcon.more size={20} />
          </Pressable>
        </div>
        <h3 className="fr-m-t">
          <Pressable className="fr-m-go" aria-expanded={ex ? undefined : open} onClick={tap}>
            {words.dates && <span className="fr-m-cap">{words.dates}</span>}
            <span className="fr-m-tt">{ex && <span className="sr-only">{t('mt.example')}: </span>}{words.title}</span>
          </Pressable>
        </h3>
      </div>
      <span className="fr-duo" aria-hidden="true">
        {duo.map((p) => <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="l" />)}
      </span>
      <Ribbons o={m.src} me={me} meName={meName} draw={draw} />
      {m.src.destId && (
        // Plan a day together leaves for the planner, so in the example it stays still.
        <div className="fr-meet-acts" inert={ex ? '' : undefined}>
          <Button variant="primary" go block onClick={() => onPlanDay?.(m.src.destId, m.src.start)}>{t('tg.planDayTogether')}</Button>
        </div>
      )}
    </article>
  );
}

/** A later moment: the photo card with its dates and title, one face on its corner. */
export function LaterCard({ m, me, destinations, open, onOpen }) {
  const { t } = useI18n();
  const ex = useContext(ExCtx);
  const meet = useContext(MeetCtx);
  const words = useMomentWords()(m);
  // A friend's trip whose overlap with yours was hidden offers it back.
  const hiddenKey = m.kind === 'friendTrip'
    ? [...meet.hidden].find((k) => k.startsWith(`${m.src.ownerId}:${m.src.tripPlanId}:`)) : null;
  // The friend the moment is with; a moment that is only yours wears no face.
  const face = m.people[0] || null;
  const opens = m.kind === 'overlap' || m.kind === 'friendTrip';
  const cap = words.dates || words.fact;
  const body = (
    <>
      {cap && <span className="fr-m-cap">{cap}</span>}
      <span className="fr-m-tt">{ex && <span className="sr-only">{t('mt.example')}: </span>}{words.title}</span>
    </>
  );
  return (
    <article className={`fr-later${face ? ' has-face' : ''}`} data-fr="later">
      <div className="fr-later-ph fr-m-ph">
        <Photo m={m} destinations={destinations} me={me} face={face}
          sizes="(min-width: 1024px) 30vw, (min-width: 768px) 90vw, calc(100vw - 40px)" />
        <h3 className="fr-m-t">
          {ex ? <span className="fr-m-go">{body}</span> : (
            <Pressable className="fr-m-go" aria-expanded={opens ? open : undefined} onClick={() => onOpen(m)}>{body}</Pressable>
          )}
        </h3>
      </div>
      {face && <span className="fr-duo is-one" aria-hidden="true"><Face id={face.id} me={me} name={face.name} emoji={face.emoji} size="l" /></span>}
      {hiddenKey && (
        <span className="fr-later-acts">
          <MiniButton quiet haptic="tick" data-fr="show" onClick={() => meet.show(hiddenKey)}>{t('vr.showDays')}</MiniButton>
        </span>
      )}
    </article>
  );
}

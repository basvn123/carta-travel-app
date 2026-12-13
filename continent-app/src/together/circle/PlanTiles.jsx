import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { LockIcon } from '../../components/Icons.jsx';
import { formatMoney } from '../../lib/money.js';
import { Face } from '../ui/Face.jsx';
import { fmtShort, dateLocale } from '../parts.jsx';
import { calendarLeaf, timeLeft } from './nextStep.js';

/**
 * "Plan een reis" (K1, Friends round 5, comp v13 B1; owner notes 67 c, 67 f,
 * 68 a and 69). A grid, never a sideways row (the row scrolled the page
 * sideways on the owner's iPhone, 67 c): Wie and Wanneer side by side, Waar
 * as one wide photo tile with its deadline chip, then Reis and Klaar. Each
 * tile's picture is its state, with its name and one state word; a done tile
 * wears a small cream tick, the tile that waits on you the terracotta edge.
 *
 * A locked tile is a designed empty state (68 a, 69): a solid soft terracotta
 * ground, a cream chip with a lock and the step it follows ("na Waar"), and
 * what is already known of it: Reis the chosen days as two calendar leaves
 * and "<n> dagen", Klaar the faces it waits on, each with a small clock.
 * Every tile opens its step page, in any order (owner note 58).
 *
 *   tiles        planTiles() (nextStep.js)
 *   faces        { joined: [{ id, name, emoji }], invited: [...] } for Wie
 *   me           your id, for the faces' tones
 *   photo        the leading place's licensed image ({ url, ... }) or null
 *   codes        { from, to } airport codes for Reis's ticket stub, or null
 *   person(id)   { id, name, emoji } of a member (Klaar's faces)
 *   nameOf(id)   a person's first name
 *   listNames(names)  the names joined in the reader's language
 *   onOpen(view)
 */

const STEP_KEYS = { circle: 'fr.stepWho', circledates: 'fr.stepWhen', circlevote: 'fr.stepWhere', circleflights: 'fr.stepTravel', circlepick: 'fr.stepDone' };

/* Wie: the faces two by two; someone asked and not in yet is a ring, an empty seat a soft disc. */
function WhoPic({ faces, me }) {
  const cells = [
    ...faces.joined.map((p) => ({ ...p, faint: false })),
    ...faces.invited.map((p) => ({ ...p, faint: true })),
  ].slice(0, 4);
  while (cells.length < 4) cells.push(null);
  return (
    <span className="f4-pic-who">
      {cells.map((p, i) => (p
        ? <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="s" state={p.faint ? 'open' : ''} className={`f4-pic-face${p.faint ? ' is-faint' : ''}`} />
        : <span key={`e${i}`} className="f4-pic-seat" />))}
    </span>
  );
}

/* Wanneer: a calendar leaf, the best window's days lit. */
function WhenPic({ win }) {
  const leaf = calendarLeaf(win);
  return (
    <span className="f5-pic-when">
      {leaf.flat().map((on, i) => <span key={i} className={on ? 'is-on' : ''} />)}
    </span>
  );
}

/* Waar without a place yet: a pin on a soft hill. */
function PinPic() {
  return (
    <svg className="f4-pic-pin" viewBox="0 0 110 84" focusable="false">
      <path className="f4-pic-hill" d="M0 70 C 22 52, 40 62, 58 54 S 92 44, 110 56 V84 H0z" />
      <path className="f4-pic-pin-head" d="M55 58s-14-12.6-14-22.5a14 14 0 0 1 28 0C69 45.4 55 58 55 58z" />
      <circle className="f4-pic-pin-dot" cx="55" cy="35.5" r="5" />
    </svg>
  );
}

/* Reis once Waar stands: a ticket stub with the two codes and a barcode. */
function TicketPic({ codes }) {
  return (
    <span className="f4-pic-ticket">
      <span className="f4-pic-ticket-codes">
        <b>{codes?.from || ''}</b>
        <HouseIcon.wayFly size={13} />
        <b>{codes?.to || ''}</b>
      </span>
      <span className="f4-pic-ticket-bars">{[2, 1, 3, 1, 2, 1, 1, 3].map((w, i) => <i key={i} style={{ '--w': w }} />)}</span>
    </span>
  );
}

/* Klaar once it opens: a stamp of the place, a tick once made. */
function StampPic({ photo, done }) {
  return (
    <span className="f4-pic-stamp">
      <span className="f4-pic-stamp-paper">
        {photo?.url ? <HeroImage url={photo.url} image={photo} className="f4-pic-stamp-img" maxWidth={160} sizes="60px" ratio={[5, 6]} /> : <span className="f4-pic-stamp-img" />}
      </span>
      {done && (
        <svg className="f4-pic-stamp-ring" viewBox="0 0 54 54" focusable="false">
          <circle cx="27" cy="27" r="23" />
          <circle cx="27" cy="27" r="17.5" className="is-thin" />
          <path className="is-mark" d="M19 27.5l5.5 5.5L35.5 22" />
        </svg>
      )}
    </span>
  );
}

/* A calendar leaf: the month small on terracotta, the day big on cream. */
function Leaf({ iso, lang }) {
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  const fmt = (o) => { try { return new Intl.DateTimeFormat(dateLocale(lang), { timeZone: 'UTC', ...o }).format(d); } catch { return ''; } };
  return (
    <span className="f5-leaf">
      <small>{fmt({ month: 'short' }).replace('.', '').toUpperCase()}</small>
      <b className="num">{fmt({ day: 'numeric' })}</b>
    </span>
  );
}

/* Reis locked: the days the group chose, as two leaves. */
function DaysPic({ win, lang }) {
  if (!win) return null;
  return (
    <span className="f5-pic-days">
      <Leaf iso={win.start} lang={lang} />
      <HouseIcon.arrow size={16} />
      <Leaf iso={win.end || win.start} lang={lang} />
    </span>
  );
}

/* Klaar locked: the faces it waits on, at full colour, each with a clock. */
function WaitPic({ people, me }) {
  if (!people.length) return null;
  return (
    <span className="f5-pic-wait">
      {people.slice(0, 3).map((p) => (
        <span key={p.id} className="f5-wait">
          <Face id={p.id} me={me} name={p.face || p.name} emoji={p.emoji} size="s" />
          <i aria-hidden="true"><HouseIcon.clock size={13} /></i>
        </span>
      ))}
    </span>
  );
}

export function PlanTiles({ tiles, faces, me, photo = null, codes = null, person, nameOf, listNames, onOpen }) {
  const { t, lang } = useI18n();

  const days = (win) => {
    const n = Number(win?.nights);
    return Number.isFinite(n) ? t(n === 0 ? 'f5h.days1' : 'f5h.days', { n: n + 1 }) : t('f5h.open');
  };
  const say = (w) => {
    switch (w.kind) {
      case 'who-n': return t('f3.hubWhoN', { n: w.n });
      case 'who-invite': return t('f4.tInvite');
      case 'when-yours': return t('f4.tYourDates');
      case 'when-win': return fmtShort(w.win.start, w.win.end, lang, t('friends.dateJoin'));
      case 'when-open': return t('f4.tOpen');
      case 'where-propose': return t('f4.tPropose');
      case 'where-vote': return t('f4.tYourVote');
      case 'where-lead': return w.of ? t('f5h.leads', { place: w.place, n: w.voted, m: w.of }) : w.place;
      case 'travel-airport': return t('f4.tAirport');
      case 'travel-figure': return formatMoney(w.amount, { precision: 'whole', locale: lang });
      case 'travel-later': return t('f4.tLater');
      case 'travel-locked': return days(w.win);
      case 'done-made': return t('f4.tMade');
      case 'done-make': return t('f4.tMake');
      case 'done-owner': return t('f4.tOwner', { name: nameOf(w.ownerId) });
      case 'done-locked': {
        // "wacht op jou en Jo": you are named as the object, never "Jij". More than
        // two would wrap into the faces, so the count stands in (the faces name them).
        const wait = w.wait || [];
        if (wait.length > 2) return t('f5h.waitN', { n: wait.length });
        const names = wait.map((id) => (id === me ? t('f5h.waitYou') : nameOf(id))).filter(Boolean);
        return names.length ? t('f5h.waitOn', { names: listNames(names) }) : t('f4.tLocked');
      }
      default: return t('f4.tLocked');
    }
  };
  const left = (iso) => {
    const l = timeLeft(iso);
    if (!l) return '';
    if (l.kind === 'dh') return t('f5h.leftDH', { d: l.d, h: l.h });
    if (l.kind === 'h') return t('f5h.leftH', { h: l.h });
    return t('f5h.leftM', { m: l.m });
  };
  const win = tiles[1].word.win || tiles[3].word.win || null;
  const pic = (x) => {
    if (x.view === 'circle') return <WhoPic faces={faces} me={me} />;
    if (x.view === 'circledates') return <WhenPic win={win} />;
    if (x.view === 'circlevote') return <PinPic />;
    if (x.view === 'circleflights') return x.state === 'locked' ? <DaysPic win={x.word.win} lang={lang} /> : <TicketPic codes={codes} />;
    if (x.state === 'locked') return <WaitPic people={(x.word.wait || []).map(person).filter(Boolean)} me={me} />;
    return <StampPic photo={photo} done={x.state === 'done'} />;
  };
  return (
    <ol className="f4-tiles f5-tiles">
      {tiles.map((x) => {
        const withPhoto = x.view === 'circlevote' && photo?.url;
        const clock = x.endsAt ? left(x.endsAt) : '';
        const after = x.state === 'locked' && x.after ? t('f5h.after', { step: t(STEP_KEYS[x.after]) }) : '';
        return (
          <li key={x.view} className={`f5-ti is-${x.view}`}>
            <Pressable className={`f4-tile f5-tile is-${x.state}${withPhoto ? ' has-photo' : ''}`} data-state={x.state} data-view={x.view}
              haptic="tick" onClick={() => onOpen(x.view)}>
              {withPhoto
                ? <><HeroImage url={photo.url} image={photo} className="f4-tile-img" maxWidth={1600} sizes="(min-width: 1024px) 480px, 92vw" ratio={[350, 176]} /><span className="f4-tile-scrim" aria-hidden="true" /></>
                : <span className={`f5-tile-pic is-${x.view}`} aria-hidden="true">{pic(x)}</span>}
              {x.state === 'done' && <span className="f5-tick" aria-hidden="true"><HouseIcon.check size={15} /></span>}
              {after && <span className="f5-chip"><LockIcon size={13} />{after}</span>}
              {!after && clock && <span className="f5-chip"><HouseIcon.clock size={14} /><span className="num">{clock}</span></span>}
              <span className="f4-tile-tx">
                <b>{t(STEP_KEYS[x.view])}</b>
                <span>{say(x.word)}</span>
                {x.state === 'mine' && <span className="sr-only">, {t('f4.waitsOnYou')}</span>}
              </span>
            </Pressable>
          </li>
        );
      })}
    </ol>
  );
}

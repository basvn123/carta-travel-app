import React, { useEffect, useRef } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { formatMoney } from '../../lib/money.js';
import { Face } from '../ui/Face.jsx';
import { fmtShort } from '../parts.jsx';
import { calendarLeaf } from './nextStep.js';

/**
 * "Plan een reis" as five picture tiles in one row (K1, Friends round 4,
 * comp v7 V7Groep, V7Leeg and V7Desktop; owner note 62 e: no small dots).
 * Each tile's picture is its state, with its name and one state word under
 * it; every tile opens its step page, in any order. A tile that waits on you
 * wears the terracotta edge, and the first of them scrolls into view on
 * arrival (at 390 the row scrolls sideways with snap; from 1024 all five
 * stand in one row).
 *
 *   tiles       planTiles() (nextStep.js)
 *   faces       { joined: [{ id, name, emoji }], invited: [...] } for Wie
 *   me          your id, for the faces' tones
 *   photo       the leading place's licensed image ({ url, ... }) or null
 *   codes       { from, to } airport codes for the ticket stub, or null
 *   nameOf(id)  a person's first name (Klaar: "Ana maakt hem")
 *   onOpen(view)
 */

const STEP_KEYS = { circle: 'fr.stepWho', circledates: 'fr.stepWhen', circlevote: 'fr.stepWhere', circleflights: 'fr.stepTravel', circlepick: 'fr.stepDone' };

/* Wie: the faces two by two; someone asked and not in yet is faint, an empty seat a soft disc. */
function WhoPic({ faces, me }) {
  const cells = [
    ...faces.joined.map((p) => ({ ...p, faint: false })),
    ...faces.invited.map((p) => ({ ...p, faint: true })),
  ].slice(0, 4);
  while (cells.length < 4) cells.push(null);
  return (
    <span className="f4-pic-who">
      {cells.map((p, i) => (p
        ? <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="s" className={`f4-pic-face${p.faint ? ' is-faint' : ''}`} />
        : <span key={`e${i}`} className="f4-pic-seat" />))}
    </span>
  );
}

/* Wanneer: a calendar leaf, the best window's days lit. */
function WhenPic({ win }) {
  const leaf = calendarLeaf(win);
  return (
    <span className="f4-pic-when">
      <span className="f4-pic-when-bar" />
      <span className="f4-pic-when-grid">
        {leaf.flat().map((on, i) => <span key={i} className={on ? 'is-on' : ''} />)}
      </span>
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

/* Reis: a ticket stub with the two codes and a barcode; faint until a place leads. */
function TicketPic({ codes, faint }) {
  return (
    <span className={`f4-pic-ticket${faint ? ' is-faint' : ''}`}>
      <span className="f4-pic-ticket-codes">
        <b>{codes?.from || ''}</b>
        <HouseIcon.wayFly size={13} />
        <b>{codes?.to || ''}</b>
      </span>
      <span className="f4-pic-ticket-bars">{[2, 1, 3, 1, 2, 1, 1, 3].map((w, i) => <i key={i} style={{ '--w': w }} />)}</span>
    </span>
  );
}

/* Klaar: a stamp of the place, with a lock ring until it opens, a tick once made. */
function StampPic({ photo, state }) {
  return (
    <span className={`f4-pic-stamp is-${state}`}>
      <span className="f4-pic-stamp-paper">
        {photo?.url ? <HeroImage url={photo.url} image={photo} className="f4-pic-stamp-img" maxWidth={160} sizes="60px" ratio={[5, 6]} /> : <span className="f4-pic-stamp-img" />}
      </span>
      {state !== 'open' && (
        <svg className="f4-pic-stamp-ring" viewBox="0 0 54 54" focusable="false">
          <circle cx="27" cy="27" r="23" />
          <circle cx="27" cy="27" r="17.5" className="is-thin" />
          {state === 'done'
            ? <path className="is-mark" d="M19 27.5l5.5 5.5L35.5 22" />
            : <g className="is-mark" transform="translate(18 17) scale(.75)"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></g>}
        </svg>
      )}
    </span>
  );
}

/* The contour lines of a drawn tile (the walnut of "Zonder reis", note 61). */
function Contours() {
  return (
    <svg className="f4-tile-lines" viewBox="0 0 200 100" preserveAspectRatio="none" focusable="false" aria-hidden="true">
      <path d="M0 22c30-10 55 8 80 2s58-14 120-10" />
      <path d="M0 46c34-12 60 10 88 3s60-16 112-12" />
      <path d="M0 70c36-12 64 10 94 3s64-16 106-12" />
      <path d="M0 94c38-12 68 10 100 3s66-16 100-12" />
    </svg>
  );
}

export function PlanTiles({ tiles, faces, me, photo = null, codes = null, nameOf, onOpen }) {
  const { t, lang } = useI18n();
  const rowRef = useRef(null);
  const firstMine = tiles.findIndex((x) => x.state === 'mine');
  // The tile that waits on you scrolls into view on arrival, inside the row
  // only (never the page): the fifth tile sits off screen at 390.
  useEffect(() => {
    const row = rowRef.current;
    if (!row || firstMine < 0 || row.scrollWidth <= row.clientWidth) return;
    const el = row.children[firstMine];
    if (!el) return;
    const pad = parseFloat(getComputedStyle(row).scrollPaddingInlineStart) || 0;
    const right = el.offsetLeft + el.offsetWidth;
    if (el.offsetLeft - pad < row.scrollLeft || right > row.scrollLeft + row.clientWidth) row.scrollLeft = Math.max(0, el.offsetLeft - pad);
  }, [firstMine]);

  const say = (w) => {
    switch (w.kind) {
      case 'who-n': return t('f3.hubWhoN', { n: w.n });
      case 'who-invite': return t('f4.tInvite');
      case 'when-yours': return t('f4.tYourDates');
      case 'when-win': return fmtShort(w.win.start, w.win.end, lang, t('friends.dateJoin'));
      case 'when-open': return t('f4.tOpen');
      case 'where-propose': return t('f4.tPropose');
      case 'where-vote': return t('f4.tYourVote');
      case 'where-lead': return w.place;
      case 'travel-airport': return t('f4.tAirport');
      case 'travel-figure': return formatMoney(w.amount, { precision: 'whole', locale: lang });
      case 'travel-later': return t('f4.tLater');
      case 'done-made': return t('f4.tMade');
      case 'done-make': return t('f4.tMake');
      case 'done-owner': return t('f4.tOwner', { name: nameOf(w.ownerId) });
      default: return t('f4.tLocked');
    }
  };
  const win = tiles[1].word.win || null;
  const pic = (x) => {
    if (x.view === 'circle') return <WhoPic faces={faces} me={me} />;
    if (x.view === 'circledates') return <WhenPic win={win} />;
    if (x.view === 'circlevote') return <PinPic />;
    if (x.view === 'circleflights') return <TicketPic codes={codes} faint={!codes?.to} />;
    return <StampPic photo={photo} state={x.state === 'done' ? 'done' : x.state === 'locked' ? 'locked' : 'open'} />;
  };
  return (
    <ol className="f4-tiles" ref={rowRef}>
      {tiles.map((x) => {
        const withPhoto = x.view === 'circlevote' && photo?.url;
        return (
          <li key={x.view}>
            <Pressable className={`f4-tile is-${x.state}${withPhoto ? ' has-photo' : ''}`} data-state={x.state} data-view={x.view}
              haptic="tick" onClick={() => onOpen(x.view)}>
              {withPhoto
                ? <><HeroImage url={photo.url} image={photo} className="f4-tile-img" maxWidth={480} sizes="(min-width: 1024px) 240px, 140px" ratio={[132, 150]} /><span className="f4-tile-scrim" aria-hidden="true" /></>
                : <><Contours /><span className="f4-tile-pic" aria-hidden="true">{pic(x)}</span></>}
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

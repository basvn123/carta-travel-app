import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { EyeIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useVisitedCountries } from '../../lib/visitedCountries.js';
import { favDestIds } from '../../lib/favorites.js';
import { useTogether } from '../useTogether.js';
import { FriendsSee } from '../Privacy.jsx';
import { firstName, nameOf } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';

/**
 * What friends see of you (K1, Friends round 3, comp v6 boards A4 and B5;
 * owner notes 58 and 60). Your face in the head of Friends wears one arc per
 * switch of friendVisibility.js, lit when friends see that part, and an eye
 * on its corner; a tap opens the sheet: how a friend sees you (your name on
 * a photo of a place you saved, the count of countries when that is shared),
 * then the same switches and the door to your trips (Privacy.jsx), and the
 * door to the rest of your page (payment link, milestones; MeView). Nothing
 * on the preview is made up: a part that is switched off is not drawn.
 */
const KEYS = ['showCountries', 'showSaves', 'showTips', 'showMeet'];
const R = 27;
const C = 2 * Math.PI * R;
const GAP = 7;

export function ShareRing({ onOpen, openRef, expanded }) {
  const { t } = useI18n();
  const s = useTogether();
  const vis = s.visibility || {};
  const name = nameOf(s.me) || t('vr.you');
  const seg = C / KEYS.length;
  const lit = KEYS.filter((k) => vis[k]).length;
  return (
    <Pressable ref={openRef} className="f3-ring" haptic="tick" aria-haspopup="dialog" aria-expanded={expanded}
      aria-label={`${t('fr.seeHow')}, ${t('vr.ofN', { i: lit, n: KEYS.length })}`} onClick={onOpen}>
      <svg className="f3-ring-arcs" viewBox="0 0 64 64" aria-hidden="true">
        {KEYS.map((k, i) => (
          <circle key={k} className={vis[k] ? 'is-on' : undefined} cx="32" cy="32" r={R}
            strokeDasharray={`${seg - GAP} ${C}`} transform={`rotate(${-90 + (i * 360) / KEYS.length + 5} 32 32)`} />
        ))}
      </svg>
      <Face id={s.userId} me={s.userId} name={name} emoji={s.me?.avatarEmoji} size="tally" className="f3-ring-face" />
      <span className="f3-ring-eye" aria-hidden="true"><EyeIcon size={13} /></span>
    </Pressable>
  );
}

export function SeenSheet({ onClose, anchorRef, favorites, destinations, onOpenSaved, onOpenMe }) {
  const { t } = useI18n();
  const s = useTogether();
  const vis = s.visibility || {};
  const countries = useVisitedCountries();
  const name = nameOf(s.me) || t('vr.you');
  const friend = (s.links || []).find((l) => l.kind === 'friend');
  const who = friend ? firstName(friend.displayName || friend.handle || '') : '';
  let photo = null;
  if (vis.showSaves) {
    try { photo = favDestIds(favorites).map((id) => destinations?.[id]).find((d) => d?.image?.url) || null; } catch { photo = null; }
  }
  return (
    <SheetShell title={who ? t('f3.seenBy', { name: who }) : t('fr.seeHow')} onClose={onClose} labelId="f3-seen-h"
      anchorRef={anchorRef} width={420} className="mte-menu-sheet f3-seen">
      <figure className={`f3-seen-card${photo ? ' has-photo' : ''}`} aria-label={t('f3.preview')}>
        {photo
          ? <HeroImage url={photo.image.url} image={photo.image} className="f3-seen-img" maxWidth={840} ratio={[2, 1]} sizes="400px" />
          : (
            // No photo: the brown ground with contour lines (owner note 59); the face is its one mark.
            <span className="f3-seen-ground" aria-hidden="true">
              <svg className="f3c-purse-lines" viewBox="0 0 200 100" preserveAspectRatio="none">
                <path d="M70 18c30-10 55 8 80 2s38-14 50-10" />
                <path d="M60 42c34-12 60 10 88 3s40-16 52-12" />
                <path d="M50 66c36-12 64 10 94 3s44-16 56-12" />
                <path d="M40 90c38-12 68 10 100 3s46-16 60-12" />
              </svg>
            </span>
          )}
        <figcaption className="f3-seen-cap">
          <Face id={s.userId} me={s.userId} name={name} emoji={s.me?.avatarEmoji} size="l" className="f3-seen-face" />
          <b className="f3-seen-name">{name}</b>
          {vis.showCountries && countries.length > 0 && (
            <span className="f3-seen-fig"><b className="num">{countries.length}</b>
              <small>{t(countries.length === 1 ? 'fr.seeCountry' : 'fr.seeCountries')}</small></span>
          )}
        </figcaption>
      </figure>
      <FriendsSee onOpenSaved={onOpenSaved} />
      {onOpenMe && (
        <Pressable className="fr-door fr-door-btn f3-seen-me" haptic="tick" onClick={onOpenMe}>
          <i className="fr-door-i" aria-hidden="true"><HouseIcon.medal size={20} /></i>
          <span className="fr-door-tx">{t('f3.mePage')}</span>
          <span className="fr-door-end" aria-hidden="true"><HouseIcon.next size={16} /></span>
        </Pressable>
      )}
    </SheetShell>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { HeroImage } from '../../../components/HeroImage.jsx';
import { Button } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { SheetShell } from '../../../browse/SheetShell.jsx';
import { Face } from '../../../together/ui/Face.jsx';
import { prefersReducedMotion } from '../../../lib/motion.js';
import { haptic } from '../../../lib/haptics.js';
import { SurpriseScreen } from '../surprise/SurpriseScreen.jsx';
import '../../../styles/96-plan-r1-top.css';

// Verras me changes its photo by itself, one soft cross-fade a beat (--dur-loop).
const SHUFFLE_MS = 2800;

/** A photo tile's picture: its photo, graded, under the word's scrim. */
function Photo({ url, sizes, on = true }) {
  if (!url) return null;
  return <HeroImage url={url} className={`pqt-img${on ? ' is-on' : ''}`} maxWidth={1280} ratio={[4, 3]} sizes={sizes} />;
}

/**
 * Snel starten (K1, Plan round 1, comp v5 option B, owner notes 75 and 76):
 * every door is a picture of what it opens, with one word and at most one
 * small sign. Verras me wide on top, the season's kinds cross-fading on it
 * with the dice, opens the full-screen surprise (surprise/SurpriseScreen.jsx,
 * Plan round 1b, comp v6-2); under it one row of equal tiles: Met vrienden as the one
 * solid terracotta tile with the faces of the people in play, Uit bewaard
 * on a kept trip's photo with "N goedkoper" when flights dropped, Zoals
 * {trip} on that trip's photo. A tile that has no reason to be there (no
 * kept list door, no past trip) leaves no hole: the row shares its width.
 *
 *   photos               the season's kind photos [{ url }], first is the season's
 *   onSurprise()         the fast path: straight to priced trips; used only
 *                        when the journey door is missing
 *   onOpenJourney(id)    one ready-made trip's page with its price, the door
 *                        Custom Trips uses (App's openFeature('journey')): Verras
 *                        me's "Plan deze reis". Without it that button takes the
 *                        fast path, so it never leads nowhere.
 *   groups               the Vrienden groups in play (lib/plan/doorGroup.js)
 *   people               faces for Met vrienden [{ id, name, emoji }], up to 3
 *   me                   the traveller's id, for the faces' tones
 *   onGroup(g)           plan with that group
 *   onAllFriends()       Friends; also what the tile opens with no group
 *   cheaper              kept trips whose flight got cheaper (0: no sign)
 *   onOpenKept()         My trips on the kept trips, or null (no tile)
 *   keptPhoto            a kept trip's photo url, else a kind's
 *   past                 { name, photo, onPlan } of the latest past trip, or null
 */
export function QuickTiles({
  photos = [], onSurprise, onOpenJourney = null, groups = [], people = [], me = null, onGroup, onAllFriends,
  cheaper = 0, onOpenKept = null, keptPhoto = '', past = null,
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [surprise, setSurprise] = useState(false);
  const friendsRef = useRef(null);
  const shown = photos.filter((p) => p?.url).slice(0, 4);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (shown.length < 2 || prefersReducedMotion()) return undefined;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setAt((i) => (i + 1) % shown.length);
    }, SHUFFLE_MS);
    return () => clearInterval(id);
  }, [shown.length]);

  const small = [
    <li key="friends" className="pq-item">
      <Pressable ref={friendsRef} className="pqt is-solid" haptic="tick" data-quick="friends"
        aria-haspopup={groups.length ? 'dialog' : undefined}
        onClick={() => (groups.length ? setOpen(true) : onAllFriends())}>
        {people.length > 0 ? (
          <span className="pqt-faces" aria-hidden="true">
            {people.slice(0, 3).map((p) => <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="s" />)}
          </span>
        ) : (
          <span className="pqt-sign" aria-hidden="true"><HouseIcon.dockFriends size={22} /></span>
        )}
        <span className="pqt-word">{t('pf.quick.friends')}</span>
      </Pressable>
    </li>,
    onOpenKept && (
      <li key="saved" className="pq-item">
        <Pressable className="pqt" haptic="tick" data-quick="saved" onClick={onOpenKept}>
          <Photo url={keptPhoto} sizes="(min-width: 1024px) 240px, 34vw" />
          {cheaper > 0 && (
            <span className="pqt-chip"><HouseIcon.up size={12} className="pqt-down" />{t('pf.quick.cheaper', { n: cheaper })}</span>
          )}
          <span className="pqt-word">{t('pf.quick.saved')}</span>
        </Pressable>
      </li>
    ),
    past && (
      <li key="like" className="pq-item">
        <Pressable className="pqt" haptic="tick" data-quick="like" onClick={past.onPlan}>
          <Photo url={past.photo} sizes="(min-width: 1024px) 240px, 34vw" />
          <span className="pqt-word">{t('pf.quick.like', { name: past.name })}</span>
        </Pressable>
      </li>
    ),
  ].filter(Boolean);

  return (
    <section className="pq pfa" style={{ '--t': 300 }} aria-labelledby="pq-h">
      <h2 className="pq-h" id="pq-h">{t('pf.quick.label')}</h2>
      <ul className="pq-grid" style={{ '--pq-n': small.length }}>
        <li className="pq-item is-wide">
          <Pressable className="pqt is-wide" haptic="tick" data-quick="surprise" aria-haspopup="dialog"
            onClick={() => setSurprise(true)}>
            {shown.map((p, i) => <Photo key={p.url} url={p.url} on={i === at} sizes="(min-width: 1024px) 480px, 100vw" />)}
            <span className="pqt-sign" aria-hidden="true"><HouseIcon.surprise size={22} /></span>
            <span className="pqt-word">{t('pf.quick.surprise')}</span>
          </Pressable>
        </li>
        {small}
      </ul>
      {surprise && (
        <SurpriseScreen
          onClose={() => setSurprise(false)}
          onPlan={(card) => { setSurprise(false); if (onOpenJourney) onOpenJourney(card.id); else onSurprise(); }}
        />
      )}
      {open && (
        <SheetShell title={t('pf.quick.groups')} className="pfx-sheet pfq-sheet" labelId="pfq-sheet-title" anchorRef={friendsRef}
          onClose={() => { haptic('tick'); setOpen(false); }}>
          <ul className="pfq-groups">
            {groups.map((g) => (
              <li key={`${g.kind}:${g.id}`}>
                <Pressable className="pfq-group" haptic="tick" onClick={() => { setOpen(false); onGroup(g); }}>
                  <span className="pfq-group-ic" aria-hidden="true"><HouseIcon.dockFriends size={22} /></span>
                  <span className="pfq-group-name">{g.title || t('tg.groupTrips')}</span>
                  <HouseIcon.next size={18} className="pfq-group-go" />
                </Pressable>
              </li>
            ))}
          </ul>
          <Button variant="quiet" block className="pfq-all" haptic="tick" onClick={() => { setOpen(false); onAllFriends(); }}>
            {t('pf.quick.allFriends')}
          </Button>
        </SheetShell>
      )}
    </section>
  );
}

import React, { useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { Button } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { SheetShell } from '../../../browse/SheetShell.jsx';
import { haptic } from '../../../lib/haptics.js';
import { SurpriseScreen } from '../surprise/SurpriseScreen.jsx';
import dice from '../../../assets/clay/dice.webp';
import table from '../../../assets/clay/table.webp';
import cards from '../../../assets/clay/cards.webp';
import trunk from '../../../assets/clay/trunk.webp';
import '../../../styles/99-polish-p.css';

/** Viantra's own clay scene on a tile; decorative, the word says the door. */
function Scene({ src }) {
  return <img className="pqt-img" src={src} alt="" width="640" height="640" decoding="async" draggable="false" />;
}

/**
 * Snel starten (K1, the all-tabs polish round, owner note 86 (8), comp
 * final-01): four fixed pictures made for Viantra, the same for every
 * traveller, so none can turn out ugly. Verras me wide on top (a die over a
 * trunk, "Trek een reis") opens the full-screen surprise
 * (surprise/SurpriseScreen.jsx); under it one row of equal tiles: Met
 * vrienden (a table with empty stools), Uit bewaard (tied postcards) with
 * "N goedkoper" when flights dropped, Zoals je vorige (a packed trunk). A
 * tile that has no reason to be there (no kept list door, no past trip)
 * leaves no hole: the row shares its width.
 *
 *   onSurprise()         the fast path: straight to priced trips; used only
 *                        when the journey door is missing
 *   onOpenJourney(id)    one ready-made trip's page with its price, the door
 *                        Custom Trips uses (App's openFeature('journey')): Verras
 *                        me's "Plan deze reis". Without it that button takes the
 *                        fast path, so it never leads nowhere.
 *   groups               the Vrienden groups in play (lib/plan/doorGroup.js)
 *   onGroup(g)           plan with that group
 *   onAllFriends()       Friends; also what the tile opens with no group
 *   cheaper              kept trips whose flight got cheaper (0: no sign)
 *   onOpenKept()         My trips on the kept trips, or null (no tile)
 *   onPast()             plan again like the latest past trip, or null (no tile)
 */
export function QuickTiles({
  onSurprise, onOpenJourney = null, groups = [], onGroup, onAllFriends,
  cheaper = 0, onOpenKept = null, onPast = null,
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [surprise, setSurprise] = useState(false);
  const friendsRef = useRef(null);

  const small = [
    <li key="friends" className="pq-item">
      <Pressable ref={friendsRef} className="pqt is-table" haptic="tick" data-quick="friends"
        aria-haspopup={groups.length ? 'dialog' : undefined}
        onClick={() => (groups.length ? setOpen(true) : onAllFriends())}>
        <Scene src={table} />
        <span className="pqt-word">{t('pf.quick.friends')}</span>
      </Pressable>
    </li>,
    onOpenKept && (
      <li key="saved" className="pq-item">
        <Pressable className="pqt is-cards" haptic="tick" data-quick="saved" onClick={onOpenKept}>
          <Scene src={cards} />
          {cheaper > 0 && (
            <span className="pqt-chip"><HouseIcon.up size={12} className="pqt-down" />{t('pf.quick.cheaper', { n: cheaper })}</span>
          )}
          <span className="pqt-word">{t('pf.quick.saved')}</span>
        </Pressable>
      </li>
    ),
    onPast && (
      <li key="like" className="pq-item">
        <Pressable className="pqt is-trunk" haptic="tick" data-quick="like" onClick={onPast}>
          <Scene src={trunk} />
          <span className="pqt-word">{t('pf.quick.like')}</span>
        </Pressable>
      </li>
    ),
  ].filter(Boolean);

  return (
    <section className="pq pfa" style={{ '--t': 300 }} aria-labelledby="pq-h">
      <h2 className="pfx-h pq-h" id="pq-h">{t('pf.quick.label')}</h2>
      <ul className="pq-grid" style={{ '--pq-n': small.length }}>
        <li className="pq-item is-wide">
          <Pressable className="pqt is-wide" haptic="tick" data-quick="surprise" aria-haspopup="dialog"
            onClick={() => setSurprise(true)}>
            <Scene src={dice} />
            <span className="pqt-word">{t('pf.quick.surprise')}</span>
            <span className="pqt-go"><ShuffleIcon />{t('pf.quick.draw')}</span>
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

/** Two crossing arrows: a trip is drawn at random. */
function ShuffleIcon() {
  return (
    <svg className="pqt-shuffle" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 7h3l9 10h4M4 17h3l2.5-2.8M13.5 9.8L16 7h4" />
      <path d="M18 4.5L20.5 7 18 9.5M18 14.5l2.5 2.5-2.5 2.5" />
    </svg>
  );
}

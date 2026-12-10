import React, { useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { StrokeText } from '../planner/flow/PlanStage.jsx';
import { heldClaim, holdClaim, claimSeat } from '../auth/groupSeats.js';
import { joinByLink } from '../auth/groupLinks.js';
import { refreshTogether } from './useTogether.js';
import { firstName } from './parts.jsx';
import { SeatFace } from './ui/Seats.jsx';

/**
 * "Who are you?" (K1, owner 2026-12-10, comp round 2 frame 5; migration
 * 083). A group's link, opened by someone signed in, when the group holds
 * names of people not on Viantra yet: who invites you, the group's name,
 * the open names to pick from, "I am {name}" as the go pill and "I'm not on
 * the list" quiet (that joins as a new person). App holds the link and the
 * preview (holdClaim) before it opens this view; without it, Friends.
 */
export function WhoAreYou({ headRef, onView }) {
  const { t } = useI18n();
  const [c] = useState(heldClaim);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState('');
  const [fail, setFail] = useState(false);
  useEffect(() => { if (!c) onView('home'); }, [c, onView]);
  if (!c) return null;
  const seat = c.seats.find((x) => x.id === pick) || null;
  const open = () => {
    holdClaim(null);
    onView(c.link.kind === 'gtrip' ? 'group' : 'circle', c.link.id);
  };
  const run = async (which, fn) => {
    if (busy) return;
    setBusy(which); setFail(false);
    try { await fn(); await refreshTogether(); open(); } catch { setFail(true); }
    setBusy('');
  };
  return (
    <div className="tg-page vr-page fr-page fr-sub-page fr-circle fr-who-are">
      <div className="vr-wash" aria-hidden="true" />
      <div className="fr-wa-head">
        {c.owner && <p className="fr-wa-from"><HouseIcon.people size={18} /><span>{t('ng.invitesYou', { name: firstName(c.owner) })}</span></p>}
        <h1 className="mte-title fr-wa-title" ref={headRef} tabIndex={-1} data-focus-quiet=""><StrokeText text={c.title} /></h1>
      </div>
      <fieldset className="fr-ng-who">
        <legend className="fr-ng-h">{t('ng.whoAreYou')}</legend>
        <ul className="fr-ng-list">
          {c.seats.map((x) => {
            const on = pick === x.id;
            return (
              <li key={x.id}>
                <Pressable className="fr-ng-row is-pick" haptic="tick" aria-pressed={on} onClick={() => setPick(x.id)}>
                  <SeatFace name={x.name} size="s" />
                  <span className="fr-ng-row-n">{x.name}</span>
                  <span className={`fr-ng-tick${on ? ' is-on' : ''}`} aria-hidden="true">{on && <HouseIcon.check size={14} />}</span>
                </Pressable>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="fr-circle-foot fr-ng-foot">
        {fail && (
          <div className="dark-line fr-ng-notice" role="alert">
            <span className="dark-line-text">{t('ng.failed')}</span>
          </div>
        )}
        <Button variant="primary" go block haptic="confirm" loading={busy === 'claim'} aria-disabled={!seat ? 'true' : undefined}
          onClick={() => (seat ? run('claim', () => claimSeat(c.link, seat.id)) : null)}>
          {seat ? t('ng.iAm', { name: seat.name }) : t('ng.pickName')}
        </Button>
        <Pressable className="fr-quiet-btn fr-wa-none" haptic="tick" onClick={() => run('join', () => joinByLink(c.link))}>
          {t('ng.notListed')}
        </Pressable>
      </div>
    </div>
  );
}

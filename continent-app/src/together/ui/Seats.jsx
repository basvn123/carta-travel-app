import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { groupLink } from '../../auth/groupLinks.js';
import { cleanSeatName } from '../../auth/groupSeats.js';
import { togetherActions } from '../useTogether.js';
import { initialOf } from './Face.jsx';

/**
 * Named seats (K1, owner 2026-12-10, "a bit like Tricount"; migration 083).
 * A person not on Viantra yet stands in the group by name, as a dashed face,
 * until they open the link and say which name is theirs.
 *
 *   SeatFace     the dashed face with the name's initial
 *   withSeats    the people of a Who ring followed by the group's open seats
 *   GroupLinkBar under the ring, for a joined member: "Share the link" and
 *                "+ Name" (a small sheet that adds names and removes open
 *                ones). kind 'circle' or 'gtrip'.
 */
export function SeatFace({ name, size = 'm' }) {
  return (
    <span className={`fr-face fr-face-${size} fr-seat-face`} aria-hidden="true">
      <span className="fr-face-i">{initialOf(name)}</span>
    </span>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- one helper beside its part
export function withSeats(people, seats = []) {
  return [...people, ...seats.map((s) => ({ userId: `seat:${s.id}`, name: s.name, seat: s }))];
}

export function GroupLinkBar({ kind, group, title }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = groupLink(kind, group.id, group.inviteToken);
  const share = async () => {
    if (!link) return;
    const text = t('ng.shareText', { name: title });
    try {
      if (navigator.share) { await navigator.share({ title, text, url: link }); return; }
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch { /* cancelled */ }
  };
  return (
    <div className="fr-linkbar">
      {link && (
        <Pressable className="fr-linkbar-btn is-go" haptic="tick" onClick={share}>
          {copied ? <HouseIcon.check size={18} /> : <HouseIcon.share size={18} />}
          <span role="status">{copied ? t('share.copied') : t('ng.shareGroup')}</span>
        </Pressable>
      )}
      <Pressable className="fr-linkbar-btn" haptic="tick" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <HouseIcon.plus size={18} /><span>{t('ng.addName')}</span>
      </Pressable>
      {open && <SeatSheet kind={kind} group={group} onClose={() => setOpen(false)} />}
    </div>
  );
}

export function SeatSheet({ kind, group, onClose }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [fail, setFail] = useState(false);
  const [busy, setBusy] = useState(false);
  const seats = group.seats || [];
  const add = async (e) => {
    e?.preventDefault?.();
    const clean = cleanSeatName(name);
    if (!clean || busy) return;
    setBusy(true); setFail(false);
    try { await togetherActions.addSeats(kind, group.id, [clean]); setName(''); } catch { setFail(true); }
    setBusy(false);
  };
  const remove = async (seat) => {
    setFail(false);
    try { await togetherActions.removeSeat(kind, group.id, seat.id); } catch { setFail(true); }
  };
  return (
    <SheetShell title={t('ng.notOn')} labelId="fr-seat-h" width={420} className="mte-menu-sheet fr-seat-sheet" onClose={onClose}>
      {seats.length > 0 && (
        <ul className="fr-ng-list">
          {seats.map((s) => (
            <li key={s.id} className="fr-ng-row">
              <SeatFace name={s.name} size="s" />
              <span className="fr-ng-row-n">{s.name}</span>
              <Pressable className="fr-ng-x" haptic="tick" aria-label={t('ng.removeName', { name: s.name })} onClick={() => remove(s)}>
                <HouseIcon.close size={16} />
              </Pressable>
            </li>
          ))}
        </ul>
      )}
      <form className="fr-ng-add" onSubmit={add} noValidate>
        <label className="sr-only" htmlFor="fr-seat-in">{t('ng.addNameField')}</label>
        <input id="fr-seat-in" type="text" maxLength={40} value={name} autoComplete="off" placeholder={t('ng.addNameField')}
          onChange={(e) => setName(e.target.value)} />
        <Pressable className="fr-ng-plus" haptic="tick" aria-label={t('ng.addName')} onClick={add} aria-disabled={!cleanSeatName(name) ? 'true' : undefined}>
          <HouseIcon.plus size={20} />
        </Pressable>
      </form>
      {fail && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
      <Button variant="primary" go block haptic="tick" onClick={onClose}>{t('ng.done')}</Button>
    </SheetShell>
  );
}

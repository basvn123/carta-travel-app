import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { useTogether, togetherActions } from '../useTogether.js';
import { cleanSeatName } from '../../auth/groupSeats.js';
import { nameOf } from '../parts.jsx';
import { Face } from './Face.jsx';
import { SeatFace } from './Seats.jsx';
import { SubHead } from './SubHead.jsx';

/**
 * The one "new" screen in Friends (K1, owner 2026-12-09/10, comp round 2,
 * frame 4): the name in a cream pill, then one list of who is coming: you,
 * your friends to tick, and names of people not on Viantra yet (named
 * seats, migration 083, "a bit like Tricount"), added in the field under
 * the list. One go pill. A name for the group is all it needs; the link
 * for the named people is shared from the group afterwards.
 *
 * The id is made here and the row goes in without a read-back (the read
 * rule cannot see a row inside its own insert: the 42501 of 2026-12-09).
 * An error is a notice over the go pill with Retry.
 *
 * kind 'circle' (a group) or 'gtrip' (a group trip, with its four steps).
 */
export function NewGroupForm({ kind, title, goLabel, headRef, onBack, onCreated, route = null, preselect = [] }) {
  const { t } = useI18n();
  const s = useTogether();
  const friends = s.links.filter((l) => l.kind === 'friend');
  const [name, setName] = useState('');
  // Round 5, lane P: a friend's "Plan samen een reis" arrives with that friend ticked.
  const [picked, setPicked] = useState(() => new Set(preselect.filter((id) => friends.some((l) => l.userId === id))));
  const [seats, setSeats] = useState([]);
  const [extra, setExtra] = useState('');
  const [ids] = useState(() => ({ id: crypto.randomUUID(), token: crypto.randomUUID() }));
  const done = useRef({ made: false, invited: new Set(), seats: 0 });
  const [made, setMade] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(false);
  const nameRef = useRef(null);
  const extraRef = useRef(null);

  const clean = name.trim();
  const toggle = (id) => setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const addSeat = () => {
    const n = cleanSeatName(extra);
    if (!n) { extraRef.current?.focus(); return; }
    setSeats((cur) => [...cur, { key: `${Date.now()}-${cur.length}`, name: n }]);
    setExtra('');
    extraRef.current?.focus();
  };
  const dropSeat = (key) => setSeats((cur) => cur.filter((x) => x.key !== key));

  // Each part is done once, so Retry goes on where a fault stopped it.
  const go = async (e) => {
    e?.preventDefault();
    if (busy) return;
    if (!clean) { nameRef.current?.focus(); return; }
    setBusy(true); setFail(false);
    const d = done.current;
    try {
      if (!d.made) {
        const first = [...picked];
        await (kind === 'gtrip' ? togetherActions.createGroup : togetherActions.createCircle)(clean, first, ids);
        d.made = true;
        setMade(true);
        first.forEach((f) => d.invited.add(f));
      }
      const more = [...picked].filter((f) => !d.invited.has(f));
      if (more.length) {
        await (kind === 'gtrip' ? togetherActions.inviteToGroup : togetherActions.inviteToCircle)(ids.id, more);
        more.forEach((f) => d.invited.add(f));
      }
      const newSeats = seats.slice(d.seats).map((x) => x.name);
      if (newSeats.length) {
        await togetherActions.addSeats(kind, ids.id, newSeats);
        d.seats = seats.length;
      }
      onCreated(ids.id);
    } catch {
      setFail(true);
    }
    setBusy(false);
  };

  return (
    <div className={`tg-page vr-page fr-page fr-sub-page fr-circle fr-ng is-${kind}`}>
      <div className="vr-wash" aria-hidden="true" />
      <SubHead headRef={headRef} title={title} center onBack={onBack} />
      {route}
      <form className="fr-ng-form" onSubmit={go} noValidate>
        <label className="fr-ng-field">
          <span className="sr-only">{t('tg.groupName')}</span>
          <input ref={nameRef} type="text" maxLength={kind === 'gtrip' ? 80 : 40} value={name} readOnly={made}
            placeholder={t('vr.circleName')} onChange={(e) => setName(e.target.value)} />
        </label>

        <fieldset className="fr-ng-who">
          <legend className="fr-ng-h">{t('ng.who')}</legend>
          <ul className="fr-ng-list">
            <li className="fr-ng-row is-me">
              <Face id={s.userId} me={s.userId} name={nameOf(s.me) || t('tg.you')} emoji={s.me?.avatarEmoji} size="s" />
              <span className="fr-ng-row-n">{t('tg.you')}</span>
            </li>
            {friends.map((l) => {
              const on = picked.has(l.userId);
              return (
                <li key={l.userId}>
                  <Pressable className="fr-ng-row is-pick" haptic="tick" aria-pressed={on} onClick={() => toggle(l.userId)}>
                    <Face id={l.userId} me={s.userId} name={nameOf(l)} emoji={l.avatarEmoji} size="s" />
                    <span className="fr-ng-row-n">{nameOf(l)}</span>
                    <span className={`fr-ng-tick${on ? ' is-on' : ''}`} aria-hidden="true">{on && <HouseIcon.check size={14} />}</span>
                  </Pressable>
                </li>
              );
            })}
            {seats.map((x) => (
              <li key={x.key} className="fr-ng-row is-seat">
                <SeatFace name={x.name} size="s" />
                <span className="fr-ng-row-n">{x.name}</span>
                <span className="fr-ng-chip">{t('ng.viaLink')}</span>
                <Pressable className="fr-ng-x" haptic="tick" aria-label={t('ng.removeName', { name: x.name })} onClick={() => dropSeat(x.key)}>
                  <HouseIcon.close size={16} />
                </Pressable>
              </li>
            ))}
          </ul>
          <div className="fr-ng-add">
            <label className="sr-only" htmlFor={`fr-ng-extra-${kind}`}>{t('ng.addNameField')}</label>
            <input id={`fr-ng-extra-${kind}`} ref={extraRef} type="text" maxLength={40} value={extra} autoComplete="off"
              placeholder={t('ng.addNameField')} onChange={(e) => setExtra(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSeat(); } }} />
            <Pressable className="fr-ng-plus" haptic="tick" aria-label={t('ng.addName')} onClick={addSeat}
              aria-disabled={!cleanSeatName(extra) ? 'true' : undefined}>
              <HouseIcon.plus size={20} />
            </Pressable>
          </div>
        </fieldset>

        <div className="fr-circle-foot fr-ng-foot">
          {fail && (
            <div className="dark-line fr-ng-notice" role="alert">
              <span className="dark-line-text">{t('ng.failed')}</span>
              <Pressable className="dark-line-undo" haptic="tick" onClick={() => go()}>{t('ng.retry')}</Pressable>
            </div>
          )}
          <Button type="submit" variant="primary" go block haptic="confirm" loading={busy}
            aria-disabled={!clean ? 'true' : undefined}>
            {goLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** A group trip's four steps, as the route line over its new screen. */
export function TripSteps() {
  const { t } = useI18n();
  const steps = [
    { key: 'when', icon: HouseIcon.calendar, label: t('tg.when') },
    { key: 'where', icon: HouseIcon.pin, label: t('ng.routeWhere') },
    { key: 'budget', icon: HouseIcon.euro, label: t('ng.routeBudget') },
    { key: 'book', icon: HouseIcon.check, label: t('ng.routeBook') },
  ];
  return (
    <ol className="fr-ng-steps">
      {steps.map(({ key, icon: Icon, label }, i) => (
        <li key={key} className={i === 0 ? 'is-first' : undefined}>
          <span className="fr-ng-step-i" aria-hidden="true"><Icon size={20} /></span>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}

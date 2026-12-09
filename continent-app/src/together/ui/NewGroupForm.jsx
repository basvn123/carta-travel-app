import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { useTogether, togetherActions } from '../useTogether.js';
import { groupLink } from '../../auth/groupLinks.js';
import { nameOf, firstName } from '../parts.jsx';
import { Face } from './Face.jsx';
import { SubHead } from './SubHead.jsx';

/**
 * The one shape of every "new" screen in Friends (K1, owner 2026-12-09,
 * comp round 1 C, D and E): the name in a cream pill, "Who's coming" as
 * faces that switch on, a way in for people not on Viantra yet (the
 * group's own link, migration 082), and one go pill. A name is enough to
 * go on. An error is a notice over the go pill with Retry, never a line
 * under it.
 *
 * The id and the link's key are made here, so Share can hand the link to
 * the share sheet in the same tap (a share sheet cannot wait on the
 * network) while the group is made beside it. After that the name is fixed
 * (the tables take no updates) and friends picked later are invited on Go.
 *
 * kind 'circle' (a kring, "New group") or 'gtrip' (a group trip): the trip
 * shows its four steps as a route line and the link as a face in the row.
 */
export function NewGroupForm({ kind, title, goLabel, headRef, onBack, onCreated, onFind, route = null }) {
  const { t } = useI18n();
  const s = useTogether();
  const friends = s.links.filter((l) => l.kind === 'friend');
  const [name, setName] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [ids] = useState(() => ({ id: crypto.randomUUID(), token: crypto.randomUUID() }));
  const [made, setMade] = useState(false);
  const invited = useRef(new Set());
  const making = useRef(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fail, setFail] = useState(null); // the action to retry, or null
  const nameRef = useRef(null);
  useEffect(() => {
    if (!copied) return undefined;
    const id = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(id);
  }, [copied]);

  const clean = name.trim();
  const link = clean ? groupLink(kind === 'gtrip' ? 'gtrip' : 'circle', ids.id, ids.token) : null;
  const toggle = (id) => setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  // Make the group once; a second call waits on the first.
  const make = () => {
    if (made) return Promise.resolve(ids.id);
    if (!making.current) {
      const first = [...picked];
      const create = kind === 'gtrip' ? togetherActions.createGroup : togetherActions.createCircle;
      making.current = create(clean, first, ids)
        .then(() => { first.forEach((f) => invited.current.add(f)); setMade(true); return ids.id; })
        .finally(() => { making.current = null; });
    }
    return making.current;
  };
  const guard = async (fn) => {
    setFail(null);
    try { await fn(); } catch { setFail(() => () => guard(fn)); }
  };

  // Share and Copy hand the link over first, inside the tap, then make.
  const share = () => {
    if (!link) { nameRef.current?.focus(); return; }
    const text = t('ng.shareText', { name: clean });
    if (navigator.share) navigator.share({ title: clean, text, url: link }).catch(() => {});
    else navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {});
    guard(make);
  };
  const copy = () => {
    if (!link) { nameRef.current?.focus(); return; }
    navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {});
    guard(make);
  };
  const go = async (e) => {
    e?.preventDefault();
    if (!clean || busy) { if (!clean) nameRef.current?.focus(); return; }
    setBusy(true);
    await guard(async () => {
      const id = await make();
      const more = [...picked].filter((f) => !invited.current.has(f));
      if (more.length) {
        await (kind === 'gtrip' ? togetherActions.inviteToGroup : togetherActions.inviteToCircle)(id, more);
        more.forEach((f) => invited.current.add(f));
      }
      onCreated(id);
    });
    setBusy(false);
  };

  const shareBtns = (
    <div className="fr-ng-btns">
      <Pressable className="fr-ng-btn is-go" haptic="tick" onClick={share} aria-disabled={!clean ? 'true' : undefined}>
        <HouseIcon.share size={18} />{friends.length ? t('ng.shareLink') : t('sp.wayShare')}
      </Pressable>
      <Pressable className="fr-ng-btn" haptic="tick" onClick={copy} aria-disabled={!clean ? 'true' : undefined}>
        {copied ? <HouseIcon.check size={18} /> : <HouseIcon.copy size={18} />}
        <span role="status">{copied ? t('share.copied') : t('sp.wayCopy')}</span>
      </Pressable>
    </div>
  );

  return (
    <div className={`tg-page vr-page fr-page fr-sub-page fr-circle fr-ng is-${kind}`}>
      <div className="vr-wash" aria-hidden="true" />
      <SubHead headRef={headRef} title={title} center onBack={onBack} />
      {route}
      <form className="fr-ng-form" onSubmit={go} noValidate>
        <label className="fr-ng-field">
          <span className="fr-ng-label">{t('tg.groupName')}</span>
          <input ref={nameRef} type="text" maxLength={kind === 'gtrip' ? 80 : 40} value={name} readOnly={made}
            placeholder={t('vr.circleName')} onChange={(e) => setName(e.target.value)} />
        </label>

        <fieldset className="fr-ng-who">
          <legend className="fr-ng-h">{t('ng.who')}</legend>
          {friends.length > 0 ? (
            <ul className="fr-ng-faces">
              {friends.map((l) => {
                const on = picked.has(l.userId);
                return (
                  <li key={l.userId}>
                    <Pressable className="fr-ng-face" haptic="tick" aria-pressed={on} onClick={() => toggle(l.userId)}>
                      <span className="fr-ng-ring">
                        <Face id={l.userId} me={s.userId} name={nameOf(l)} emoji={l.avatarEmoji} size="m" />
                        {on && <span className="fr-ng-tick" aria-hidden="true"><HouseIcon.check size={12} /></span>}
                      </span>
                      <span className="fr-ng-n">{firstName(nameOf(l))}</span>
                    </Pressable>
                  </li>
                );
              })}
              {kind === 'gtrip' && (
                <li>
                  <Pressable className="fr-ng-face is-link" haptic="tick" onClick={share} aria-disabled={!clean ? 'true' : undefined}>
                    <span className="fr-ng-ring is-dashed"><HouseIcon.share size={22} /></span>
                    <span className="fr-ng-n">{t('ng.linkFace')}</span>
                  </Pressable>
                </li>
              )}
            </ul>
          ) : (
            <div className="fr-ng-solo">
              <span className="fr-ng-seats" aria-hidden="true">
                <span className="fr-ng-seat is-me"><Face id={s.userId} me={s.userId} name={s.me?.displayName || ''} emoji={s.me?.avatarEmoji} size="m" /></span>
                <span className="fr-ng-seat" /><span className="fr-ng-seat" />
                <span className="fr-ng-seat"><HouseIcon.plus size={22} /></span>
              </span>
              <b className="fr-ng-solo-h">{t('ng.sendAll')}</b>
              {shareBtns}
            </div>
          )}
        </fieldset>

        {friends.length > 0 && kind !== 'gtrip' && (
          <section className="fr-ng-out" aria-labelledby="fr-ng-out-h">
            <div className="fr-ng-out-h">
              <span className="fr-ng-out-i" aria-hidden="true"><HouseIcon.share size={20} /></span>
              <b id="fr-ng-out-h">{t('ng.notOn')}</b>
            </div>
            {shareBtns}
          </section>
        )}
        {friends.length === 0 && onFind && (
          <Pressable className="fr-ng-find" haptic="tick" onClick={onFind}>
            <HouseIcon.search size={18} />{t('vr.byHandle')}
          </Pressable>
        )}

        <div className="fr-circle-foot fr-ng-foot">
          {fail && (
            <div className="dark-line fr-ng-notice" role="alert">
              <span className="dark-line-text">{t('ng.failed')}</span>
              <Pressable className="dark-line-undo" haptic="tick" onClick={() => fail()}>{t('ng.retry')}</Pressable>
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

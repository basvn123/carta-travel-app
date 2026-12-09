import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { useTogether, togetherActions } from '../useTogether.js';
import { nameOf, firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { SubHead } from '../ui/SubHead.jsx';
import { useSend } from '../ui/MiniButton.jsx';

/** A new kring (G16; K1, reel tabs v2, checkpoint E: the Add a friend
 *  layout): the name in a cream pill, the friends to ask as faces that
 *  switch on (a tick when in), then Create as the go pill with its states.
 *  Only accepted friends are offered, which is also 078's insert rule. */
export function NewCircle({ onBack, headRef, onCreated }) {
  const { t } = useI18n();
  const s = useTogether();
  const friends = s.links.filter((l) => l.kind === 'friend');
  const [name, setName] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [state, run, reset] = useSend();
  const toggle = (id) => {
    if (state) reset();
    setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  // A name is enough (owner 2026-12-09): friends can be asked later from
  // Who, and someone not on Viantra yet comes in through the invite link.
  const ready = Boolean(name.trim());
  const create = async (e) => {
    e.preventDefault();
    if (!ready || state === 'working') return;
    let id = null;
    if (await run(async () => { id = await togetherActions.createCircle(name.trim(), [...picked]); })) onCreated(id);
  };
  return (
    <div className="tg-page vr-page fr-page fr-sub-page fr-circle fr-newc">
      <div className="vr-wash" aria-hidden="true" />
      <SubHead headRef={headRef} title={t('vr.newCircle')} center onBack={onBack} />
      <form className="fr-newc-form" onSubmit={create} noValidate>
        <div className="fr-field">
          <label className="sr-only" htmlFor="fr-newc-name">{t('vr.circleName')}</label>
          <input id="fr-newc-name" type="text" maxLength={40} value={name} placeholder={t('vr.circleName')}
            onChange={(e) => { setName(e.target.value); if (state) reset(); }} />
        </div>
        <fieldset className="fr-newc-pick">
          <legend className="fr-fsect-h">{t('vr.pickFriends')}</legend>
          <ul className="fr-newc-faces">
            {friends.map((l) => {
              const on = picked.has(l.userId);
              return (
                <li key={l.userId}>
                  <Pressable className="fr-newc-f" haptic="tick" aria-pressed={on} onClick={() => toggle(l.userId)}>
                    <span className="fr-who-face">
                      <Face id={l.userId} me={s.userId} name={nameOf(l)} emoji={l.avatarEmoji} size="m" />
                      {on && <span className="fr-who-mark is-in" aria-hidden="true"><HouseIcon.check size={12} /></span>}
                    </span>
                    <span className="fr-newc-n">{firstName(nameOf(l))}</span>
                  </Pressable>
                </li>
              );
            })}
          </ul>
        </fieldset>
        <div className="fr-circle-foot">
          <Button type="submit" variant="primary" go block haptic="confirm" loading={state === 'working'}
            state={state === 'failed' ? 'failed' : null} aria-disabled={!ready ? 'true' : undefined}>
            {state === 'failed' ? t('fr.tryAgain') : t('tg.create')}
          </Button>
          {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
        </div>
      </form>
    </div>
  );
}

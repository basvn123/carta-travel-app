import React, { useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { useTogether, togetherActions } from './useTogether.js';
import { openVrienden } from './openVrienden.js';
import { MiniButton, useSend } from './ui/MiniButton.jsx';

/**
 * "Stel voor in kring" on a place (G16, build-spec block 6): shown only when
 * you are in a kring. One kring proposes at once; with several, the kringen
 * are offered as buttons. The note after it opens that kring's vote.
 *
 * K1 (reel tabs v2, plan C14): the Friends small button with its states
 * (working, failed with Try again and one line), so a failed proposal no
 * longer passes in silence; the note after it is the done state.
 */
export function ProposeInCircle({ destId }) {
  const { t } = useI18n();
  const s = useTogether();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(null);
  const [pick, setPick] = useState('');
  const [state, run] = useSend();
  const circles = (s.circles || []).filter((c) => c.myStatus === 'joined');
  if (!s.signedIn || s.circlesMissing || !circles.length || !destId) return null;
  const propose = async (c) => {
    setPick(c.id);
    if (await run(() => togetherActions.propose(c.id, destId))) { setDone(c); setOpen(false); }
  };
  const stateOf = (c) => (pick === c.id && state !== 'done' ? state : null);
  return (
    <div className="fr-propose-in">
      {done ? (
        <Pressable className="fr-tl fr-propose-done" haptic="tick" onClick={() => openVrienden('circlevote', done.id)}>
          <HouseIcon.check size={16} />{t('vr.proposed', { name: done.name })}
        </Pressable>
      ) : circles.length === 1 ? (
        <MiniButton quiet state={stateOf(circles[0])} haptic="tick" onClick={() => propose(circles[0])}>
          <HouseIcon.people size={18} />{t('vr.proposeIn')}
        </MiniButton>
      ) : (
        <>
          <MiniButton quiet haptic="tick" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <HouseIcon.people size={18} />{t('vr.proposeIn')}
          </MiniButton>
          {open && (
            <span className="fr-propose-list">
              {circles.map((c) => <MiniButton key={c.id} quiet state={stateOf(c)} haptic="tick" onClick={() => propose(c)}>{c.name}</MiniButton>)}
            </span>
          )}
        </>
      )}
      {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
    </div>
  );
}

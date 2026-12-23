import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { LockIcon } from '../../components/Icons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { circleLink } from '../../auth/circles.js';
import { firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { useSend } from '../ui/MiniButton.jsx';
import { togetherActions } from '../useTogether.js';

/**
 * Who still has to vote (K1, Friends round 4, comp v7 V7Klaar; owner note
 * 62 j: "before Maak de reis a pop-up names who still has to vote"). The
 * faces of the joined members without a vote (votesIn.js), then:
 *
 *   Vraag ze          the share sheet (or the clipboard) with the group's
 *                     link and a line asking them to vote; nothing stored
 *   Stem nu           when you are one of them: Where, to vote
 *   Stemmen sluiten   the owner only: closes voting at once (086,
 *                     circle_close_votes), which opens Klaar
 *
 * Before 086 is live there is no close: the owner waits for the votes.
 */
export function MissingVotesSheet({ c, me, owing, isOwner, canClose, onVote, onClosed, onClose }) {
  const { t } = useI18n();
  const [line, setLine] = useState('');
  const [closeState, runClose] = useSend();
  const people = owing.map((id) => c.members.find((m) => m.userId === id)).filter(Boolean);
  const iOwe = owing.includes(me);
  const ask = async () => {
    const url = circleLink(c.id, c.inviteToken) || '';
    const text = t('f4.askVoteText', { name: c.name });
    try {
      if (navigator.share) { await navigator.share({ title: c.name, text, url }); return; }
      await navigator.clipboard.writeText(`${text} ${url}`.trim());
      setLine(t('share.copied'));
    } catch (err) { if (err?.name !== 'AbortError') setLine(t('share.copyFailed')); }
  };
  const close = () => runClose(async () => {
    await togetherActions.closeCircleVotes(c.id, true);
    await onClosed?.();
  });
  return (
    <SheetShell title={t('f4.missingTitle')} labelId="f4s-missing-h" width={460} className="f4s-missing" onClose={onClose}>
      <ul className="f4s-owe" aria-label={t('f4.missingTitle')}>
        {people.map((m) => (
          <li key={m.userId}>
            <Face id={m.userId} me={me} name={m.name} emoji={m.emoji} size="xl" />
            <b>{m.userId === me ? t('tg.you') : firstName(m.name)}</b>
          </li>
        ))}
      </ul>
      <div className="f4s-owe-acts">
        {iOwe && (
          <Button variant="primary" block haptic="tick" iconStart={<HouseIcon.heartSolid size={20} />} onClick={onVote}>{t('f4.voteNow')}</Button>
        )}
        {people.some((m) => m.userId !== me) && (
          <Button variant={iOwe ? 'secondary' : 'primary'} block haptic="tick" className={iOwe ? 'f4s-soft' : ''}
            iconStart={<HouseIcon.share size={20} />} onClick={ask}>{t('f4.askThem')}</Button>
        )}
        {isOwner && canClose && (
          <Pressable className="f4s-soft-pill" haptic="confirm" aria-busy={closeState === 'working' || undefined}
            disabled={closeState === 'working'} onClick={close}>
            <LockIcon size={20} />{closeState === 'failed' ? t('fr.tryAgain') : t('f4.closeVotes')}
          </Pressable>
        )}
      </div>
      {closeState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
      <p className="f4s-owe-line" role="status">{line}</p>
    </SheetShell>
  );
}

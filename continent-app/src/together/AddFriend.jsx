import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { StrokeText } from '../planner/flow/PlanStage.jsx';
import { findByHandle, normaliseHandle, handleProblem } from '../auth/profiles.js';
import { useTogether, togetherActions } from './useTogether.js';
import { IS_FRIENDS_MOCK, mockFind } from './friendsMock.js';
import { nameOf } from './parts.jsx';
import { Face } from './ui/Face.jsx';
import { useSend } from './ui/MiniButton.jsx';
import { SeeCard } from './Privacy.jsx';
import { InviteSheet } from './Invite.jsx';

/**
 * Add a friend (T928, T932; K1 reel tabs v2, checkpoint E,
 * `friends-add-friend.png`): the exact handle in one pill with Find as its
 * terracotta disc, the profile it found large in a ring, what they will see
 * of you as four pictures ("Change what friends see" opens You), and Send
 * request as the go pill with working, done and failed. "Share my link
 * instead" opens the Invite sheet (copy, share, the QR; plan P41). There is
 * no search of people and no suggestion: the lookup answers about one exact
 * handle, and "no such handle" reads the same as "that is you".
 */
export function AddFriend({ headRef, onBack, onOpenMe, pendingHandle, favorites, destinations }) {
  const { t } = useI18n();
  const s = useTogether();
  const [query, setQuery] = useState(pendingHandle || '');
  const [found, setFound] = useState(null);
  // A friend link looks its handle up at once: busy from the first paint, so
  // the found person's place is held and nothing below jumps (CLS).
  const [busy, setBusy] = useState(Boolean(pendingHandle));
  const [error, setError] = useState('');
  const [sendState, runSend, resetSend] = useSend();
  const [sendFail, setSendFail] = useState('');
  const [share, setShare] = useState(false);
  const fieldRef = useRef(null);
  const myHandle = s.me?.handle || '';

  const lookup = async (wanted) => {
    setError(''); setSendFail(''); setFound(null); resetSend();
    const problem = handleProblem(wanted);
    if (problem) { setError(t(problem)); return; }
    if (s.links.some((l) => l.handle === wanted)) { setError(t('friends.errAlready')); return; }
    setBusy(true);
    try {
      const hit = IS_FRIENDS_MOCK ? mockFind(wanted) : await findByHandle(wanted);
      if (!hit || hit.userId === s.userId) setError(t('friends.errNoOne'));
      else setFound(hit);
    } catch {
      setError(t('friends.unavailable'));
    } finally {
      setBusy(false);
    }
  };

  // An invite link lands here with the handle already looked up.
  useEffect(() => {
    if (pendingHandle && pendingHandle !== myHandle) lookup(normaliseHandle(pendingHandle));
    else setBusy(false);
  },[pendingHandle, myHandle]); // eslint-disable-line react-hooks/exhaustive-deps -- once per link

  const send = async () => {
    if (!found || sendState === 'working' || sendState === 'done') return;
    setSendFail('');
    let code = '';
    const ok = await runSend(() => togetherActions.ask(found.userId, found).catch((err) => { code = err?.code || ''; throw err; }));
    if (!ok) setSendFail(t(code === 'ALREADY_LINKED' ? 'friends.errAlready' : 'fr.failLine'));
  };

  const first = String(nameOf(found) || '').split(' ')[0];
  return (
    <div className="tg-page vr-page fr-page fr-sub-page fr-add">
      <div className="vr-wash" aria-hidden="true" />
      <div className="fr-sub">
        <Pressable className="fr-disc fr-back" haptic="tick" aria-label={t('tg.title')} onClick={onBack}>
          <HouseIcon.back size={20} />
        </Pressable>
      </div>
      <h1 className="mte-title fr-add-h" ref={headRef} tabIndex={-1} data-focus-quiet=""><StrokeText text={t('friends.addTitle')} /></h1>
      <form className="fr-add-form" onSubmit={(e) => { e.preventDefault(); lookup(normaliseHandle(query)); }}>
        <div className="fr-field">
          <label className="sr-only" htmlFor="tg-handle">{t('tg.handle')}</label>
          <span className="fr-field-at" aria-hidden="true">@</span>
          <input
            id="tg-handle"
            ref={fieldRef}
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
            value={query}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'fr-add-err' : undefined}
            onChange={(e) => { setQuery(normaliseHandle(e.target.value)); setFound(null); setError(''); resetSend(); }}
          />
          <Button type="submit" variant="primary" className="frn-look fr-find" loading={busy} disabled={!query} haptic="tick" aria-label={t('tg.find')}>
            <HouseIcon.search size={20} />
          </Button>
        </div>
        {error && <p className="fr-line-fail" id="fr-add-err" role="alert">{error}</p>}
      </form>
      {!found && busy && (
        <div className="fr-found is-wait" aria-hidden="true">
          <span className="fr-found-ring"><Face state="open" size="xl" /></span>
          <b>&nbsp;</b>
          <span>&nbsp;</span>
        </div>
      )}
      {found && (
        <div className="fr-found">
          <span className="fr-found-ring"><Face id={found.userId} name={nameOf(found)} emoji={found.avatarEmoji} size="xl" /></span>
          <b>{nameOf(found)}</b>
          <span>@{found.handle}</span>
        </div>
      )}
      <SeeCard title={found ? t('fr.seeOfYou', { name: first }) : t('fr.seeHow')} titleId="fr-add-see-h"
        favorites={favorites} destinations={destinations} />
      <Pressable className="fr-tl" haptic="tick" onClick={onOpenMe}>{t('fr.changeSee')}</Pressable>
      <div className="fr-add-foot">
        {found && (
          <>
            <Button variant="primary" go block className="fr-send" haptic="confirm" loading={sendState === 'working'} state={sendState}
              onClick={send}>
              {sendState === 'done' ? t('fr.sentTo', { name: first }) : sendState === 'failed' ? t('fr.tryAgain') : t('tg.sendRequest')}
            </Button>
            {sendState === 'done' && <p className="fr-add-note" role="status">{t('tg.requestSentNotice')}</p>}
            {sendFail && <p className="fr-line-fail" role="alert">{sendFail}</p>}
          </>
        )}
        {myHandle && (
          <Pressable className="fr-quiet-btn" haptic="tick" aria-haspopup="dialog" aria-expanded={share} onClick={() => setShare(true)}>
            {t('fr.shareInstead')}
          </Pressable>
        )}
      </div>
      {share && (
        <InviteSheet onClose={() => setShare(false)} onFind={() => { setShare(false); fieldRef.current?.focus?.(); }} />
      )}
    </div>
  );
}

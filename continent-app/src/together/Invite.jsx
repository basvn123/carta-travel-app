import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { SheetShell } from '../browse/SheetShell.jsx';
import { buildFriendInviteUrl } from '../auth/friends.js';
import { useTogether } from './useTogether.js';
import { QrCode } from './Privacy.jsx';
import { nameOf } from './parts.jsx';
import { Face } from './ui/Face.jsx';
import { useMedia } from '../browse/settings/settingsBits.jsx';

/**
 * Inviting a friend (G16, decision 0017; K1 reel tabs v2, checkpoint E,
 * `friends-invite.png`). The link is the existing `#friend=<handle>`;
 * nothing new is stored.
 *
 *   InviteButton   "Invite a friend", the head's cream plate. It opens the
 *                  Invite sheet on a phone and the same panel under the
 *                  button from the sheet frame's wide width (SheetShell's
 *                  anchor): the QR code at once with your face in it, "Share
 *                  my link" as the go pill, "Copy link" and "Find by
 *                  username" as two cream pills. No handle yet: straight to
 *                  Add. Escape, the cross and a tap outside close it; focus
 *                  goes back to the button.
 *   GuestInvite    signed out with a friend link: "@bas invites you" and the
 *                  three steps. The handle is held through the sign-in round
 *                  trip (holdFriendHandle in friends.js); after it the request
 *                  is one tap on the Add screen, and nothing is sent on
 *                  anybody's behalf. No name is looked up for a signed-out
 *                  visitor (RLS keeps profiles private).
 */

/** Copy and share for your own link, with a polite "Copied". */
function useLinkActions() {
  const { t } = useI18n();
  const s = useTogether();
  const handle = s.me?.handle || '';
  const link = handle ? buildFriendInviteUrl(handle) : null;
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const id = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(id);
  }, [copied]);
  const copy = async () => {
    setFailed(false);
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setFailed(true); }
  };
  // Share: the system share sheet, else the text and link copied (as the
  // old share card on Add did; Add now opens this sheet).
  // The message is personal and names no username (owner note 56, round 3):
  // "Word mijn vriend op Viantra en laten we samen Europa verkennen."
  const share = async () => {
    const text = t('f3.inviteText');
    setFailed(false);
    try {
      if (navigator.share) { await navigator.share({ title: 'Viantra', text, url: link }); return; }
      await navigator.clipboard.writeText(`${text} ${link}`);
      setCopied(true);
    } catch (err) {
      if (err?.name !== 'AbortError') setFailed(true);
    }
  };
  return { handle, link, copied, failed, copy, share };
}

export function InviteSheet({ anchorRef, onClose, onFind }) {
  const { t } = useI18n();
  const s = useTogether();
  const a = useLinkActions();
  return (
    <SheetShell title={t('vr.inviteTitle')} onClose={onClose} labelId="fr-inv-h" anchorRef={anchorRef} width={400} className="mte-menu-sheet fr-inv">
      <div className="fr-inv-qr">
        <QrCode url={a.link} label={t('tg.qrLabel')} />
        <Face id={s.userId} me={s.userId} name={nameOf(s.me) || a.handle} emoji={s.me?.avatarEmoji} size="s" className="fr-inv-face" />
      </div>
      <Button variant="primary" go block iconEnd={<HouseIcon.send size={22} />} haptic="confirm" onClick={a.share}>{t('fr.shareLink')}</Button>
      <div className="fr-inv-row">
        <Pressable className="fr-inv-pill" haptic="tick" onClick={a.copy}>
          {a.copied ? <HouseIcon.check size={18} /> : <HouseIcon.copy size={18} />}<span>{a.copied ? t('share.copied') : t('tg.copyLink')}</span>
        </Pressable>
        <Pressable className="fr-inv-pill" haptic="tick" onClick={onFind}>
          <HouseIcon.search size={18} /><span>{t('vr.byHandle')}</span>
        </Pressable>
      </div>
      <span className="sr-only" role="status" aria-live="polite">{a.copied ? t('share.copied') : ''}</span>
      {a.failed && <p className="fr-inv-fail" role="alert">{t('share.copyFailed')}</p>}
    </SheetShell>
  );
}

/** The head's "Invite a friend" and what it opens. `open` may be held by the
 *  page (the `invite` address and the empty state's pill open it). */
export function InviteButton({ open, onOpen, onClose, onFind }) {
  const { t } = useI18n();
  const s = useTogether();
  const ref = useRef(null);
  const has = Boolean(s.me?.handle);
  // A panel under the button from 1024 px (friends-desktop.png's two panes);
  // a tablet is the phone's column, so it keeps the sheet.
  const wide = useMedia('(min-width: 1024px)');
  const close = () => { onClose(); ref.current?.focus?.(); };
  return (
    <span className="vr-invite">
      <Pressable ref={ref} className="mte-plate vr-invite-btn" haptic="tick" onClick={has ? (open ? onClose : onOpen) : onFind}
        {...(has ? { 'aria-haspopup': 'dialog', 'aria-expanded': open } : {})}>
        <HouseIcon.invite size={20} />
        <span>{t('fr.inviteFriend')}</span>
      </Pressable>
      {has && open && <InviteSheet anchorRef={wide ? ref : null} onClose={close} onFind={onFind} />}
    </span>
  );
}

/** Signed out, opened from a friend's link: "@bas invites you" and the three
 *  steps, the first done (the link is kept). */
export function GuestInvite({ handle }) {
  const { t } = useI18n();
  return (
    <section className="fr-guest" aria-labelledby="fr-guest-h">
      <h2 className="fr-guest-h" id="fr-guest-h">{t('vr.guestTitle', { handle })}</h2>
      <ol className="fr-guest-steps" aria-label={t('vr.guestSteps')}>
        <li className="is-done"><span className="fr-guest-n" aria-hidden="true"><HouseIcon.check size={16} /></span>{t('vr.guestStep1')}</li>
        <li><span className="fr-guest-n num" aria-hidden="true">2</span>{t('vr.guestStep2')}</li>
        <li><span className="fr-guest-n num" aria-hidden="true">3</span>{t('vr.guestStep3')}</li>
      </ol>
    </section>
  );
}

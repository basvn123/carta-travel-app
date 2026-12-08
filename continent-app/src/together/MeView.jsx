import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Pressable } from '../components/ui/Pressable.jsx';
import { PlusIcon, LinkIcon, BoltIcon } from '../components/Icons.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { SheetShell } from '../browse/SheetShell.jsx';
import { BADGES, fetchAchievements } from '../auth/achievements.js';
import { useTogether } from './useTogether.js';
import { FriendsSee, PayLink, SeeCard } from './Privacy.jsx';
import { nameOf, dateLocale } from './parts.jsx';
import { Face } from './ui/Face.jsx';
import { SubHead } from './ui/SubHead.jsx';

/**
 * You (G16, decision 0017; K1 reel tabs v2, checkpoint E, `friends-you.png`):
 * you as friends see you. Your face, name and handle; "How friends see you"
 * as four pictures; the same four switches (friendVisibility.js) on rows
 * with their marks, and "Your trips, trip by trip" opening My trips; your
 * payment link with Save; and the row "Milestones" (the count earned) that
 * opens the five rings in a sheet (plan P43; owner 2026-11-23: milestones on
 * You). An earned ring is a solid umber disc with a paper icon, a locked one
 * a hairline ring. Tapping one says how it is earned, or when it was.
 */
const ICONS = {
  icebreaker: PlusIcon,
  well_connected: HouseIcon.people,
  copilot: HouseIcon.route,
  local_guide: LinkIcon,
  catalyst: BoltIcon,
};
const R = 26;
const C = 2 * Math.PI * R;

const reached = (b, earned, friendCount) => earned.get(b.id) || (b.target && friendCount >= b.target ? 'reached' : null);

function Rings({ earned, friendCount }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState('');
  const picked = BADGES.find((b) => b.id === open);
  const when = (iso) => {
    try { return new Intl.DateTimeFormat(dateLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)); } catch { return ''; }
  };
  return (
    <>
      <div className="vr-stamps">
        {BADGES.map((b) => {
          const Icon = ICONS[b.id];
          // A counted milestone whose count is complete is earned, even
          // before the ledger's trigger has written it (judge 3 fix 5).
          const at = reached(b, earned, friendCount);
          const frac = at ? 1 : b.target ? Math.min(friendCount, b.target) / b.target : 0;
          const name = t(b.nameKey);
          const state = at ? t('vr.earned') : b.target ? t('vr.ofN', { i: Math.min(friendCount, b.target), n: b.target }) : t('vr.locked');
          return (
            <Pressable key={b.id} type="button" className={`vr-stamp${at ? ' is-got' : ''}`} aria-expanded={open === b.id}
              onClick={() => setOpen(open === b.id ? '' : b.id)}>
              <svg viewBox="0 0 60 60" aria-hidden="true">
                <circle className="vr-stamp-track" cx="30" cy="30" r={R} />
                {!at && frac > 0 && (
                  <circle className="vr-stamp-fill" cx="30" cy="30" r={R} strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 30 30)" />
                )}
              </svg>
              <span className="vr-stamp-ic" aria-hidden="true"><Icon size={22} /></span>
              <span className="vr-stamp-n">{name}</span>
              {!at && b.target ? <span className="vr-stamp-p num">{state}</span> : <span className="sr-only">{state}</span>}
            </Pressable>
          );
        })}
      </div>
      {picked && (
        <p className="vr-stamp-how" role="status">
          {earned.get(picked.id) ? `${t('friends.badgeEarned')} ${when(earned.get(picked.id))}` : picked.target && friendCount >= picked.target ? t('vr.earned') : t(picked.howKey)}
        </p>
      )}
    </>
  );
}

/** The row "Milestones, n of 5" and its sheet with the five rings. */
function Milestones({ userId, friendCount }) {
  const { t } = useI18n();
  const [earned, setEarned] = useState(null);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    fetchAchievements(userId).then((m) => { if (live) setEarned(m); });
    return () => { live = false; };
  }, [userId, friendCount]);
  // An unreadable ledger hides the row: "nothing earned" would be a lie.
  if (!earned) return null;
  const got = BADGES.filter((b) => reached(b, earned, friendCount)).length;
  const close = () => { setOpen(false); ref.current?.focus?.(); };
  return (
    <>
      <Pressable ref={ref} className="fr-door fr-door-btn" haptic="tick" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <i className="fr-door-i" aria-hidden="true"><HouseIcon.medal size={20} /></i>
        <span className="fr-door-tx">{t('friends.badgesTitle')}<small className="num">{t('vr.ofN', { i: got, n: BADGES.length })}</small></span>
        <span className="fr-door-end" aria-hidden="true"><span>{t('fr.seeThem')}</span><HouseIcon.next size={16} /></span>
      </Pressable>
      {open && (
        <SheetShell title={t('friends.badgesTitle')} onClose={close} labelId="fr-ms-h" width={440} className="mte-menu-sheet fr-ms">
          <Rings earned={earned} friendCount={friendCount} />
        </SheetShell>
      )}
    </>
  );
}

export function MeView({ headRef, onBack, onOpenSaved, favorites, destinations }) {
  const { t } = useI18n();
  const s = useTogether();
  const name = nameOf(s.me) || t('vr.you');
  const friends = s.links.filter((l) => l.kind === 'friend').length;
  return (
    <div className="tg-page vr-page fr-page fr-sub-page fr-you">
      <div className="vr-wash" aria-hidden="true" />
      <SubHead headRef={headRef} title={t('vr.you')} onBack={onBack} center />
      <div className="fr-you-top">
        <Face id={s.userId} me={s.userId} name={name} emoji={s.me?.avatarEmoji} size="l" />
        <span className="fr-you-tx">
          <b>{name}</b>
          {s.me?.handle && <small>@{s.me.handle}</small>}
        </span>
      </div>
      <SeeCard title={t('fr.seeHow')} titleId="fr-see-h" favorites={favorites} destinations={destinations} />
      <FriendsSee onOpenSaved={onOpenSaved} />
      <PayLink />
      <Milestones userId={s.userId} friendCount={friends} />
    </div>
  );
}

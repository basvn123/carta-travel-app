import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LinkIcon, TrashIcon, LockIcon } from '../components/Icons.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { useI18n } from '../i18n/index.jsx';
import { Button, IconButton, Segmented } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { SheetShell } from '../browse/SheetShell.jsx';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import {
  fetchTripShares, createTripShare, revokeTripShare, buildShareUrl,
  SHARE_DURATIONS, DEFAULT_SHARE_DAYS, daysLeft,
} from './tripShares.js';
import { setTripVisibility, fetchFriendLinks } from './friends.js';
import {
  listTripCoplanners, inviteCoplanner, removeCoplanner,
  listCoplanLinks, createCoplanLink, revokeCoplanLink, coplanLinkUrl,
} from './coplanners.js';

/**
 * TripSharePanel, Delen: one trip and other people, as its own full-screen
 * page on the sand (K1 Reizen round 3, owner V6 and W4, comp v8 R8Delen).
 *
 * The page holds two things: Samen plannen (the friends as faces, a tap
 * asks one, and the people already on the trip, a tap offers to take them
 * off) with the one pill "Stuur een uitnodiging", and the lock line that
 * says what never travels with a link. The pill opens one small sand sheet:
 * Meeplannen | Alleen kijken; for Alleen kijken the scope (Waar en wanneer |
 * De hele reis) and the lifetime as a quiet pill; then "Deel de link"
 * (the phone's share sheet where there is one, else a copy and Gekopieerd).
 *
 * What a link never carries (the expense ledger, booking references, notes)
 * lives in one SQL function (migration 009). A co-planner edits the route and
 * the dates; the owner's day plans, expenses and bookings stay the owner's
 * (migration 020). Invite links need migration 052; without it the
 * Meeplannen way hides itself.
 */

// The owner took the live view-links list ("2 links werken nog", copy and
// withdraw each) and the visibility choice (only me, friends, the public
// guides) out of view for now (W4). Their code stays below; set true to
// bring both back at the foot of the page.
const SHOW_LINK_ADMIN = false;

const VIS_OPTS = [
  { key: 'private', labelKey: 'share.visPrivate', subKey: 'share.visPrivateSub' },
  { key: 'friends', labelKey: 'share.visFriends', subKey: 'share.visFriendsSub' },
  { key: 'public', labelKey: 'guides.publish', subKey: 'guides.publishSub' },
];

/** Copies a URL, or hands it to the phone's own share sheet when there is one. */
async function handOver(url, title) {
  if (typeof navigator !== 'undefined' && navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
    try { await navigator.share({ url, title }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}

/** An inline "are you sure" with the safe answer focused; Escape keeps. */
function AskInline({ text, sub, keepLabel, goLabel, goVariant = 'danger', onKeep, onGo, label }) {
  const keepRef = useRef(null);
  useEffect(() => { keepRef.current?.focus(); }, []);
  return (
    <div
      className="tshare-ask"
      role="group"
      aria-label={label}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onKeep(); } }}
    >
      <p className="tshare-ask-text">{text}</p>
      {sub && <p className="tshare-sub">{sub}</p>}
      <div className="tshare-ask-row">
        <Button ref={keepRef} size="sm" className="tshare-pill" onClick={onKeep}>{keepLabel}</Button>
        <Button size="sm" variant={goVariant} className="tshare-go" onClick={onGo}>{goLabel}</Button>
      </div>
    </div>
  );
}

const nameOf = (p) => p.displayName || (p.handle ? `@${p.handle}` : '');
// Under a face only the first name fits (the full name is the button's label).
const firstName = (p) => (p.displayName ? p.displayName.split(/\s+/)[0] : nameOf(p));
const initial = (p) => (p.avatarEmoji || nameOf(p).replace(/^@/, '').charAt(0).toUpperCase() || '?');

export function TripSharePanel({
  userId, tripPlanId, visibility = 'private', onVisibility, canInvite = true, title = '', onClose,
}) {
  const { t, lang } = useI18n();
  const pageRef = useRef(null);
  const backRef = useRef(null);
  useFocusTrap(pageRef, onClose, { initialFocusRef: backRef });

  // Samen plannen: who is on the trip, the friends who could be, the invite links.
  const [people, setPeople] = useState([]);
  const [friends, setFriends] = useState([]);
  const [invites, setInvites] = useState({ links: [], missing: false });
  const [asking, setAsking] = useState('');
  const [dropAsk, setDropAsk] = useState('');
  // Alleen kijken: the view links.
  const [scope, setScope] = useState('itinerary');
  // Thirty days by default rather than forever: a link handed out for one
  // conversation should not outlive it, and nobody comes back to tidy up.
  const [days, setDays] = useState(DEFAULT_SHARE_DAYS);
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [vis, setVis] = useState(visibility);
  const [askPublic, setAskPublic] = useState(false);
  const [askRevoke, setAskRevoke] = useState('');
  // The invite sheet.
  const [sheet, setSheet] = useState(false);
  const [way, setWay] = useState('plan');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const reload = () => listTripCoplanners(tripPlanId).then(setPeople).catch(() => {});
  useEffect(() => {
    let live = true;
    if (canInvite) {
      listTripCoplanners(tripPlanId).then((rows) => { if (live) setPeople(rows); }).catch(() => {});
      listCoplanLinks(tripPlanId).then((r) => { if (live) setInvites(r); }).catch(() => {});
      fetchFriendLinks(userId)
        .then((rows) => { if (live) setFriends(rows.filter((l) => l.kind === 'friend')); })
        .catch(() => {});
    }
    setLoading(true);
    fetchTripShares(tripPlanId)
      .then((rows) => { if (live) setLinks(rows); })
      .catch(() => { if (live) setError(t('share.unavailable')); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [tripPlanId, userId, canInvite, t]);

  // "Copied" is a confirmation, not a state: two seconds, then the label again.
  useEffect(() => {
    if (!copied) return undefined;
    const id = setTimeout(() => setCopied(''), 2000);
    return () => clearTimeout(id);
  }, [copied]);
  useEffect(() => {
    if (!note) return undefined;
    const id = setTimeout(() => setNote(''), 4000);
    return () => clearTimeout(id);
  }, [note]);

  const planWay = canInvite && !invites.missing;
  const chosen = planWay ? way : 'view';
  const onTrip = new Set(people.map((p) => p.userId));
  const canAsk = friends.filter((f) => !onTrip.has(f.userId));

  const askFriend = async (id) => {
    setAsking(id);
    setError('');
    try { await inviteCoplanner(tripPlanId, userId, id); await reload(); } catch (err) {
      setError(t(err?.code === 'ALREADY_ON_TRIP' ? 'coplan.errAlready' : 'coplan.failed'));
    } finally { setAsking(''); }
  };
  const drop = async (who) => {
    setDropAsk('');
    setError('');
    try { await removeCoplanner(tripPlanId, who); await reload(); } catch { setError(t('coplan.failed')); }
  };

  const inviteByLink = async () => {
    // One live link per trip: sharing again hands over the same link rather
    // than minting another until the cap refuses.
    let token = invites.links[0]?.token || '';
    if (!token) {
      const made = await createCoplanLink(tripPlanId);
      if (made.missing) { setInvites({ links: [], missing: true }); return; }
      token = made.token;
    }
    const how = await handOver(coplanLinkUrl(token), title || t('saved.fallbackTrip'));
    if (how === 'copied') { setCopied('plan'); setNote(t('coplan.linkCopied')); }
    if (how === 'shared') setNote(t('coplan.linkShared'));
    listCoplanLinks(tripPlanId).then(setInvites).catch(() => {});
  };
  const copyView = async (token) => {
    const url = buildShareUrl(token);
    if (!url) return;
    try {
      const how = await handOver(url, title || t('saved.fallbackTrip'));
      if (how !== 'cancelled') setCopied(token);
    } catch { setError(t('share.copyFailed')); }
  };
  const makeView = async () => {
    // Every share link is free (T488-b): it is how the next traveller hears
    // about Viantra, and planning together is planning.
    const row = await createTripShare(userId, tripPlanId, scope, days);
    setLinks((cur) => [row, ...cur]);
    const how = await handOver(buildShareUrl(row.token), title || t('saved.fallbackTrip'));
    if (how !== 'cancelled') setCopied('view');
  };
  const shareLink = async () => {
    setBusy(true);
    setError('');
    try { await (chosen === 'plan' ? inviteByLink() : makeView()); } catch (err) {
      setError(chosen === 'plan'
        ? t(err?.code === 'TOO_MANY_LINKS' ? 'coplan.tooManyLinks' : 'coplan.failed')
        : t('share.createFailed'));
    } finally { setBusy(false); }
  };
  const stopInvites = async () => {
    setError('');
    try {
      await Promise.all(invites.links.map((l) => revokeCoplanLink(l.token)));
      setInvites({ links: [], missing: false });
    } catch { setError(t('coplan.failed')); }
  };
  // The lifetime pill steps through the choices (30 days, 7 days, ..., no end).
  const nextDays = () => {
    const i = SHARE_DURATIONS.indexOf(days);
    setDays(SHARE_DURATIONS[(i + 1) % SHARE_DURATIONS.length]);
  };

  const withdraw = async (token) => {
    setAskRevoke('');
    setError('');
    try { await revokeTripShare(token); setLinks((cur) => cur.filter((l) => l.token !== token)); } catch { setError(t('share.revokeFailed')); }
  };
  const pickVisibility = async (next, confirmed = false) => {
    if (next === vis) return;
    if (next === 'public' && !confirmed) { setAskPublic(true); return; }
    setAskPublic(false);
    const before = vis;
    setVis(next); // optimistic: the control must not lag the tap
    setError('');
    try {
      await setTripVisibility(tripPlanId, next);
      onVisibility?.(tripPlanId, next);
    } catch (e) {
      setVis(before);
      // Migration 051's publish gate raises with a stable hint: a guide
      // taken down and not yet reversed, or an account with no profile.
      setError(e?.hint === 'moderation_locked' ? t('share.visLocked')
        : e?.hint === 'profile_required' ? t('share.visNoProfile')
          : t('share.visFailed'));
    }
  };
  const fmtDate = (iso) => {
    try { return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)); } catch { return ''; }
  };

  const goLabel = copied === chosen ? t('share.copied') : t('share.shareLink');
  const lifeLabel = days ? t('share.lifeDays', { n: days }) : t('share.lifeForever');

  const page = (
    <div className="tshr" ref={pageRef} role="dialog" aria-modal="true" aria-labelledby={`tshr-h-${tripPlanId}`} id={`tshare-${tripPlanId}`}>
      <header className="tshr-head">
        <IconButton ref={backRef} className="tshr-back" label={t('share.close')} haptic="tick" onClick={onClose}><HouseIcon.back size={20} /></IconButton>
        <h2 className="tshr-title" id={`tshr-h-${tripPlanId}`}>{t('share.screenTitle')}</h2>
        <span className="tshr-head-end" aria-hidden="true" />
      </header>

      <div className="tshr-body">
        <section className="tshr-block" aria-labelledby={`tshr-plan-${tripPlanId}`}>
          <h3 className="tshr-h" id={`tshr-plan-${tripPlanId}`}>{t('coplan.title')}</h3>
          {canInvite && (people.length > 0 || canAsk.length > 0) && (
            <ul className="tshr-faces">
              {people.map((p) => (
                <li key={p.userId}>
                  <Pressable className="tshr-face is-on" haptic="tick" aria-expanded={dropAsk === p.userId}
                    aria-label={`${nameOf(p)}, ${t(p.status === 'accepted' ? 'coplan.stateOn' : 'coplan.statePending')}`}
                    onClick={() => setDropAsk((v) => (v === p.userId ? '' : p.userId))}>
                    <span className="tshr-disc" aria-hidden="true">{initial(p)}{p.status !== 'accepted' && <i className="tshr-badge is-wait" />}</span>
                    <b aria-hidden="true">{firstName(p)}</b>
                  </Pressable>
                </li>
              ))}
              {canAsk.map((f) => (
                <li key={f.userId}>
                  <Pressable className="tshr-face" haptic="tick" disabled={asking === f.userId}
                    aria-label={t('share.askFriend', { name: nameOf(f) })} onClick={() => askFriend(f.userId)}>
                    <span className="tshr-disc" aria-hidden="true">{initial(f)}<i className="tshr-badge"><HouseIcon.plus size={12} /></i></span>
                    <b aria-hidden="true">{firstName(f)}</b>
                  </Pressable>
                </li>
              ))}
            </ul>
          )}
          {dropAsk && (
            <AskInline
              label={t('coplan.remove')}
              text={nameOf(people.find((p) => p.userId === dropAsk) || {})}
              keepLabel={t('share.keep')}
              goLabel={t((people.find((p) => p.userId === dropAsk)?.status === 'accepted') ? 'coplan.remove' : 'friends.cancel')}
              onKeep={() => setDropAsk('')}
              onGo={() => drop(dropAsk)}
            />
          )}
          <Button variant="primary" block className="tshr-go" haptic="tick" iconStart={<LinkIcon size={18} />}
            aria-haspopup="dialog" onClick={() => { setCopied(''); setSheet(true); }} data-tshr="invite">
            {t('share.sendInvite')}
          </Button>
        </section>

        {SHOW_LINK_ADMIN && (
          <>
            {!loading && links.length > 0 && (
              <ul className="tshare-list tshare-card" aria-label={t('share.liveLinks', { n: links.length })}>
                {links.map((l) => (
                  <li className="tshare-row" key={l.token}>
                    <span className="tshare-row-meta">
                      <span className="tshare-row-name">{t(l.scope === 'memory' ? 'share.scopeMemory' : 'share.scopeItinerary')}</span>
                      <span className="tshare-row-date">
                        {l.expires_at ? t('share.expiresIn', { n: Math.max(0, daysLeft(l.expires_at)) }) : t('share.madeOn', { date: fmtDate(l.created_at) })}
                      </span>
                    </span>
                    <Button size="sm" className="tshare-pill" onClick={() => copyView(l.token)} aria-live="polite">
                      {copied === l.token ? t('share.copied') : t('share.copy')}
                    </Button>
                    <IconButton className="tshare-disc" label={t('share.revoke')} onClick={() => setAskRevoke(l.token)}><TrashIcon size={16} /></IconButton>
                    {askRevoke === l.token && (
                      <AskInline label={t('share.revoke')} text={t('share.revokeAsk')} keepLabel={t('share.revokeKeep')} goLabel={t('share.revokeGo')}
                        onKeep={() => setAskRevoke('')} onGo={() => withdraw(l.token)} />
                    )}
                  </li>
                ))}
              </ul>
            )}
            <section className="tshr-block" aria-labelledby={`tshare-vis-${tripPlanId}`}>
              <h3 className="tshr-h" id={`tshare-vis-${tripPlanId}`}>{t('share.visTitle')}</h3>
              <Segmented label={t('share.visTitle')} block className="tshare-seg" value={vis} onChange={(v) => pickVisibility(v)}
                options={VIS_OPTS.map((o) => ({ value: o.key, label: t(o.labelKey) }))} />
              {askPublic ? (
                <AskInline label={t('guides.publish')} text={t('share.publicAsk')} sub={t('guides.publishSub')} keepLabel={t('share.publicKeep')}
                  goLabel={t('share.publicGo')} goVariant="primary" onKeep={() => setAskPublic(false)} onGo={() => pickVisibility('public', true)} />
              ) : (
                <p className="tshare-sub">{t((VIS_OPTS.find((o) => o.key === vis) || VIS_OPTS[0]).subKey)}</p>
              )}
            </section>
          </>
        )}

        {error && !sheet && <p className="tshr-error" role="alert">{error}</p>}
      </div>

      <p className="tshr-lock"><LockIcon size={16} />{t('share.ownLine')}</p>

      {sheet && (
        <SheetShell title={t('share.sendInvite')} onClose={() => setSheet(false)} labelId={`tshr-inv-${tripPlanId}`} width={440} className="tshr-sheet">
          <div className="tshr-inv">
            {planWay && (
              <Segmented label={t('share.wayLabel')} block className="tshr-seg" value={way} onChange={(v) => { setCopied(''); setWay(v); }}
                options={[{ value: 'plan', label: t('share.wayPlan') }, { value: 'view', label: t('share.wayView') }]} />
            )}
            {chosen === 'view' && (
              <div className="tshr-view">
                <Segmented label={t('share.scopeLabel')} block className="tshr-seg" value={scope} onChange={setScope}
                  options={[{ value: 'itinerary', label: t('share.scopeItinerary') }, { value: 'memory', label: t('share.scopeMemory') }]} />
                <Pressable className="tshr-life" haptic="tick" aria-label={`${t('share.lifeTitle')}: ${lifeLabel}`} onClick={nextDays} data-tshr="life">{lifeLabel}</Pressable>
              </div>
            )}
            <Button variant="primary" block className="tshr-go" haptic="confirm" iconStart={<LinkIcon size={18} />} onClick={shareLink} loading={busy} aria-live="polite" data-tshr="share">
              {goLabel}
            </Button>
            {note && chosen === 'plan' && <p className="tshr-note" role="status">{note}</p>}
            {chosen === 'plan' && invites.links.length > 0 && (
              <Button size="sm" variant="quiet" className="tshr-stop" onClick={stopInvites}>{t('coplan.stopLinks', { n: invites.links.length })}</Button>
            )}
            {error && <p className="tshr-error" role="alert">{error}</p>}
          </div>
        </SheetShell>
      )}
    </div>
  );
  return typeof document === 'undefined' ? page : createPortal(page, document.body);
}

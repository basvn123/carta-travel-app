import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { COUNTRY_ISO2 } from '../components/CountryFlag.jsx';
import { formatMoney } from '../lib/money.js';
import { parseFavKey } from '../lib/favorites.js';
import { loadVisitedCountries } from '../lib/visitedCountries.js';
import { useEuropeMap } from '../auth/mytrips/atlas/plateData.js';
import { MenuSheet, MenuRow } from '../auth/mytrips/MenuSheet.jsx';
import { useTogether, togetherActions, shareOf } from './useTogether.js';
import { nameOf, firstName, fmtShort } from './parts.jsx';
import { claimShared } from '../lib/sharedElement.js';
import { AskJoin } from './AskJoin.jsx';
import { Face } from './ui/Face.jsx';
import { SubHead } from './ui/SubHead.jsx';
import { ConfirmSheet } from './ui/ConfirmSheet.jsx';
import { UndoLine } from './ui/UndoLine.jsx';
import { useSend } from './ui/MiniButton.jsx';
import { usePending } from './usePending.js';
import { usePlaceNames, joinNames } from './PlaceName.jsx';

/**
 * A friend's page (T930; K1 reel tabs v2, checkpoint E, `friends-friend.png`,
 * `friends-block-confirm.png`): their face large in a cream ring, name and
 * handle; "Invite Sam to a trip" as the go pill, opening your coming trips as
 * photo rows in a sheet (each row shows working, done and failed); "Where you
 * have both been", the Europe plate in three tones from the countries each
 * side shows, with the three counts; their tip for a country you plan as a
 * row (only if they share tips; what a trip cost is never shown, T937); "You
 * both saved" as photo cards with the day price and "Plan" (only if they share
 * saves); their next trip as a photo with "Ask to join" (T939, migration 057).
 * "..." holds Remove (the dark line with Undo: a delayed commit, no call
 * reverses it) and Block (a confirm sheet first: it cannot be undone). Both
 * are silent: the other side is never told.
 */

const isoOfName = (n) => COUNTRY_ISO2[n] || (/^[A-Z]{2}$/.test(n || '') ? n : null);
const ISO_NAME = Object.fromEntries(Object.entries(COUNTRY_ISO2).map(([n, c]) => [c, n]));
/** The country's name in the reader's language, else its English name. */
function regionName(iso, lang) {
  try { return new Intl.DisplayNames([lang], { type: 'region' }).of(iso) || ISO_NAME[iso] || iso; } catch { return ISO_NAME[iso] || iso; }
}
const todayIso = () => new Date().toISOString().slice(0, 10);

function isosOfTrip(trip, destinations) {
  const out = new Set();
  for (const id of trip.destinationIds || trip.destination_ids || []) {
    const c = destinations?.[id]?.iso2;
    if (c) out.add(c);
  }
  for (const n of trip.countries || []) { const c = isoOfName(n); if (c) out.add(c); }
  return out;
}

/** The Europe plate in three tones: both, you, them (My trips' map data). */
function DuoMap({ you, them, name, t }) {
  const geo = useEuropeMap();
  const both = [...you].filter((c) => them.has(c));
  return (
    <div className="fr-fmap">
      <ul className="fr-fmap-leg">
        <li><i className="is-both" aria-hidden="true" />{t('tg.legBoth', { n: both.length })}</li>
        <li><i className="is-you" aria-hidden="true" />{t('tg.legYou', { n: you.size - both.length })}</li>
        <li><i className="is-them" aria-hidden="true" />{t('tg.legThem', { who: name, n: them.size - both.length })}</li>
      </ul>
      {geo ? (
        <svg viewBox={`0 0 ${geo.w} ${geo.h}`} role="img" aria-label={t('tg.duoLabel', { who: name })}>
          <path className="fr-fmap-ctx" d={geo.context} />
          {geo.countries.map((c) => {
            const a = you.has(c.cc);
            const b = them.has(c.cc);
            return <path key={c.cc} className={a && b ? 'is-both' : a ? 'is-you' : b ? 'is-them' : undefined} d={c.d} />;
          })}
        </svg>
      ) : <span className="fr-fmap-wait" aria-hidden="true" />}
    </div>
  );
}

/** One of your coming trips in the invite sheet: its photo, name, and what the call came to. */
function InviteRow({ plan, destinations, who, onInvite }) {
  const { t } = useI18n();
  const [state, run] = useSend();
  const [fail, setFail] = useState('');
  const dest = (plan.destination_ids || []).map((id) => destinations?.[id]).find((d) => d?.image?.url);
  const label = plan.label || (plan.cities || []).join(', ') || dest?.city || '';
  const go = async () => {
    if (state === 'working' || state === 'done') return;
    setFail('');
    let code = '';
    const ok = await run(() => onInvite(plan.id).catch((err) => { code = err?.code || ''; throw err; }));
    if (!ok) setFail(t(code === 'ALREADY_ON_TRIP' ? 'tg.alreadyOnTrip' : 'fr.failLine'));
  };
  return (
    <>
      <Pressable role="menuitem" className={`mte-mrow fr-invrow${state ? ` is-${state}` : ''}`} haptic="confirm"
        aria-busy={state === 'working' || undefined} aria-disabled={state === 'done' || undefined} onClick={go}>
        <i className="fr-invrow-ph" aria-hidden="true">
          {dest ? <HeroImage url={dest.image.url} city={dest.city} iso2={dest.iso2} maxWidth={160} sizes="40px" ratio={[1, 1]} /> : <HouseIcon.ticket size={20} />}
        </i>
        <span>{label}</span>
        <span className="fr-invrow-end" aria-hidden={state === 'working' || undefined}>
          {state === 'working' && <span className="fr-mini-spin" />}
          {state === 'done' && <><HouseIcon.check size={18} /><span>{t('fr.isInvited', { who })}</span></>}
          {state === 'failed' && <><HouseIcon.retry size={18} /><span>{t('fr.tryAgain')}</span></>}
        </span>
      </Pressable>
      {fail && <p className="fr-line-fail fr-invrow-fail" role="alert">{fail}</p>}
    </>
  );
}

export function FriendView({ headRef, onBack, friendId, destinations, costs, favorites, onGone, onPlanPlace }) {
  const { t, lang } = useI18n();
  const s = useTogether();
  const link = s.links.find((l) => l.userId === friendId && l.kind === 'friend');
  const [menu, setMenu] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [blockState, runBlock] = useSend();
  const moreRef = useRef(null);
  const inviteRef = useRef(null);
  const pending = usePending();

  const share = shareOf(s, friendId);
  const today = todayIso();
  const theirTrips = useMemo(() => s.friendTrips.filter((tr) => tr.ownerId === friendId), [s.friendTrips, friendId]);
  const myOwn = useMemo(() => s.myPlans.filter((p) => !p.coplan), [s.myPlans]);

  const you = useMemo(() => {
    const set = new Set();
    for (const n of s.mockVisited || loadVisitedCountries()) { const c = isoOfName(n); if (c) set.add(c); }
    for (const p of myOwn) if (p.end_date && p.end_date < today) isosOfTrip(p, destinations).forEach((c) => set.add(c));
    return set;
  }, [myOwn, destinations, today, s.mockVisited]);
  const them = useMemo(() => {
    const set = new Set();
    if (share.showCountries) for (const n of share.countries) { const c = isoOfName(n); if (c) set.add(c); }
    for (const tr of theirTrips) if (tr.endDate && tr.endDate < today) isosOfTrip(tr, destinations).forEach((c) => set.add(c));
    return set;
  }, [share, theirTrips, destinations, today]);

  // A country you plan, and what this friend shows from there.
  const inCountry = useMemo(() => {
    const planned = new Set();
    for (const p of myOwn) if (!p.end_date || p.end_date >= today) isosOfTrip(p, destinations).forEach((c) => planned.add(c));
    for (const tr of theirTrips) {
      if (!tr.endDate || tr.endDate >= today) continue;
      const notes = share.trips.get(tr.tripPlanId) || {};
      const tip = share.showTips && notes.tip ? notes.tip : null;
      if (!tip) continue;
      const c = [...isosOfTrip(tr, destinations)].find((x) => planned.has(x));
      if (c) return { iso: c, trip: tr, tip };
    }
    return null;
  }, [myOwn, theirTrips, share, destinations, today]);

  const bothSaved = useMemo(() => {
    const mine = new Set([...(favorites || []), ...(s.mockSaves || [])]);
    if (!share.showSaves || !mine.size) return [];
    return share.saves.filter((k) => mine.has(k)).map(parseFavKey)
      .filter((p) => p && p.kind === 'dest' && destinations?.[p.id]).map((p) => destinations[p.id]).slice(0, 4);
  }, [share, favorites, destinations, s.mockSaves]);

  const next = useMemo(() => theirTrips
    .filter((tr) => tr.endDate && tr.endDate >= today)
    .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)))[0] || null, [theirTrips, today]);

  const invitable = myOwn.filter((p) => !p.end_date || p.end_date >= today).slice(0, 8);
  // The next trip's places in the reader's language: the trip row keeps the
  // catalogue's English names ("Lisbon" on a Dutch page, verify_vrienden v4).
  const placeName = usePlaceNames(destinations, next?.destinationIds || []);

  if (!link) {
    // Someone who is gone: one line and the back disc.
    return (
      <div className="tg-page vr-page fr-page fr-sub-page fr-friend">
        <div className="vr-wash" aria-hidden="true" />
        <SubHead headRef={headRef} title={t('friends.title')} onBack={onBack} />
        <p className="fr-gone">{t('tg.friendGone')}</p>
      </div>
    );
  }
  const name = nameOf(link);
  const who = firstName(name);
  const removing = pending.isHidden(`friend:${link.id}`);
  // Remove: the page stays while the line runs; Undo keeps the friend. The
  // call runs when the line ends (or the page is left), then home.
  const remove = () => {
    setMenu(false);
    pending.hold(`friend:${link.id}`, () => togetherActions.remove(link.id).then(() => onGone?.()),
      t('fr.removedWho', { who }), t('fr.failLine'));
  };
  const block = () => {
    if (blockState === 'working' || blockState === 'done') return;
    runBlock(() => togetherActions.block(link.id)).then((ok) => { if (ok) onGone?.(); });
  };
  const nextDest = next ? (next.destinationIds || []).map((id) => destinations?.[id]).find(Boolean) : null;
  const nextIds = next?.destinationIds || [];
  const nextName = !next ? '' : next.label || (nextIds.length
    ? joinNames(nextIds.map((id, i) => placeName(id, (next.cities || [])[i] || '')), lang)
    : (next.cities || []).join(', '));
  const dayOf = (d) => costs?.get?.(d.id)?.dayEur;

  return (
    <div className={`tg-page vr-page fr-page fr-sub-page fr-friend${removing ? ' is-leaving' : ''}`}>
      <div className="vr-wash" aria-hidden="true" />
      <SubHead title="" onBack={onBack} moreLabel={t('tg.more')} moreRef={moreRef} onMore={() => setMenu(true)} />
      <div className="fr-fhero">
        {/* The face tapped on Friends grows into this one (G16 v3). */}
        <span className="fr-found-ring" ref={(el) => claimShared(el, `friend:${link.userId}`)}>
          <Face id={link.userId} name={name} emoji={link.avatarEmoji} size="xl" />
        </span>
        <h1 className="fr-fhero-h" ref={headRef} tabIndex={-1} data-focus-quiet="">{name}</h1>
        <span className="fr-fhero-at">@{link.handle}</span>
      </div>
      {invitable.length > 0 && (
        <Button ref={inviteRef} variant="primary" go block className="fr-invite-go" haptic="tick" aria-haspopup="menu" aria-expanded={inviting}
          onClick={() => setInviting(true)}>
          {t('fr.inviteWho', { who })}
        </Button>
      )}

      {(you.size > 0 || them.size > 0) && (
        <section className="fr-fsect" aria-labelledby="fr-duo-h">
          <h2 className="fr-fsect-h" id="fr-duo-h">{t('fr.bothBeen')}</h2>
          <DuoMap you={you} them={them} name={who} t={t} />
        </section>
      )}
      {inCountry && (
        <section className="fr-fsect" aria-labelledby="fr-tip-h">
          <h2 className="fr-fsect-h" id="fr-tip-h">{t('tg.whoIn', { who, country: regionName(inCountry.iso, lang) })}</h2>
          <div className="fr-tip">
            <Face id={link.userId} name={name} emoji={link.avatarEmoji} size="s" />
            <q>{inCountry.tip}</q>
          </div>
        </section>
      )}
      {bothSaved.length > 0 && (
        <section className="fr-fsect" aria-labelledby="fr-both-h">
          <h2 className="fr-fsect-h" id="fr-both-h">{t('tg.bothSaved')}<small>{t('cmp.day')}</small></h2>
          <ul className="fr-saved">
            {bothSaved.map((d) => (
              <li key={d.id} className="fr-saved-card">
                <HeroImage url={d.image?.url || null} city={d.city} iso2={d.iso2} className="fr-saved-img" maxWidth={640} sizes="(min-width: 768px) 300px, 45vw" ratio={[4, 5]} />
                <span className="fr-saved-tx">
                  <small>{d.country || ISO_NAME[d.iso2] || ''}</small>
                  <b>{d.city}</b>
                  <b className="num">{Number.isFinite(dayOf(d)) ? formatMoney(dayOf(d), { precision: 'whole' }) : t('pf.side.notYet')}</b>
                </span>
                {onPlanPlace && (
                  <Pressable className="fr-mini fr-on-photo" haptic="tick" aria-label={`${t('tg.planTogether')}: ${d.city}`} onClick={() => onPlanPlace(d.id)}>
                    <HouseIcon.plus size={16} /><span>{t('fr.plan')}</span>
                  </Pressable>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {next && (
        <section className="fr-fsect" aria-labelledby="fr-next-h">
          <h2 className="fr-fsect-h" id="fr-next-h">{t('fr.nextTripOf', { who })}</h2>
          <div className="fr-next">
            <HeroImage url={nextDest?.image?.url || null} city={nextDest?.city || (next.cities || [])[0]} iso2={nextDest?.iso2}
              className="fr-next-img" maxWidth={1280} sizes="(min-width: 768px) 640px, calc(100vw - 40px)" ratio={[4, 3]} />
            <span className="fr-next-tx">
              <span>{fmtShort(next.startDate, next.endDate, lang, t('friends.dateJoin'))}</span>
              <b>{nextName}</b>
            </span>
            <AskJoin trip={next} className="fr-on-photo" />
          </div>
        </section>
      )}

      {menu && (
        <MenuSheet title={name} labelId="fr-friend-menu-h" anchorRef={null} onClose={() => { setMenu(false); moreRef.current?.focus?.(); }}>
          <MenuRow icon={<HouseIcon.close size={20} />} onClick={remove}>{t('friends.remove')}</MenuRow>
          <MenuRow icon={<HouseIcon.hide size={20} />} danger onClick={() => { setMenu(false); setBlocking(true); }}>{t('fr.blockWho', { who })}</MenuRow>
        </MenuSheet>
      )}
      {blocking && (
        <ConfirmSheet title={t('fr.blockQ', { who })} line={t('fr.blockLine', { who })} act={t('fr.blockWho', { who })}
          keepLabel={t('fr.keepWho', { who })} face={<Face id={link.userId} name={name} emoji={link.avatarEmoji} size="tally" />}
          state={blockState} failLine={t('fr.failLine')} onAct={block}
          onClose={() => { setBlocking(false); moreRef.current?.focus?.(); }} />
      )}
      {inviting && (
        <MenuSheet title={t('fr.inviteWho', { who })} labelId="fr-invite-trip-h" onClose={() => { setInviting(false); inviteRef.current?.focus?.(); }}>
          {invitable.map((p) => (
            <InviteRow key={p.id} plan={p} destinations={destinations} who={who} onInvite={(id) => togetherActions.inviteToTrip(id, friendId)} />
          ))}
        </MenuSheet>
      )}
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
    </div>
  );
}

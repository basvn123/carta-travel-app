import React, { useMemo, useRef, useState } from 'react';
import { localTownName } from '../lib/townNames.js';
import { useI18n } from '../i18n/index.jsx';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { COUNTRY_ISO2 } from '../components/CountryFlag.jsx';
import { parseFavKey } from '../lib/favorites.js';
import { loadVisitedCountries } from '../lib/visitedCountries.js';
import { useEuropeMap } from '../auth/mytrips/atlas/plateData.js';
import { MenuSheet, MenuRow } from '../auth/mytrips/MenuSheet.jsx';
import { useTogether, togetherActions, shareOf } from './useTogether.js';
import { nameOf, firstName } from './parts.jsx';
import { claimShared } from '../lib/sharedElement.js';
import { Face } from './ui/Face.jsx';
import { SubHead } from './ui/SubHead.jsx';
import { ConfirmSheet } from './ui/ConfirmSheet.jsx';
import { UndoLine } from './ui/UndoLine.jsx';
import { useSend } from './ui/MiniButton.jsx';
import { usePending } from './usePending.js';
import { friendTripsOf, planDayDate, emptyOf, sinceMonth } from './friendTrips.js';
import { useWithFriend, useTripNames, SharedTrip, TripsStack, TripsSheet, NoTrips } from './FriendTrips.jsx';

/**
 * A friend's page (T930; K1 Friends round 5, comp v13 boards A to A4, owner
 * notes 67a, 68d, 68e and 69). First what the two of you share: the face,
 * the name and since when you are friends; "Samen op reis", your next trip
 * together as a photo with "Plan samen een dag" (only on a trip you are both
 * on, note 67a); "Allebei bewaard" as three photo tiles, each one plans
 * that place (only if they share saves). Then "Reizen van <naam>": one sand
 * card that opens her trips in a full screen sheet (FriendTrips.jsx), or two
 * blank postcards and "Plan samen een reis" when she shares none. Their
 * trips no longer stand on the page as a list (note 67a: it read as random
 * and intrusive). Below: where you have both been (the Europe plate) and
 * their tip for a country you plan, as before.
 *
 * What may show is unchanged: her trips are only what list_friend_trips
 * gives (what she shares), plus trips you are on yourself (friendTrips.js).
 *
 * "..." holds "Nodig <naam> uit voor een reis" (your coming trips as photo
 * rows), Remove (the dark line with Undo: a delayed commit, no call reverses
 * it) and Block (a confirm sheet first: it cannot be undone). Both are
 * silent: the other side is never told.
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

export function FriendView({
  headRef, onBack, friendId, destinations, favorites, onGone, onPlanPlace, onPlanDay, onOpenTripPlan, onNewGroup,
}) {
  const { t, lang } = useI18n();
  const s = useTogether();
  const link = s.links.find((l) => l.userId === friendId && l.kind === 'friend');
  const [menu, setMenu] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [tripsOpen, setTripsOpen] = useState(false);
  const [blockState, runBlock] = useSend();
  const moreRef = useRef(null);
  const stackRef = useRef(null);
  const pending = usePending();

  const share = shareOf(s, friendId);
  const today = todayIso();
  const theirTrips = useMemo(() => s.friendTrips.filter((tr) => tr.ownerId === friendId), [s.friendTrips, friendId]);
  const myOwn = useMemo(() => s.myPlans.filter((p) => !p.coplan), [s.myPlans]);
  const withFriend = useWithFriend(friendId);
  // Her trips: what she shares, plus the ones you are both on (friendTrips.js).
  const list = useMemo(() => friendTripsOf({ friendId, friendTrips: s.friendTrips, myPlans: s.myPlans, withFriend, today }),
    [friendId, s.friendTrips, s.myPlans, withFriend, today]);
  const tripName = useTripNames(destinations, list.trips);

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
      .filter((p) => p && p.kind === 'dest' && destinations?.[p.id]).map((p) => destinations[p.id]);
  }, [share, favorites, destinations, s.mockSaves]);

  const invitable = myOwn.filter((p) => !p.end_date || p.end_date >= today).slice(0, 8);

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
  const friend = { userId: link.userId, name, emoji: link.avatarEmoji, first: who };
  const removing = pending.isHidden(`friend:${link.id}`);
  const since = sinceMonth(link.createdAt, lang, today);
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
  const next = list.sharedNext;
  const nextDest = next ? next.destinationIds.find((id) => destinations?.[id]) || next.destinationIds[0] : null;
  // Plan samen een dag: only on your trip together (canPlanDay), from its first day.
  const planDay = next && nextDest && onPlanDay ? () => onPlanDay(nextDest, planDayDate(next, today)) : null;
  const openTrip = onOpenTripPlan ? (tr) => onOpenTripPlan({ id: tr.planId }) : null;
  const newTrip = onNewGroup ? () => onNewGroup(friendId) : null;
  // The one way on from an empty place (comp v13 A3, A4).
  const ways = {
    planTrip: newTrip && { label: t('fp.planTrip'), icon: <HouseIcon.plus size={18} />, onClick: () => { setTripsOpen(false); newTrip(); } },
    planDay: planDay && { label: t('tg.planDayTogether'), icon: <HouseIcon.calendar size={18} />, onClick: () => { setTripsOpen(false); planDay(); } },
  };
  const none = emptyOf('page', { canNewTrip: Boolean(newTrip) });

  return (
    <div className={`tg-page vr-page fr-page fr-sub-page fr-friend fp-page${removing ? ' is-leaving' : ''}`}>
      <div className="vr-wash" aria-hidden="true" />
      <SubHead title="" onBack={onBack} moreLabel={t('tg.more')} moreRef={moreRef} onMore={() => setMenu(true)} />
      <div className="fr-fhero fp-hero">
        {/* The face tapped on Friends grows into this one (G16 v3). */}
        <span className="fr-found-ring fp-face" ref={(el) => claimShared(el, `friend:${link.userId}`)}>
          <Face id={link.userId} name={name} emoji={link.avatarEmoji} size="xl" />
        </span>
        <h1 className="fr-fhero-h" ref={headRef} tabIndex={-1} data-focus-quiet="">{name}</h1>
        {since && <span className="fp-chip fp-since"><HouseIcon.people size={16} />{t('fp.since', { month: since })}</span>}
      </div>

      {next && (
        <section className="fr-fsect fp-sect" aria-labelledby="fp-together-h">
          <h2 className="fr-fsect-h" id="fp-together-h">{t('fp.together')}</h2>
          <SharedTrip trip={next} name={tripName(next)} destinations={destinations} today={today} friend={friend}
            onOpen={next.planId && openTrip ? () => openTrip(next) : null} onPlanDay={planDay} />
        </section>
      )}
      {bothSaved.length > 0 && (
        <section className="fr-fsect fp-sect" aria-labelledby="fp-both-h">
          <h2 className="fr-fsect-h" id="fp-both-h">{t('fp.bothSaved')}<small className="num">{bothSaved.length}</small></h2>
          <ul className="fp-tiles">
            {bothSaved.slice(0, 3).map((d) => {
              const img = <HeroImage url={d.image?.url || null} city={d.city} iso2={d.iso2} className="fp-tile-img" maxWidth={480} sizes="(min-width: 768px) 200px, 32vw" ratio={[1, 1]} />;
              return (
                <li key={d.id}>
                  {/* The whole tile plans the place (note 68d: no pill on it). */}
                  {onPlanPlace ? (
                    <Pressable className="fp-tile" haptic="tick" aria-label={`${t('tg.planTogether')}: ${localTownName(d.id, d.city, t.lang)}`} onClick={() => onPlanPlace(d.id)}>
                      {img}<b aria-hidden="true">{localTownName(d.id, d.city, t.lang)}</b>
                    </Pressable>
                  ) : <span className="fp-tile">{img}<b>{localTownName(d.id, d.city, t.lang)}</b></span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section className="fr-fsect fp-sect" aria-labelledby="fp-trips-h">
        <h2 className="fr-fsect-h" id="fp-trips-h">{t('fp.tripsOf', { who })}</h2>
        {list.trips.length ? (
          <TripsStack ref={stackRef} trips={list.trips} upcoming={list.upcoming} past={list.past} destinations={destinations}
            open={tripsOpen} onOpen={() => setTripsOpen(true)} />
        ) : (
          <NoTrips title={t(none.title)} line={t(none.line)} action={none.action ? ways[none.action] : null} />
        )}
      </section>

      {(you.size > 0 || them.size > 0) && (
        <section className="fr-fsect fp-sect" aria-labelledby="fr-duo-h">
          <h2 className="fr-fsect-h" id="fr-duo-h">{t('fr.bothBeen')}</h2>
          <DuoMap you={you} them={them} name={who} t={t} />
        </section>
      )}
      {inCountry && (
        <section className="fr-fsect fp-sect" aria-labelledby="fr-tip-h">
          <h2 className="fr-fsect-h" id="fr-tip-h">{t('tg.whoIn', { who, country: regionName(inCountry.iso, lang) })}</h2>
          <div className="fr-tip">
            <Face id={link.userId} name={name} emoji={link.avatarEmoji} size="s" />
            <q>{inCountry.tip}</q>
          </div>
        </section>
      )}

      {tripsOpen && (
        <TripsSheet friend={friend} list={list} destinations={destinations} onOpenTrip={openTrip} emptyAction={ways}
          onClose={() => { setTripsOpen(false); stackRef.current?.focus?.(); }} />
      )}
      {menu && (
        <MenuSheet title={name} note={link.handle ? `@${link.handle}` : ''} labelId="fr-friend-menu-h" anchorRef={null}
          onClose={() => { setMenu(false); moreRef.current?.focus?.(); }}>
          {/* Round 5: the invite moved here from the top of the page (comp v13 A has none). */}
          {invitable.length > 0 && (
            <MenuRow icon={<HouseIcon.invite size={20} />} aria-haspopup="menu" onClick={() => { setMenu(false); setInviting(true); }}>
              {t('fr.inviteWho', { who })}
            </MenuRow>
          )}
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
        <MenuSheet title={t('fr.inviteWho', { who })} labelId="fr-invite-trip-h" onClose={() => { setInviting(false); moreRef.current?.focus?.(); }}>
          {invitable.map((p) => (
            <InviteRow key={p.id} plan={p} destinations={destinations} who={who} onInvite={(id) => togetherActions.inviteToTrip(id, friendId)} />
          ))}
        </MenuSheet>
      )}
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
    </div>
  );
}

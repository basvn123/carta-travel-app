import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button, IconButton } from '../components/ui/index.js';
import { ChevronDownIcon, MoreIcon } from '../components/Icons.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { COUNTRY_ISO2 } from '../components/CountryFlag.jsx';
import { formatMoney } from '../lib/money.js';
import { parseFavKey } from '../lib/favorites.js';
import { loadVisitedCountries } from '../lib/visitedCountries.js';
import { useTogether, togetherActions, shareOf } from './useTogether.js';
import { ToneFace, Block, nameOf, firstName, fmtShort } from './parts.jsx';
import { claimShared } from '../lib/sharedElement.js';
import { AskJoin } from './AskJoin.jsx';
import { useOverlaps } from './signals.jsx';

/**
 * A friend's page (T930): their face, name and handle with "Invite to a
 * trip"; "You and Sam", a tile map of Europe in three colours from the
 * countries each side shows; "Sam in Portugal", their tip for a country you
 * plan (only if they share tips; what a trip cost is never shown, T937); "You both saved" (only if they
 * share saves); "Next", their next shown trip. Remove and block sit in a
 * menu and are silent: the other side is never told.
 *
 * "Next" carries "Ask to join" (T939, migration 057): a request to the
 * trip's owner, who answers in Together; yes makes you a co-planner.
 */

// A tile grid of Europe: [column, row] per country (the spec's layout).
const TILES = {
  IS: [0, 0], NO: [5, 0], SE: [6, 0], FI: [7, 0], IE: [1, 1], GB: [2, 1], DK: [5, 1], EE: [8, 1],
  NL: [4, 2], DE: [5, 2], PL: [6, 2], LT: [7, 2], LV: [8, 2], BE: [3, 3], LU: [4, 3], CZ: [5, 3],
  SK: [6, 3], FR: [3, 4], CH: [4, 4], AT: [5, 4], HU: [6, 4], RO: [7, 4], PT: [1, 5], ES: [2, 5],
  IT: [4, 5], SI: [5, 5], HR: [6, 5], RS: [7, 5], BG: [8, 5], BA: [6, 6], ME: [7, 6], MK: [8, 6],
  MT: [4, 7], AL: [7, 7], GR: [8, 7], CY: [10, 7],
};
const ISO_NAME = Object.fromEntries(Object.entries(COUNTRY_ISO2).map(([n, c]) => [c, n]));
/** The country's name in the reader's language, else its English name. */
function regionName(iso, lang) {
  try { return new Intl.DisplayNames([lang], { type: 'region' }).of(iso) || ISO_NAME[iso] || iso; } catch { return ISO_NAME[iso] || iso; }
}
const isoOfName = (n) => COUNTRY_ISO2[n] || (/^[A-Z]{2}$/.test(n || '') ? n : null);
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

function DuoMap({ you, them, name, t }) {
  const s = 44;
  const g = 5;
  const both = [...you].filter((c) => them.has(c));
  return (
    <div className="tg-duo">
      <svg viewBox={`0 0 ${11 * (s + g)} ${8 * (s + g)}`} role="img" aria-label={t('tg.duoLabel', { who: name })}>
        {Object.entries(TILES).map(([c, [x, y]]) => {
          const a = you.has(c);
          const b = them.has(c);
          const cls = a && b ? 'is-both' : a ? 'is-you' : b ? 'is-them' : 'is-none';
          return (
            <g key={c}>
              <rect className={cls} x={x * (s + g)} y={y * (s + g)} width={s} height={s} rx="9" />
              <text className={a || b ? 'is-on' : ''} x={x * (s + g) + s / 2} y={y * (s + g) + s / 2 + 6} textAnchor="middle">{c}</text>
            </g>
          );
        })}
      </svg>
      <div className="tg-leg">
        <span><i className="is-both" />{t('tg.legBoth', { n: both.length })}</span>
        <span><i className="is-you" />{t('tg.legYou', { n: you.size - both.length })}</span>
        <span><i className="is-them" />{t('tg.legThem', { who: name, n: them.size - both.length })}</span>
      </div>
    </div>
  );
}

function useMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  return { open, setOpen, ref };
}

export function FriendView({ back, headRef, friendId, destinations, costs, favorites, onGone, onPlanPlace }) {
  const { t, lang } = useI18n();
  const s = useTogether();
  const link = s.links.find((l) => l.userId === friendId && l.kind === 'friend');
  const more = useMenu();
  const invite = useMenu();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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

  // Every place you both saved: the rail shows four, the shared facts count all.
  const savedBoth = useMemo(() => {
    const mine = new Set([...(favorites || []), ...(s.mockSaves || [])]);
    if (!share.showSaves || !mine.size) return [];
    return share.saves.filter((k) => mine.has(k)).map(parseFavKey)
      .filter((p) => p && p.kind === 'dest' && destinations?.[p.id]).map((p) => destinations[p.id]);
  }, [share, favorites, destinations, s.mockSaves]);
  const bothSaved = savedBoth.slice(0, 4);
  // The next days you share with this friend (the home's overlaps).
  const meets = useOverlaps(s);
  const meet = useMemo(() => meets.filter((o) => o.friendId === friendId && o.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start))[0] || null, [meets, friendId, today]);

  const next = useMemo(() => theirTrips
    .filter((tr) => tr.endDate && tr.endDate >= today)
    .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)))[0] || null, [theirTrips, today]);

  const invitable = myOwn.filter((p) => !p.end_date || p.end_date >= today).slice(0, 8);

  if (!link) {
    return (
      <div className="tg-page">
        <div className="tg-head is-sub">{back}<h1 className="tg-h1" ref={headRef} tabIndex={-1} data-focus-quiet="">{t('friends.title')}</h1></div>
        <p className="tg-muted">{t('tg.friendGone')}</p>
      </div>
    );
  }
  const name = nameOf(link);
  const who = firstName(name);
  const drop = (fn) => fn(link.id).then(onGone).catch(() => setError(t('friends.unavailable')));
  const inviteTo = (planId) => {
    invite.setOpen(false);
    togetherActions.inviteToTrip(planId, friendId)
      .then(() => setNotice(t('tg.invited', { who })))
      .catch((err) => setError(t(err?.code === 'ALREADY_ON_TRIP' ? 'tg.alreadyOnTrip' : 'friends.unavailable')));
  };
  const destOf = (tr) => (tr.destinationIds || []).map((id) => destinations?.[id]).find(Boolean);
  const dayOf = (d) => (d ? costs?.get?.(d.id)?.dayEur : null);

  const nextDest = next ? destOf(next) : null;
  const nextName = next ? next.label || (next.cities || []).join(', ') : '';
  const bothN = [...you].filter((c) => them.has(c)).length;
  const month = (iso) => new Intl.DateTimeFormat(lang, { month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)).replace('.', '');
  // The next shared place: your overlap with them, else their next trip.
  const soon = meet
    ? { dest: destinations?.[meet.destId] || null, at: meet.start, line: t('vr.figTogether', { place: destinations?.[meet.destId]?.city || meet.city || '' }) }
    : next?.startDate ? { dest: nextDest, at: next.startDate, line: t('vr.figNext', { place: (next.cities || [])[0] || nextName }) } : null;

  return (
    <div className="tg-page vr-fp">
      <div className="vr-wash is-friend" aria-hidden="true" />
      <div className="vr-fp-top">
        {back}
        <span className="tg-menu" ref={more.ref}>
          <IconButton className="vr-fp-more" label={t('tg.more')} aria-haspopup="menu" aria-expanded={more.open} onClick={() => more.setOpen((v) => !v)}>
            <MoreIcon size={20} />
          </IconButton>
          {more.open && (
            <span className="tg-menu-list" role="menu">
              <Button variant="quiet" size="sm" role="menuitem" className="tg-menu-item" onClick={() => drop(togetherActions.remove)}>
                {t('friends.remove')}
              </Button>
              <Button variant="quiet" size="sm" role="menuitem" className="tg-menu-item is-danger" onClick={() => drop(togetherActions.block)}>
                {t('tg.block')}
              </Button>
            </span>
          )}
        </span>
      </div>
      <div className="vr-fp-head">
        {/* The face tapped on Vrienden grows into this one (G16 v3). */}
        <span className="vr-fhead-face" ref={(el) => claimShared(el, `friend:${link.userId}`)}>
          <ToneFace id={link.userId} name={name} emoji={link.avatarEmoji} size="lg" />
        </span>
        <h1 className="vr-fp-name" ref={headRef} tabIndex={-1} data-focus-quiet="">{name}</h1>
        <span className="vr-fp-handle">@{link.handle}</span>
        {invitable.length > 0 && (
          <span className="tg-menu vr-fp-invite" ref={invite.ref}>
            <Button variant="secondary" aria-haspopup="menu" aria-expanded={invite.open} onClick={() => invite.setOpen((v) => !v)}
              iconStart={<HouseIcon.plus size={16} />} iconEnd={<ChevronDownIcon size={16} />}>
              {t('tg.inviteToTrip')}
            </Button>
            {invite.open && (
              <span className="tg-menu-list" role="menu">
                {invitable.map((p) => (
                  <Button key={p.id} variant="quiet" size="sm" role="menuitem" className="tg-menu-item" onClick={() => inviteTo(p.id)}>
                    {p.label || (p.cities || []).join(', ')}
                  </Button>
                ))}
              </span>
            )}
          </span>
        )}
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {notice && <div className="auth-notice auth-notice-inline" role="status">{notice}</div>}
      {/* The shared facts (K1 round 2): one surface, a picture over each
          figure; a fact with no data is left out. */}
      {((you.size > 0 && them.size > 0) || savedBoth.length > 0 || soon) && (
        <ul className="vr-shf">
          {you.size > 0 && them.size > 0 && (
            <li>
              <span className="vr-shf-v" aria-hidden="true">
                <svg className="vr-venn" viewBox="0 0 46 30"><circle className="is-you" cx="15" cy="15" r="13" /><circle className="is-them" cx="31" cy="15" r="13" /></svg>
              </span>
              <b className="num">{bothN}</b><span>{t(bothN === 1 ? 'vr.figBoth1' : 'vr.figBoth')}</span>
            </li>
          )}
          {savedBoth.length > 0 && (
            <li>
              <span className="vr-shf-v vr-shf-stack" aria-hidden="true">
                {savedBoth.slice(0, 3).map((d) => (
                  <span key={d.id} className="vr-shf-ph">
                    <HeroImage url={d.image?.url || null} city={d.city} iso2={d.iso2} className="vr-fp-img" maxWidth={320} sizes="44px" ratio={[1, 1]} />
                  </span>
                ))}
              </span>
              <b className="num">{savedBoth.length}</b><span>{t(savedBoth.length === 1 ? 'vr.figSaved1' : 'vr.figSaved')}</span>
            </li>
          )}
          {soon && (
            <li>
              <span className="vr-shf-v" aria-hidden="true">
                <span className="vr-shf-ph is-one">
                  <HeroImage url={soon.dest?.image?.url || null} city={soon.dest?.city} iso2={soon.dest?.iso2} className="vr-fp-img" maxWidth={320} sizes="44px" ratio={[4, 3]} />
                </span>
              </span>
              <b>{month(soon.at)}</b><span>{soon.line}</span>
            </li>
          )}
        </ul>
      )}

      <div className="tg-grid">
        <div className="tg-col">
          {(you.size > 0 || them.size > 0) && (
            <Block id="tg-duo-h" title={t('tg.youAnd', { who })} className="tg-o-meet vr-fp-duo">
              <DuoMap you={you} them={them} name={who} t={t} />
            </Block>
          )}
        </div>
        <div className="tg-col">
          {inCountry && (
            <Block id="tg-in-h" title={t('tg.whoIn', { who, country: regionName(inCountry.iso, lang) })} className="tg-o-groups">
              <div className="tg-tip">
                <ToneFace id={link.userId} name={name} emoji={link.avatarEmoji} size="sm" />
                <span><q>{inCountry.tip}</q></span>
              </div>
            </Block>
          )}
          {bothSaved.length > 0 && (
            <Block id="tg-both-h" title={t('tg.bothSaved')} className="tg-o-plans" action={<span className="vr-unit">{t('cmp.day')}</span>}>
              <ul className="vr-fp-rail">
                {bothSaved.map((d) => (
                  <li className="vr-fp-tile" key={d.id}>
                    <span className="vr-fp-tile-ph">
                      <HeroImage url={d.image?.url || null} city={d.city} iso2={d.iso2} className="vr-fp-img" maxWidth={640} sizes="132px" ratio={[1, 1]} />
                      <span className="vr-fp-fig num">
                        {Number.isFinite(dayOf(d)) ? formatMoney(dayOf(d), { precision: 'whole' }) : t('pf.side.notYet')}
                      </span>
                    </span>
                    <b>{d.city}</b>
                    {onPlanPlace && <Button variant="quiet" size="sm" className="vr-lnk" onClick={() => onPlanPlace(d.id)}>{t('tg.planTogether')}</Button>}
                  </li>
                ))}
              </ul>
            </Block>
          )}
          {next && (
            <Block id="tg-next-h" title={t('tg.next')} className="tg-o-people">
              <div className="vr-fp-next">
                <span className="vr-fp-next-ph">
                  <HeroImage url={nextDest?.image?.url || null} city={nextDest?.city || (next.cities || [])[0]} iso2={nextDest?.iso2}
                    className="vr-fp-img" maxWidth={1280} sizes="(min-width: 1024px) 40vw, calc(100vw - 40px)" ratio={[3, 2]} />
                </span>
                <span className="vr-fp-next-tx">
                  <b>{nextName}</b>
                  <span>{fmtShort(next.startDate, next.endDate, lang, t('friends.dateJoin'))}</span>
                </span>
                <AskJoin trip={next} variant="primary" className="vr-fp-ask" />
              </div>
            </Block>
          )}
        </div>
      </div>
    </div>
  );
}

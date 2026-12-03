/*
 * The guest page of costs shared by link (K1 reel tabs v2, G15 phase 2,
 * build-plan-costs.md section E; the approved comp's "The guest page" and
 * "The guest page, after the name"). For someone with no account who opened
 * `#costs=<token>`: the costs' name and dates, "Who are you?" (pick your
 * name or type one), then the same Costs and Balances the trip's own tab
 * draws (CostsTab over the link ledger): add a cost with its split, edit or
 * delete your own, mark a payment you are in as paid, Say it and Scan on
 * the device. Nothing else of the app: no shell, no dock, no map, no trip.
 *
 * States, each one calm line and one action: opening, the link is gone (one
 * line for unknown, revoked and expired links, and for a missing 079), too
 * many tries, locked (reads only), offline.
 *
 * The token comes from costs/guestBoot.js (this tab's sessionStorage) and
 * stays in memory here; the guest key is kept in localStorage under a hash
 * of the token (auth/costLinks.js guestKeySlot).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { haptic } from '../lib/haptics.js';
import { heldGuestToken, dropGuestToken, guestKeySlot } from '../auth/costLinks.js';
import { costLinksApi } from './linkApi.js';
import { linkLedger } from './backends/link.js';
import { guestScreen, guestDates, guestNameOk, JOIN_LINES } from './guest.js';
import { paidSoFar } from '../lib/costs/paidSoFar.js';
import { expenseDay } from '../lib/myTrips.js';
import { CostsTab } from '../planner/trip/costs/CostsTab.jsx';
import { Face } from '../auth/mytrips/spend/parts.jsx';
import { CheckGlyph } from '../auth/mytrips/spend/icons.jsx';
import '../styles/73-costs.css';

const readKey = (slot) => { try { return window.localStorage.getItem(slot); } catch { return null; } };
const writeKey = (slot, k) => { try { window.localStorage.setItem(slot, k); } catch { /* this tab only */ } };
const noSave = () => {};
const EXTRAS = Object.freeze({ expenses: [], kas: { settled: [], nudged: {}, remind: {} } });

export default function GuestCosts() {
  const { t, lang } = useI18n();
  const [token] = useState(heldGuestToken);
  const [available, setAvailable] = useState(undefined);
  const [ledger, setLedger] = useState(null);
  const [error, setError] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [version, setVersion] = useState(0);
  const [pick, setPick] = useState(null);
  const [typed, setTyped] = useState('');
  const [joinLine, setJoinLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Open: one probe (is 079 there at all), then the ledger.
  useEffect(() => {
    if (!token) return undefined;
    let live = true;
    (async () => {
      const api = costLinksApi(null);
      const v = await api.probe();
      if (!live) return;
      setAvailable(v === true ? true : v === false ? false : null);
      if (v !== true) return;
      const slot = await guestKeySlot(token);
      const l = linkLedger({ token, key: readKey(slot), api, onKey: (k) => writeKey(slot, k) });
      try { await l.load(); if (live) { setError(null); setLoaded(true); } } catch (e) { if (live) setError(e?.code || 'failed'); }
      if (live) setLedger(l);
    })();
    return () => { live = false; };
  }, [token, attempt]);

  useEffect(() => {
    if (!ledger) return undefined;
    const off = ledger.subscribe(() => setVersion((n) => n + 1));
    const onFocus = () => { ledger.load().catch((e) => setError(e?.code || 'failed')); };
    window.addEventListener('focus', onFocus);
    return () => { off(); window.removeEventListener('focus', onFocus); };
  }, [ledger]);

  const st = ledger?.state || {};
  const joined = Boolean(ledger && !st.joinFirst && ledger.people.some((p) => p.me));
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const screen = guestScreen({ token, available, error: error || (!online && !loaded ? 'offline' : null), loaded, joined });

  const rows = useMemo(
    () => (ledger?.rows || []).map((r) => ({ ...r, day: r.date || expenseDay(r) }))
      .sort((a, b) => (String(b.day || '') + b.id).localeCompare(String(a.day || '') + a.id, undefined, { numeric: true })),
    [ledger, version], // eslint-disable-line react-hooks/exhaustive-deps -- version marks a ledger write
  );
  const psf = useMemo(() => paidSoFar(null, rows, { unit: 'group', head: 1 }), [rows]);
  const people = useMemo(() => ledger?.people || [], [ledger, version]); // eslint-disable-line react-hooks/exhaustive-deps -- as above
  const costs = useMemo(() => (ledger ? {
    ledger, kind: 'link', rows, people, psf, extras: EXTRAS, save: noSave, me: null, loading: false, version,
  } : null), [ledger, rows, people, psf, version]);

  const join = useCallback(async () => {
    if (busy || !ledger) return;
    const name = typed.trim();
    const who = name ? { name } : pick ? { person: pick } : null;
    if (!who) return;
    if (name && !guestNameOk(name)) { setJoinLine(t('gc.badName')); return; }
    setBusy(true);
    setJoinLine('');
    try {
      await ledger.join(who);
      haptic('confirm');
    } catch (e) {
      const w = e?.code || 'failed';
      if (JOIN_LINES[w]) setJoinLine(t(JOIN_LINES[w]));
      else setError(w);
    }
    setBusy(false);
  }, [busy, ledger, typed, pick, t]);

  const leave = () => { dropGuestToken(); window.location.assign('/'); };
  const info = ledger?.info || {};
  const d = guestDates(info.startsOn, info.endsOn, lang);
  const sub = d ? t('gc.datesSub', { dates: d.to ? t('gc.range', { from: d.from, to: d.to }) : d.from }) : t('gc.sub');
  const meP = people.find((p) => p.me);

  const calm = (key, action = null) => (
    <div className="gc-calm" role={screen === 'loading' ? 'status' : 'alert'} data-testid={`gc-${screen}`}>
      <p>{t(key)}</p>
      {action}
    </div>
  );

  let body;
  if (screen === 'loading') body = calm('gc.loading');
  else if (screen === 'gone') body = calm('gc.gone', <Button variant="secondary" onClick={leave}>{t('gc.open')}</Button>);
  else if (screen === 'tooMany') body = calm('gc.tooMany', <Button variant="secondary" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>{t('gc.tryAgain')}</Button>);
  else if (screen === 'offline') body = calm('gc.offline', <Button variant="primary" onClick={() => { setError(null); setLoaded(false); setAttempt((n) => n + 1); }}>{t('gc.tryAgain')}</Button>);
  else if (screen === 'who') {
    const free = people.filter((p) => !p.claimed && p.active !== false);
    body = (
      <div className="gc-who" data-testid="gc-who">
        <h1 className="gc-q">
          {(() => {
            const q = t('gc.who');
            const cut = q.lastIndexOf(' ');
            return (
              <>
                {cut > 0 ? q.slice(0, cut + 1) : ''}
                <span className="gc-stroke">
                  {cut > 0 ? q.slice(cut + 1) : q}
                  <svg viewBox="0 0 120 16" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M3 10 C 30 4, 70 3, 117 8" /></svg>
                </span>
              </>
            );
          })()}
        </h1>
        {free.length > 0 && (
          <div className="gc-names" role="radiogroup" aria-label={t('gc.who')}>
            {free.map((p) => (
              <Pressable key={p.id} type="button" role="radio" aria-checked={pick === p.id && !typed.trim()} className={`gc-name${pick === p.id && !typed.trim() ? ' is-on' : ''}`}
                haptic="tick" onClick={() => { setPick(p.id); setTyped(''); }} data-person={p.id}>
                <Face person={p} people={people} faces={{}} size="md" />
                <span>{p.name}</span>
                <i className="gc-mk" aria-hidden="true"><CheckGlyph size={14} /></i>
              </Pressable>
            ))}
          </div>
        )}
        <label className="gc-type">
          <span>{t(free.length ? 'gc.notInList' : 'gc.yourName')}</span>
          <input type="text" value={typed} maxLength={40} autoComplete="given-name" placeholder={t('gc.typeName')}
            onChange={(e) => setTyped(e.target.value)} data-testid="gc-name" />
        </label>
        {joinLine && <p className="gc-line" role="alert">{joinLine}</p>}
        {st.locked && <p className="gc-line">{t('gc.lockedJoin')}</p>}
        <div className="gc-foot">
          <Button variant="primary" block go disabled={busy || st.locked || !(typed.trim() || pick)} onClick={join} data-testid="gc-join">{t('gc.see')}</Button>
        </div>
      </div>
    );
  } else {
    body = (
      <>
        {st.locked && <p className="gc-note" role="status" data-testid="gc-locked">{t('gc.locked')}</p>}
        {!st.locked && st.inactive && <p className="gc-note" role="status">{t('gc.inactive')}</p>}
        {error && loaded && <p className="gc-note" role="alert">{t(error === 'too_many' ? 'gc.tooMany' : 'gc.failed')}</p>}
        <CostsTab costs={costs} planKey={`guest-${info.id || 'link'}`} title={ledger.title} tripStart={info.startsOn} tripEnd={info.endsOn} />
      </>
    );
  }

  return (
    <div className={`gc is-${screen}`} data-testid="gc" data-screen={screen}>
      <header className="gc-head">
        <span className="gc-t">{ledger?.title || t('gc.title')}<small>{sub}</small></span>
        {screen === 'costs' && meP && <Face person={meP} people={people} faces={{}} size="md" />}
      </header>
      <main className="gc-main">{body}</main>
    </div>
  );
}

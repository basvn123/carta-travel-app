/**
 * CircleCosts.jsx, a kring's Kosten over all its trips (K1 Friends round 3,
 * lane 3; comp v6 boards K6 "Kosten", L4 "Saldo's", F6 "Kosten toevoegen").
 *
 * The trip page's Kosten, built from the same parts (CostsParts.jsx, the
 * spend sheets, the add row, Settle up), with the trips as its sections:
 *
 *   head      back to the kring, its name and who is in it, the menu
 *   switch    Kosten | Saldo's, then "Tot nu betaald" and the figure, and one
 *             sand chip that filters: Alle reizen, or one trip
 *   Kosten    a band a trip (its licensed photo, its name and dates, its
 *             total), then its costs as the trip page draws them; costs with
 *             no trip under the brown band "Zonder reis", the group's mark
 *   Saldo's   the centre line, each person's balances added up over the
 *             trips shown; settling stays per trip (each ledger is its own,
 *             so no payment is ever made up across trips)
 *   add       the pinned add row; the add sheet has the trip picker on top:
 *             the trip under way today first, else Zonder reis
 *   a cost    its sheet: edit, delete, and "Move to another trip"
 *
 * The data is circleLedger.js (084). Until 084 is applied this shows one
 * quiet line, and the kring's hub hides its door here.
 *
 *   c              the kring (useTogether's circles)
 *   onBack         to the kring's hub
 *   destinations   the catalogue, for the trips' photos and names
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { Tabs, DarkLine } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { haptic } from '../../lib/haptics.js';
import { scrollBehavior, tokenMs } from '../../lib/motion.js';
import { ME, kasTransfers } from '../../lib/spend/model.js';
import { parseReceipt, parseSpeech } from '../../lib/spend/parse.js';
import { underWay } from '../../lib/costs/costsView.js';
import { payHost } from '../../auth/groupExpenses.js';
import { Face, eur, personName } from '../../auth/mytrips/spend/parts.jsx';
import {
  Sheet, AddSheet, ConfirmSheet, DetailSheet, AllSheet, ListenSheet, WhichSheet, ScanSheet, ReceiptSheet, draftRow,
} from '../../auth/mytrips/spend/SpendSheets.jsx';
import { CheckGlyph, ChevGlyph, DownGlyph } from '../../auth/mytrips/spend/icons.jsx';
import { newDraft, draftOf, useReceiptUrl, speechDraft, withAmount } from '../../auth/mytrips/spend/drafts.js';
import { AddRow } from '../../auth/mytrips/spend/AddRow.jsx';
import { putReceipt, reencode } from '../../auth/mytrips/spend/receiptStore.js';
import { readFaces, speechNoticeSeen, markSpeechNoticeSeen, speechRecognition, listen, speechErrKind } from '../../auth/mytrips/spend/device.js';
import { UNDO_MS } from '../../auth/mytrips/parts.jsx';
import { NoCosts, CostRow, BalanceAxis, Signed } from '../../planner/trip/costs/CostsParts.jsx';
import { SettleUp } from '../../planner/trip/costs/SettleUp.jsx';
import { SubHead } from '../ui/SubHead.jsx';
import { usePlaceNames } from '../PlaceName.jsx';
import { placeOf, daysUntil } from '../vrienden.js';
import { fmtShort, dateLocale, firstName } from '../parts.jsx';
import { useCircleLedger, takeAddOnOpen } from './circleLedger.js';
import '../../styles/72-spend.css';
import '../../styles/73-costs.css';

const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const PURSE = 'purse'; // the purse before its first cost made it (084)

function monthOf(iso, lang) {
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(dateLocale(lang), { month: 'long', timeZone: 'UTC' }).format(d);
}
function listNames(names, lang) {
  try { return new Intl.ListFormat(dateLocale(lang), { type: 'conjunction' }).format(names); } catch { return names.join(', '); }
}

/* The purse's ground: walnut with a few drawn contour lines on the right,
   away from the words, and the group's mark on a cream disc. */
function PurseGround({ mark = true }) {
  return (
    <>
      <svg className="f3c-purse-lines" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M70 18c30-10 55 8 80 2s38-14 50-10" />
        <path d="M60 42c34-12 60 10 88 3s40-16 52-12" />
        <path d="M50 66c36-12 64 10 94 3s44-16 56-12" />
        <path d="M40 90c38-12 68 10 100 3s46-16 60-12" />
      </svg>
      {mark && <i className="f3c-purse-mark" aria-hidden="true"><HouseIcon.people size={22} /></i>}
    </>
  );
}

/* A trip's picture: its own photo, the catalogue's licensed photo, or the drawn ground. */
function TripImage({ trip, className }) {
  if (trip.purse) return <span className={`${className} f3c-purse`} aria-hidden="true"><PurseGround mark={false} /></span>;
  if (trip.img?.url) return <HeroImage url={trip.img.url} image={trip.img} className={className} maxWidth={720} sizes="(min-width: 1024px) 640px, 100vw" ratio={[16, 5]} />;
  return <span className={`${className} f3c-ground`} aria-hidden="true" />;
}

/**
 * The trip picker on the add sheet and the move sheet (comp v6 F6): three
 * tiles of one size, the trips as photos, Zonder reis in walnut; the chosen
 * one ringed and ticked, the others dimmed. More trips scroll sideways.
 */
function TripTiles({ options, value, onPick, label, skip = null }) {
  return (
    <div className="f3c-pick" role="radiogroup" aria-label={label}>
      {options.filter((o) => o.id !== skip).map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} type="button" role="radio" aria-checked={on} haptic="tick" data-trip={o.id}
            className={`f3c-tile${o.purse ? ' is-purse' : ''}${on ? ' is-on' : value ? ' is-dim' : ''}`} onClick={() => onPick(o.id)}>
            {o.purse ? <span className="f3c-tile-img f3c-purse" aria-hidden="true"><PurseGround /></span> : <TripImage trip={o} className="f3c-tile-img" />}
            <span className="f3c-tile-tx"><b>{o.name}</b>{o.tileSub && <small>{o.tileSub}</small>}</span>
            {on && <i className="f3c-tick" aria-hidden="true"><CheckGlyph size={14} /></i>}
          </Pressable>
        );
      })}
    </div>
  );
}

// `onView` is in the agreed signature (TogetherPage passes it); this page has no other view to open yet.
// `embed="add"` (K1 round 4, lane H): only the add row with its sheets and
// toast, for the group page's Kosten, so the hub and this page share one add sheet.
export function CircleCosts({ c, onBack, onView: _onView = null, headRef = null, destinations = null, embed = null }) {
  const { t, lang } = useI18n();
  const L = useCircleLedger(c);
  const Lref = useRef(L);
  Lref.current = L;
  const me = L.me;
  const todayIso = isoToday();
  const [tab, setTab] = useState('costs');
  const [filter, setFilter] = useState('all');
  const [sheet, setSheet] = useState(null);
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState(newDraft);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [heard, setHeard] = useState({ text: '', state: 'idle', which: null, currency: 'EUR' });
  const [scan, setScan] = useState(null);
  const faceKey = `circle:${c?.id || ''}`;
  const [faces, setFaces] = useState(() => readFaces(faceKey));
  useEffect(() => { setFaces(readFaces(faceKey)); }, [faceKey]);
  const speech = useRef(null);
  const toastTimer = useRef(0);
  const toastRef = useRef(null);
  const freshTimer = useRef(0);
  const moreRef = useRef(null);
  useEffect(() => () => clearTimeout(freshTimer.current), []);
  const hasMic = !!speechRecognition();

  /* ── Who: the kring's joined members, you first (pid: 'me' for you) ── */
  const circlePeople = useMemo(() => {
    const list = (c?.members || []).filter((m) => m.status === 'joined' || m.userId === c?.ownerId)
      .map((m) => ({ id: m.userId === me ? ME : m.userId, name: firstName(m.name || m.handle || ''), me: m.userId === me }));
    return [...list.filter((p) => p.me), ...list.filter((p) => !p.me)];
  }, [c, me]);
  const peopleOf = useCallback((gid) => L.ledgers[gid]?.people || circlePeople, [L.ledgers, circlePeople]);

  /* ── The trips, in the picker's order: under way, coming, earlier, then the purse ── */
  const ids = useMemo(() => L.trips.map((x) => x.place).filter(Boolean), [L.trips]);
  const placeName = usePlaceNames(destinations, ids);
  const j = t('friends.dateJoin');
  const trips = useMemo(() => {
    const list = L.trips.map((x) => {
      const now = underWay(x.start, x.end || x.start, todayIso);
      const earlier = !now && x.end && x.end < todayIso;
      const name = x.purse ? t('f3c.noTrip') : (x.name || placeName(x.place, x.city) || x.city || c?.name || '');
      const img = x.purse ? null : (x.photo ? { url: x.photo } : placeOf(destinations, [x.place])?.photo?.image || null);
      const dates = x.start ? fmtShort(x.start, x.end, lang, j) : '';
      const tileSub = x.purse ? t('f3c.wholeGroup') : now ? t('f3c.nowDay', { n: daysUntil(todayIso, x.start) + 1 }) : x.start ? monthOf(x.start, lang) : '';
      const ledger = L.ledgers[x.groupId];
      const rows = (ledger?.rows || []).map((r) => ({ ...r, day: r.date || '' }))
        .sort((a, b) => (String(b.day) + b.id).localeCompare(String(a.day) + a.id, undefined, { numeric: true }));
      return {
        ...x, id: x.groupId, now, earlier, name, img, tileSub, rows, ledger,
        bandSub: x.purse ? t('f3c.wholeGroup') : dates,
        cents: rows.reduce((n, r) => n + (Math.round(Number(r.cents)) || 0), 0),
      };
    });
    const rank = (x) => (x.purse ? 3 : x.now ? 0 : x.earlier ? 2 : 1);
    return list.sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? String(b.start).localeCompare(String(a.start)) : String(a.start || '9').localeCompare(String(b.start || '9'))));
  }, [L.trips, L.ledgers, L.version, todayIso, lang, j, t, placeName, destinations, c?.name]); // eslint-disable-line react-hooks/exhaustive-deps -- version marks a ledger write
  const purse = trips.find((x) => x.purse) || null;
  // The picker always offers Zonder reis; before its first cost it is not made yet.
  const options = useMemo(() => [
    ...trips.filter((x) => !x.purse),
    purse || { id: PURSE, purse: true, name: t('f3c.noTrip'), tileSub: t('f3c.wholeGroup'), rows: [], cents: 0 },
  ], [trips, purse, t]);
  const tripOf = (id) => options.find((o) => o.id === id) || null;
  const defaultTarget = trips.find((x) => x.now)?.id || purse?.id || PURSE;
  // Opened from the hub's "+": the add sheet at once, on today's trip.
  useEffect(() => { if (L.ready && !L.missing && takeAddOnOpen()) openAdd(); }, [L.ready, L.missing]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = filter === 'all' ? trips : trips.filter((x) => x.id === filter);
  const shownCents = shown.reduce((n, x) => n + x.cents, 0);
  const anyRows = trips.some((x) => x.rows.length);

  /* ── Toast: one at a time, with Undo ── */
  const endToast = useCallback(() => { clearTimeout(toastTimer.current); const cur = toastRef.current; toastRef.current = null; return cur; }, []);
  const showToast = useCallback((text, undo = null) => {
    endToast();
    const next = { id: Date.now(), text, undo };
    toastRef.current = next;
    setToast(next);
    toastTimer.current = setTimeout(() => { endToast(); setToast(null); }, UNDO_MS);
  }, [endToast]);
  useEffect(() => () => endToast(), [endToast]);
  const undoToast = () => { const cur = endToast(); setToast(null); cur?.undo?.(); };
  const failed = () => showToast(t('cst.failed'));
  const closeSheet = useCallback(() => {
    setSheet(null);
    if (speech.current) { speech.current.stop(); speech.current = null; }
  }, []);

  /* ── Writing ── */
  const targetPeople = target && target !== PURSE ? peopleOf(target) : (purse ? peopleOf(purse.id) : circlePeople);
  const pickTarget = (id) => {
    setTarget(id);
    // A payer or a share of someone not on that trip cannot stay.
    const ppl = id !== PURSE ? peopleOf(id) : circlePeople;
    setDraft((d) => ({ ...d, payer: ppl.some((p) => p.id === d.payer) ? d.payer : ME, shares: {} }));
  };
  const lastRow = useMemo(() => {
    const all = trips.flatMap((x) => x.rows);
    return all.sort((a, b) => String(b.at || b.day || '').localeCompare(String(a.at || a.day || '')))[0] || null;
  }, [trips]);
  const light = (key) => {
    clearTimeout(freshTimer.current);
    setFresh(key);
    freshTimer.current = setTimeout(() => setFresh(null), tokenMs('--dur-pulse', 2000));
    window.requestAnimationFrame(() => document.querySelector('.f3c .is-fresh')?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' }));
  };
  const saveDraftOf = async (d, into = null) => {
    if (busy || !c) return;
    const editing = d.editId;
    const where = into || (editing ? d.groupId : target || defaultTarget);
    const ppl = where && where !== PURSE ? peopleOf(where) : circlePeople;
    const id = editing || `${Date.now()}`;
    const stored = draftRow(d, ppl, { id, date: editing ? (d.date || todayIso) : todayIso });
    if (!stored) return;
    const clientId = editing ? d.clientId : `k:${String(c.id).slice(0, 8)}:${id}`;
    const row = { ...stored, clientId };
    setBusy(true);
    let gid = where;
    try {
      if (editing) {
        const r = await L.ledgers[where]?.updateRow(row);
        if (!r || r.unmapped) throw new Error('unmapped');
      } else {
        const r = await L.addTo(where, row);
        if (r?.unmapped) throw new Error('unmapped');
        gid = r.groupId;
      }
    } catch { setBusy(false); failed(); return; }
    setBusy(false);
    haptic('confirm');
    setTab('costs');
    if (filter !== 'all' && filter !== gid) setFilter('all');
    closeSheet();
    setDraft(newDraft());
    light(clientId);
    const undo = editing ? null : () => {
      const led = Lref.current.ledgers[gid];
      const mine = led?.rows.find((x) => x.clientId === clientId);
      if (mine) led.deleteRow(mine.id).catch(failed);
    };
    showToast(t(editing ? 'sp.saved' : 'cst.kept', { amount: eur(stored.cents) }), undo);
  };
  const saveDraft = () => saveDraftOf(draft);
  const deleteRow = async (row, gid) => {
    const led = L.ledgers[gid];
    try { await led.deleteRow(row.id); } catch { failed(); return; }
    haptic('confirm');
    closeSheet();
    showToast(t('sp.deleted'), row.clientId ? () => { Lref.current.ledgers[gid]?.putRow(row).catch(failed); } : null);
  };
  const moveTo = async (row, from, to) => {
    if (busy) return;
    setBusy(true);
    let r = null;
    try { r = await L.moveRow(row, from, to); } catch { r = { failed: true }; }
    setBusy(false);
    if (r?.unmapped) {
      const who = peopleOf(from).find((p) => p.id === r.unmapped[0]);
      showToast(t('f3c.notThere', { name: personName(t, who, peopleOf(from)) }));
      return;
    }
    if (!r?.ok) { failed(); return; }
    haptic('confirm');
    closeSheet();
    if (filter !== 'all') setFilter('all');
    light(r.clientId);
    showToast(t('f3c.moved', { trip: tripOf(r.toId)?.name || t('f3c.noTrip') }), () => { r.undo().then((ok) => { if (!ok) failed(); }).catch(failed); });
  };

  /* ── Opening the add ways ── */
  const openAdd = (into = null) => {
    setTarget(into || (filter !== 'all' ? filter : defaultTarget));
    setDraft(newDraft({ payer: ME }));
    setHeard((h) => ({ ...h, text: '' }));
    setSheet({ kind: 'add' });
  };
  const editDraft = (d, text = '') => {
    setTarget((x) => x || (filter !== 'all' ? filter : defaultTarget));
    setDraft({ ...newDraft({ payer: ME }), ...d });
    setHeard({ text: text || '', state: text ? 'done' : 'idle', which: null, currency: d.currency || 'EUR' });
    setSheet({ kind: 'add' });
  };
  const startListening = () => {
    setHeard({ text: '', state: 'listening', which: null, currency: 'EUR' });
    speech.current = listen(lang, {
      onText: (text) => setHeard((h) => ({ ...h, text })),
      onEnd: (text, err) => {
        speech.current = null;
        const trouble = speechErrKind(err);
        if (!text && trouble !== 'nothing') { setHeard((h) => ({ ...h, text: '', state: 'error', trouble })); return; }
        const got = speechDraft(text, lang, targetPeople);
        if (!got) { setHeard((h) => ({ ...h, text, state: 'empty' })); return; }
        setDraft(got.draft);
        setHeard({ text, state: 'done', which: got.which || null, currency: got.draft.currency });
        setSheet({ kind: got.which ? 'which' : 'add' });
      },
    });
  };
  const openMic = () => {
    if (!speechNoticeSeen()) { setSheet({ kind: 'listen', notice: true }); return; }
    setSheet({ kind: 'listen' });
    startListening();
  };
  const acceptNotice = () => { markSpeechNoticeSeen(); setSheet({ kind: 'listen' }); startListening(); };
  const openCam = () => { setDraft(newDraft({ src: 'scan', cat: 'food' })); setScan(null); setHeard((h) => ({ ...h, text: '' })); setSheet({ kind: 'scan' }); };
  const gotPhoto = async (fileOrBlob) => {
    setScan({ state: 'reading', progress: 0 });
    setSheet({ kind: 'receipt' });
    let blob = fileOrBlob;
    try { blob = await reencode(fileOrBlob); } catch { /* keep the original for reading */ }
    const photoId = await putReceipt(blob);
    setDraft((d) => ({ ...d, photoId }));
    try {
      const { readReceiptText } = await import('../../auth/mytrips/spend/ocr.js');
      const text = await readReceiptText(blob, (status, progress) => setScan((s) => (s?.state === 'reading' ? { ...s, progress } : s)));
      const r = parseReceipt(text);
      setScan({ state: r.lines.length ? 'done' : 'failed', ...r, pick: r.total, dateLabel: r.date || '' });
    } catch {
      setScan({ state: 'failed', lines: [] });
    }
  };
  const receiptNext = (line) => {
    setDraft((d) => {
      const place = scan?.place || '';
      const cat = parseSpeech(place, lang, []).cat || d.cat;
      return { ...d, amount: line ? String(line.cents / 100) : '', currency: scan?.currency || d.currency, desc: place || d.desc, noteOpen: !!place, cat };
    });
    setSheet({ kind: 'add' });
  };

  /* ── Balances: each ledger's own, added up over the trips shown ── */
  const balPeople = useMemo(() => {
    const seen = new Map(circlePeople.map((p) => [p.id, p]));
    for (const x of shown) for (const p of x.ledger?.people || []) if (!seen.has(p.id)) seen.set(p.id, p);
    return [...seen.values()];
  }, [shown, circlePeople]);
  const net = useMemo(() => {
    const out = {};
    for (const x of shown) {
      if (!x.ledger) continue;
      for (const [id, v] of Object.entries(x.ledger.balances())) out[id] = (out[id] || 0) + v;
    }
    return out;
  }, [shown]);
  const owing = shown.map((x) => ({ trip: x, transfers: x.ledger ? kasTransfers(x.ledger.balances()) : [] })).filter((o) => o.transfers.length);
  const balWord = (p, v) => (v === 0 ? t('cst.even') : p.me ? t(v > 0 ? 'cst.getBack' : 'cst.owe') : t(v > 0 ? 'cst.getsBack' : 'cst.owes'));

  // The receipt of the draft in hand (a group ledger keeps no photo).
  const photoUrl = useReceiptUrl(sheet && sheet.kind !== 'detail' ? draft.photoId : null);

  /* ── The head ── */
  const names = circlePeople.map((p) => personName(t, p, circlePeople)).filter(Boolean);
  const head = (
    <SubHead headRef={headRef} title={c?.name || ''} line={listNames(names, lang)} onBack={onBack} center
      backLabel={c ? t('f3c.back', { name: c.name }) : ''} moreLabel={t('tg.more')} moreRef={moreRef}
      onMore={c && L.ready && !L.missing ? () => setMenu(true) : null} />
  );
  if (!c) {
    return (
      <div className="tg-page vr-page fr-page fr-sub-page f3c">
        <SubHead headRef={headRef} title={t('vr.circleGone')} onBack={onBack} />
      </div>
    );
  }
  if (L.missing) {
    return (
      <div className="tg-page vr-page fr-page fr-sub-page f3c" data-testid="f3c-missing">
        {head}
        <p className="f3c-quiet">{t('f3c.missing')}</p>
      </div>
    );
  }

  const [whole, small, tail] = (() => {
    const m = /^(.*\d)([.,]\d{2})(\D*)$/.exec(eur(shownCents));
    return m ? [m[1], m[2], m[3]] : [eur(shownCents), '', ''];
  })();
  const filterName = filter === 'all' ? t('f3c.allTrips') : tripOf(filter)?.name || t('f3c.allTrips');
  const sumHead = (
    <div className="cst-head f3c-head2" data-testid="f3c-head">
      <Tabs label={t('tp.tab.costs')} className="cst-tabs" value={tab} onChange={setTab} panelId="f3c-panel"
        tabs={[{ id: 'costs', label: t('cst.tabCosts') }, { id: 'balances', label: t('cst.tabBalances') }]} />
      {(anyRows || filter !== 'all') && (
        <div className="cst-sum f3c-sum">
          <span className="cst-sum-l">{t('cst.paidSoFar')}</span>
          <b className="cst-paid" data-paid-cents={shownCents}>{whole}{small && <small>{small}</small>}{tail}</b>
        </div>
      )}
      {trips.length > 1 && (
        <Pressable type="button" className="f3c-chip" haptic="tick" aria-haspopup="dialog" data-testid="f3c-filter"
          aria-label={`${t('f3c.showFor')}: ${filterName}`} onClick={() => setSheet({ kind: 'filter' })}>
          <span>{filterName}</span><DownGlyph size={14} />
        </Pressable>
      )}
    </div>
  );

  /* ── Kosten ── */
  const band = (x) => (
    <h3 className={`f3c-band${x.purse ? ' is-purse' : ''}`} id={`f3c-b-${x.id}`}>
      <TripImage trip={x} className="f3c-band-img" />
      {!x.purse && <span className="f3c-band-scrim" aria-hidden="true" />}
      {x.purse && <i className="f3c-purse-mark" aria-hidden="true"><HouseIcon.people size={22} /></i>}
      <span className="f3c-band-tx"><b>{x.name}</b>{x.bandSub && <small>{x.bandSub}</small>}</span>
      <em className="f3c-band-sum num">{eur(x.cents)}</em>
    </h3>
  );
  const isFresh = (r) => Boolean(fresh) && (fresh === r.clientId || fresh === r.id);
  const costsBody = (
    <div className="cst-lines f3c-lines" data-testid="f3c-list">
      {shown.filter((x) => x.rows.length || filter !== 'all').map((x) => (
        <section key={x.id} className="f3c-trip" data-trip={x.id} aria-labelledby={`f3c-b-${x.id}`}>
          {band(x)}
          {x.rows.map((r) => (
            <CostRow key={r.id} row={r} people={peopleOf(x.id)} faces={faces} fresh={isFresh(r)}
              onOpen={(id) => setSheet({ kind: 'detail', gid: x.id, id })} />
          ))}
          {!x.rows.length && <p className="f3c-quiet">{t('cst.none')}</p>}
        </section>
      ))}
    </div>
  );
  const none = !anyRows && filter === 'all';
  const addRow = (className, testId) => (
    <AddRow className={className} testId={testId} people={targetPeople} onAdd={() => openAdd()}
      onSave={(d) => saveDraftOf(d, filter !== 'all' ? filter : defaultTarget)} onEdit={editDraft} />
  );

  /* ── Saldo's ── */
  const balancesBody = (
    <>
      <BalanceAxis people={balPeople} net={net} faces={faces} wordOf={balWord} onPerson={(id) => setSheet({ kind: 'person', id })} />
      {owing.length > 0 ? (
        <Pressable type="button" className="cst-settle" haptic="tick" data-testid="f3c-settle"
          onClick={() => setSheet(owing.length === 1 ? { kind: 'settle', gid: owing[0].trip.id } : { kind: 'settles' })}>
          <span>{t('tg2.settleUp')}</span>
        </Pressable>
      ) : shown.some((x) => x.rows.length) ? <p className="cst-square"><CheckGlyph size={18} />{t('sp.allSquare')}</p> : null}
    </>
  );

  /* ── Sheets ── */
  const detailTrip = sheet?.kind === 'detail' || sheet?.kind === 'move' ? trips.find((x) => x.id === sheet.gid) : null;
  const detailRow = detailTrip ? detailTrip.rows.find((r) => r.id === sheet.id) : null;
  const nameIn = (gid) => (id) => personName(t, peopleOf(gid).find((p) => p.id === id), peopleOf(gid));
  let body = null;
  let label = '';
  if (sheet?.kind === 'add') {
    const editing = Boolean(draft.editId);
    const into = editing ? draft.groupId : target || defaultTarget;
    const intoName = tripOf(into)?.name || t('f3c.noTrip');
    label = t(editing ? 'cst.editCost' : 'cst.add');
    body = (
      <AddSheet draft={draft} setDraft={setDraft} people={editing ? peopleOf(into) : targetPeople} faces={faces} last={editing ? null : lastRow} busy={busy}
        goLabel={editing ? t('cst.saveThis') : t('f3c.addTo', { trip: intoName })} photoUrl={draft.src === 'scan' ? photoUrl : null}
        title={label} onSay={!editing && hasMic ? openMic : null} onScan={!editing ? openCam : null}
        top={editing ? null : <TripTiles options={options} value={into} onPick={pickTarget} label={t('f3c.whichTrip')} />}
        heard={draft.src === 'mic' && heard.text ? { text: heard.text, onAgain: openMic } : null}
        onAgain={() => { setDraft({ ...draftOf(lastRow, targetPeople, lang), editId: null, photoId: null, src: 'hand', clientId: null }); setSheet({ kind: 'confirm' }); }}
        onNext={saveDraft} />
    );
  } else if (sheet?.kind === 'confirm') {
    label = t('sp.check');
    body = <ConfirmSheet draft={draft} people={targetPeople} faces={faces} photoUrl={photoUrl} onEdit={() => setSheet({ kind: 'add' })} onSave={saveDraft} />;
  } else if (sheet?.kind === 'detail' && detailRow) {
    const led = detailTrip.ledger;
    const ppl = peopleOf(detailTrip.id);
    const canDel = Boolean(led?.caps.del(detailRow));
    const canEdit = Boolean(led?.canEdit?.(detailRow));
    label = detailRow.desc || t(`sp.cat_${detailRow.cat}`);
    body = (
      <DetailSheet row={detailRow} people={ppl} faces={faces} photoUrl={null} dayLabel={detailRow.day ? fmtShort(detailRow.day, null, lang, j) : ''}
        onDelete={canDel ? () => deleteRow(detailRow, detailTrip.id) : null}
        onEdit={canEdit ? () => { setDraft({ ...draftOf(detailRow, ppl, lang), groupId: detailTrip.id }); setSheet({ kind: 'add' }); } : null}
        extra={canDel && options.length > 1 ? (
          <Pressable type="button" className="sp-ob f3c-move" haptic="tick" data-testid="f3c-move" onClick={() => setSheet({ kind: 'move', gid: detailTrip.id, id: detailRow.id })}>
            <HouseIcon.next size={16} />{t('f3c.move')}
          </Pressable>
        ) : null} />
    );
  } else if (sheet?.kind === 'move' && detailRow) {
    label = t('f3c.moveTitle');
    body = (
      <div className="f3c-movesheet" aria-busy={busy || undefined}>
        <h2 className="sp-ctitle">{label}</h2>
        <p className="f3c-move-what"><b>{detailRow.desc || t(`sp.cat_${detailRow.cat}`)}</b><span>{eur(detailRow.cents)}</span></p>
        <TripTiles options={options} value={null} skip={detailTrip.id} label={label} onPick={(to) => moveTo(detailRow, detailTrip.id, to)} />
      </div>
    );
  } else if (sheet?.kind === 'filter') {
    label = t('f3c.showFor');
    const pick = (id) => { setFilter(id); closeSheet(); };
    body = (
      <div className="f3c-filters" role="group" aria-label={label}>
        <h2 className="sp-ctitle">{label}</h2>
        {[{ id: 'all', name: t('f3c.allTrips'), cents: trips.reduce((n, x) => n + x.cents, 0) }, ...trips].map((x) => (
          <Pressable key={x.id} type="button" className="f3c-frow" aria-pressed={filter === x.id} haptic="tick" onClick={() => pick(x.id)}>
            <span>{x.name}</span><b className="num">{eur(x.cents)}</b>{filter === x.id && <CheckGlyph size={18} />}
          </Pressable>
        ))}
      </div>
    );
  } else if (sheet?.kind === 'all') {
    label = t('sp.allSpends');
    const all = trips.flatMap((x) => x.rows.map((r) => ({ ...r, gid: x.id })));
    body = <AllSheet rows={all} people={circlePeople} faces={faces} dayLabel={(iso) => (iso ? fmtShort(iso, null, lang, j) : '')}
      onOpen={(id) => { const r = all.find((x) => x.id === id); if (r) setSheet({ kind: 'detail', gid: r.gid, id }); }} />;
  } else if (sheet?.kind === 'settles') {
    label = t('f3c.settleTitle');
    body = (
      <div className="f3c-filters">
        <h2 className="sp-ctitle">{label}</h2>
        <p className="f3c-note">{t('f3c.settleNote')}</p>
        {owing.map((o) => (
          <Pressable key={o.trip.id} type="button" className="f3c-frow" haptic="tick" onClick={() => setSheet({ kind: 'settle', gid: o.trip.id })}>
            <span>{o.trip.name}<small>{t('f3c.toSettle', { n: o.transfers.length })}</small></span><ChevGlyph size={18} />
          </Pressable>
        ))}
      </div>
    );
  } else if (sheet?.kind === 'settle') {
    const x = trips.find((y) => y.id === sheet.gid);
    const led = x?.ledger;
    const ppl = peopleOf(sheet.gid);
    const nameOf = nameIn(sheet.gid);
    const transfers = led ? kasTransfers(led.balances()) : [];
    label = `${t('tg2.settleUp')}, ${x?.name || ''}`;
    body = led ? (
      <>
        <h2 className="sp-ctitle f3c-settle-h">{x.name}</h2>
        <SettleUp transfers={transfers} people={ppl} faces={faces} nameOf={nameOf} byId={(id) => ppl.find((p) => p.id === id)}
          canMark={(tr) => tr.from === ME || tr.to === ME}
          onPay={async (tr) => {
            let entry = null;
            try { entry = await led.markPaid(tr); } catch { failed(); return null; }
            if (entry?.notYours) return null;
            return { entryId: entry?.id || null };
          }}
          onUndo={async (id) => { try { await led.unmarkPaid(id); } catch { failed(); return false; } haptic('tick'); return true; }}
          bellFor={(tr) => (tr.from === ME ? null : {
            label: t('cst5.remind', { name: nameOf(tr.from) }),
            onClick: async () => {
              const text = t('cst5.remindText', { from: nameOf(tr.from), to: nameOf(tr.to), eur: eur(tr.cents), trip: x.name });
              try { if (navigator.share) { await navigator.share({ text }); return; } await navigator.clipboard.writeText(text); showToast(t('sp.copied')); } catch { /* closed */ }
            },
          })}
          linkFor={(tr) => {
            const link = tr.from === ME ? led.payLinks?.get?.(tr.to) || '' : '';
            return link ? { href: link, label: t('cst.payWith', { site: payHost(link) || t('sp.pay') }), aria: t('sp.payAria', { name: nameOf(tr.to), amount: eur(tr.cents) }) } : null;
          }} />
        {transfers.length === 0 && <p className="cst-square"><CheckGlyph size={18} />{t('sp.allSquare')}</p>}
      </>
    ) : null;
  } else if (sheet?.kind === 'person') {
    const p = balPeople.find((q) => q.id === sheet.id);
    const name = personName(t, p, balPeople);
    label = t('cst.whoPaidWhat', { name });
    body = p ? (
      <div className="cst-ps">
        <h2 className="sp-ctitle cst-ps-h"><Face person={p} people={balPeople} faces={faces} size="md" />{label}</h2>
        {shown.filter((x) => x.ledger && x.rows.length).map((x) => (
          <div key={x.id} className="cst-sumr"><span>{x.name}</span><Signed cents={x.ledger.balances()[sheet.id] || 0} /></div>
        ))}
        <div className="cst-sumr is-fin"><span>{balWord(p, net[sheet.id] || 0)}</span><Signed cents={net[sheet.id] || 0} /></div>
      </div>
    ) : null;
  } else if (sheet?.kind === 'listen') {
    label = t('sp.sayIt');
    body = <ListenSheet notice={!!sheet.notice} heard={heard.text} state={heard.state} trouble={heard.trouble} exampleName={targetPeople.find((q) => !q.me && q.name)?.name || ''}
      onStart={acceptNotice} onStop={() => speech.current?.stop()} onRetry={startListening}
      onType={() => { speech.current?.stop(); speech.current = null; setDraft(newDraft({ payer: ME })); setSheet({ kind: 'add' }); }}
      onScan={() => { speech.current?.stop(); speech.current = null; openCam(); }} />;
  } else if (sheet?.kind === 'which') {
    label = t('sp.which');
    body = <WhichSheet heard={heard.text} which={heard.which || []} currency={heard.currency}
      onPick={(a) => { setDraft((d) => withAmount(d, a, lang)); setSheet({ kind: 'add' }); }}
      onType={() => { setDraft((d) => ({ ...d, amount: '' })); setSheet({ kind: 'add' }); }} />;
  } else if (sheet?.kind === 'scan') {
    label = t('sp.cam');
    body = <ScanSheet onShot={gotPhoto} onFile={gotPhoto} />;
  } else if (sheet?.kind === 'receipt' && scan) {
    label = t('sp.onReceipt');
    body = <ReceiptSheet scan={scan} photoUrl={photoUrl} onPick={(i) => setScan((s) => ({ ...s, pick: i }))} onNext={receiptNext} />;
  }

  const layers = (
    <>
      {sheet && body && createPortal(
        <div className="cst-layer f3c-layer">
          <Sheet kind={sheet.kind} dark={sheet.kind === 'scan'} label={label} onClose={closeSheet}>{body}</Sheet>
        </div>,
        document.body,
      )}
      {toast && createPortal(
        <DarkLine className="cst-toast" key={toast.id} text={toast.text} undoLabel={t('saved.undo')}
          onUndo={toast.undo ? undoToast : null} onClose={() => { endToast(); setToast(null); }} />,
        document.body,
      )}
    </>
  );
  if (embed === 'add') return <>{addRow('f4-hub-addrow', 'f4-hub-add')}{layers}</>;

  return (
    <div className="tg-page vr-page fr-page fr-sub-page f3c" data-testid="f3c">
      {head}
      <div className="cst f3c-cst is-group" data-ledger="circle" aria-busy={!L.ready || undefined}>
        {sumHead}
        <div id="f3c-panel" role="tabpanel" className="cst-panel" data-pane={tab}>
          {tab === 'costs' ? costsBody : balancesBody}
          {none && L.ready && <NoCosts>{addRow('cst-none-add', 'f3c-none-add')}</NoCosts>}
        </div>
        {!(tab === 'costs' && none) && addRow('cst-bar-pin', 'f3c-pin')}
      </div>
      {menu && (
        <MenuSheet title={c.name} labelId="f3c-menu-h" onClose={() => { setMenu(false); moreRef.current?.focus?.(); }}>
          <MenuRow icon={<HouseIcon.list size={20} />} onClick={() => { setMenu(false); setSheet({ kind: 'all' }); }}>{t('sp.allSpends')}</MenuRow>
          {owing.length > 0 && (
            <MenuRow icon={<HouseIcon.euro size={20} />} onClick={() => { setMenu(false); setSheet(owing.length === 1 ? { kind: 'settle', gid: owing[0].trip.id } : { kind: 'settles' }); }}>
              {t('tg2.settleUp')}
            </MenuRow>
          )}
        </MenuSheet>
      )}
      {layers}
    </div>
  );
}

export default CircleCosts;

/*
 * The trip's Costs tab (K1 reel tabs v2, G15 phase 2, build-plan-costs.md
 * commit 3; the approved comp checkpoint-d23 round 5). One place for the
 * estimate and what was really paid, and for sharing costs between people,
 * reachable on every day of the trip and offline for the phone ledger.
 *
 *   head      Paid so far (the one figure, lib/costs/paidSoFar.js), for the
 *             group or a person, against the estimate, and one bar; then one
 *             line where you stand (K1 trip overview, comp v2 section 3):
 *             "You pay Sam" and the amount on a terracotta tint, or a quiet green line
 *             with a sign and a word, each with Settle up
 *   Costs     one list, Tricount-like (comp v2): the costs added, newest on
 *             top; a part paid in the plan itself; a part not paid yet with
 *             its estimate, a dashed mark and "estimate". All spending (by
 *             day). On a trip day "Spending per day" folds out the day totals
 *             and today's food against the plan (the old day rail and food
 *             tiles, one tap away); the estimate line by line folds out too
 *   estimate  "of ... estimate" by the figure opens a sheet with a line for
 *             each part of the plan: its estimate, what is paid on it, and
 *             the same door a tap opened
 *   Balances  a row a person: a signed figure and a word, green gets back,
 *             red owes (the one place those colours are used); a tap shows
 *             who paid what; Settle up opens the fewest payments; a trip of a
 *             Friends group links to that group in Vrienden
 *   pinned    the add row (auth/mytrips/spend/AddRow.jsx, K1 trip overview
 *             phase 3): Add a cost, hold to talk, scan (both read on this
 *             phone, no server)
 *   ask       a door from outside (My trips' card), taken once per n:
 *             { kind: 'add' | 'mic' | 'scan', n } opens that way;
 *             { kind: 'save', draft, n } keeps a cost spoken or scanned on
 *             the card (once the ledger has loaded) and shows it on top;
 *             { kind: 'edit', draft, heard, n } opens it in the add sheet
 *
 * The rows live in one of three ledgers behind one interface
 * (costs/useLedger.js): the phone's own, or a Friends group's when the
 * costs were moved there. Every add, save, delete, payment and nudge offers
 * Undo where the ledger can take it back.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../../i18n/index.jsx';
import { Tabs, DarkLine } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { NotYet } from '../../../components/ui/StateBlock.jsx';
import { CarIcon, ChevronRightIcon, ExternalIcon } from '../../../components/Icons.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { countWord } from '../../finder/finderText.js';
import { formatMoney } from '../../../lib/money.js';
import { haptic } from '../../../lib/haptics.js';
import { scrollBehavior, tokenMs } from '../../../lib/motion.js';
import { daysUntil } from '../../../lib/myTrips.js';
import { parseSpeech, parseReceipt } from '../../../lib/spend/parse.js';
import { ME, mineOnDay } from '../../../lib/spend/model.js';
import { useBalances } from './useTripCosts.js';
import { groupOfPlan } from '../../../costs/pickBackend.js';
import { openVrienden } from '../../../together/openVrienden.js';
import { clientIdOf } from '../../../lib/costs/ledger.js';
import { costLines, personSums, balanceSide, underWay } from '../../../lib/costs/costsView.js';
import { readCrew, writeCrew, namedCrew, MAX_CREW } from '../../../auth/tripCrew.js';
import { CrewBar, UNDO_MS } from '../../../auth/mytrips/parts.jsx';
import { Face, SpendRow, eur, personName } from '../../../auth/mytrips/spend/parts.jsx';
import {
  Sheet, AddSheet, ConfirmSheet, DetailSheet, AllSheet, NudgeSheet, ListenSheet, WhichSheet, ScanSheet, ReceiptSheet, Go,
  draftRow,
} from '../../../auth/mytrips/spend/SpendSheets.jsx';
import { CheckGlyph, ChevGlyph, DownGlyph, ArrowGlyph } from '../../../auth/mytrips/spend/icons.jsx';
import { shiftIso, newDraft, draftOf, useReceiptUrl, speechDraft, withAmount } from '../../../auth/mytrips/spend/drafts.js';
import { AddRow } from '../../../auth/mytrips/spend/AddRow.jsx';
import { fetchMyPayLink, payHost } from '../../../auth/groupExpenses.js';
import { putReceipt, deleteReceipt, reencode } from '../../../auth/mytrips/spend/receiptStore.js';
import { readFaces, saveFace, speechNoticeSeen, markSpeechNoticeSeen, speechRecognition, listen, speechErrKind } from '../../../auth/mytrips/spend/device.js';
import { ShareCostsSheet } from './ShareCostsSheet.jsx';
import '../../../styles/72-spend.css';
import '../../../styles/73-costs.css';

const NUDGE_COOLDOWN_MS = 48 * 3600 * 1000;
// The list's first lines; the rest wait in All spending.
const LIST_MAX = 6;
const LINE_LABEL = {
  travel: 'tp.tile.flights', around: 'tp.tile.around', stay: 'tp.tile.stay', food: 'tp.tile.food',
  activities: 'sp.cat_activities', other: 'sp.cat_other',
};
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** A signed figure with its word: green gets back, red owes, never colour alone. */
export function Signed({ cents, word, className = '' }) {
  const side = balanceSide(cents);
  const sign = side === 'plus' ? '+' : side === 'minus' ? '−' : '';
  return (
    <b className={`cst-sg is-${side} ${className}`.trim()} data-side={side}>
      <span className="cst-sg-n">{`${sign}${eur(Math.abs(cents))}`}</span>
      {word && <small>{word}</small>}
    </b>
  );
}

/**
 *   costs        useTripCosts()'s result
 *   priced       quoteTrip()'s result
 *   head         the party size; per, onPer the page's unit choice
 *   planKey      the trip's plan key (faces, receipts and client ids)
 *   title, tripStart, tripEnd, stopDetails   the trip
 *   onLine(k)    a plan line's own door (the flight sheet, the spending, the receipt line)
 *   estimate     the estimate's own controls (budget, open jaw, notes, Add what you paid) and the receipt
 *   today        an ISO date to read as today (tests); else the device's
 */
export function CostsTab({
  costs, priced = null, head = 1, per = 'group', onPer, planKey, title = '', tripStart = null, tripEnd = null,
  stopDetails = [], onLine = null, estimate = null, today = null, addReq = 0, onAddOpened = null,
  shareReq = 0, onShareOpened = null, ask = null, onAskTaken = null,
}) {
  const { t, lang } = useI18n();
  const { ledger, kind, rows, people, psf, extras, save, me, loading } = costs;
  // A locked link ledger (or a person its owner paused) reads and never writes (079).
  const readOnly = Boolean(ledger.state?.locked || ledger.state?.inactive);
  const todayIso = today || isoToday();
  const yesterdayIso = shiftIso(todayIso, -1);
  const onTrip = underWay(tripStart, tripEnd, todayIso);
  const others = people.filter((p) => !p.me);
  const div = per === 'person' ? Math.max(1, head) : 1;
  const kas = extras.kas || { settled: [], nudged: {}, remind: {} };
  const [tab, setTab] = useState('costs');
  const [estOpen, setEstOpen] = useState(false);
  const [daysOpen, setDaysOpen] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [draft, setDraft] = useState(newDraft);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [heard, setHeard] = useState({ text: '', state: 'idle', which: null, currency: 'EUR' });
  const [scan, setScan] = useState(null);
  const [faces, setFaces] = useState(() => readFaces(planKey));
  const faceInput = useRef(null);
  const faceFor = useRef(null);
  const speech = useRef(null);
  const toastTimer = useRef(0);
  const toastRef = useRef(null);
  const freshTimer = useRef(0);
  useEffect(() => () => clearTimeout(freshTimer.current), []);
  const hasMic = !!speechRecognition();
  const [payLink, setPayLink] = useState('');
  useEffect(() => {
    if (!me) return undefined;
    let live = true;
    fetchMyPayLink(me).then((r) => { if (live) setPayLink(r.url || ''); }).catch(() => {});
    return () => { live = false; };
  }, [me]);
  useEffect(() => { setFaces(readFaces(planKey)); }, [planKey]);

  /* ── Toast: one at a time, Undo; its expiry (a receipt deleted for good) runs once. ── */
  const endToast = useCallback((runExpire) => {
    clearTimeout(toastTimer.current);
    const cur = toastRef.current;
    toastRef.current = null;
    if (runExpire && cur?.expire) cur.expire();
    return cur;
  }, []);
  const showToast = useCallback((text, undo = null, expire = null) => {
    endToast(true);
    const next = { id: Date.now(), text, undo, expire };
    toastRef.current = next;
    setToast(next);
    toastTimer.current = setTimeout(() => { endToast(true); setToast(null); }, UNDO_MS);
  }, [endToast]);
  useEffect(() => () => endToast(true), [endToast]);
  const undoToast = () => {
    const cur = endToast(false);
    setToast(null);
    // The dark line's Undo gives the one tick.
    cur?.undo?.();
  };
  const closeSheet = useCallback(() => {
    setSheet(null);
    if (speech.current) { speech.current.stop(); speech.current = null; }
  }, []);
  const failed = () => showToast(t('cst.failed'));

  /* ── The figures ── */
  const lines = useMemo(() => costLines(priced, psf, { div }), [priced, psf, div]);
  const settled = ledger.settled || [];
  const sharedRows = rows.filter((r) => !r.priv && !r.legacy && !r.mirror);
  // One hook for the balances, read by My trips' money block too.
  const { net, transfers, myNet } = useBalances(costs);
  const byId = (id) => people.find((p) => p.id === id);
  const nameOf = (id) => personName(t, byId(id), people);
  const nudgedRecently = (id) => Date.now() - (kas.nudged?.[id] || 0) < NUDGE_COOLDOWN_MS;
  const remindDue = (id) => (kas.remind?.[id] || Infinity) <= Date.now();
  const inbound = transfers.filter((x) => x.to === ME);
  const doneCount = settled.length;
  const totalCount = doneCount + transfers.length;
  const payLinkOf = (id) => (kind === 'group' ? ledger.payLinks?.get?.(id) : byId(id)?.payLink) || '';

  /* ── Days (Today and Yesterday by name, as Spending had them) ── */
  const dayLabel = useCallback((iso) => {
    if (iso === todayIso) return t('sp.tabToday');
    if (iso === yesterdayIso) return t('sp.yesterday');
    if (tripStart && iso) return t('sp.dayN', { n: daysUntil(iso, tripStart) + 1 });
    return iso || '';
  }, [t, todayIso, yesterdayIso, tripStart]);
  const nights = stopDetails.reduce((n, s) => n + (s.nights || 0), 0);
  const dayNum = onTrip && tripStart ? daysUntil(todayIso, tripStart) + 1 : 0;
  const dayTotals = useMemo(() => {
    if (!onTrip || !tripStart || dayNum < 1) return [];
    // The days so far, today first: what you spent on each (your share).
    return Array.from({ length: dayNum }, (_, i) => {
      const iso = shiftIso(tripStart, i);
      return { iso, cents: mineOnDay(rows, iso).cents };
    }).reverse();
  }, [onTrip, rows, tripStart, dayNum]);
  const plannedFood = Number.isFinite(priced?.parts?.days) && priced.parts.days > 0 && nights > 0
    ? priced.parts.days / nights / Math.max(1, head) : null;
  const foodToday = (mineOnDay(rows, todayIso).byCat.food || 0) / 100;

  /* ── Writing ── */
  const lastRow = useMemo(() => rows.filter((r) => !r.legacy).sort((a, b) => Number(b.id) - Number(a.id))[0] || null, [rows]);
  const saveDraft = () => saveDraftOf(draft);
  // A draft from the add sheet, or one the add row heard or read (and My trips' card sent).
  const saveDraftOf = async (d) => {
    const editing = d.editId;
    const id = editing || `${Date.now()}`;
    const stored = draftRow(d, people, { id, date: editing ? (d.date || todayIso) : todayIso });
    if (!stored || busy) return;
    if (d.about) stored.about = d.about;
    const shared = kind === 'phone' ? stored : { ...stored, clientId: editing ? d.clientId : clientIdOf(planKey, id) };
    const before = editing ? (extras.expenses || []).find((x) => String(x.id) === String(editing)) : null;
    setBusy(true);
    // The phone writes at once, so its haptic stays inside the tap; a shared
    // ledger answers later, and only a save that landed is felt.
    const write = editing ? ledger.updateRow(shared) : ledger.putRow(shared);
    if (kind === 'phone') haptic('confirm');
    try {
      const r = await write;
      if (r?.unmapped) { setBusy(false); failed(); return; }
    } catch { setBusy(false); failed(); return; }
    setBusy(false);
    if (kind !== 'phone') haptic('confirm');
    // The save lands on Costs with its line on top, lit for a moment (K1 trip
    // overview, decision phase 2 point 3): a shared ledger's row is found by
    // the client id it was written with, its own id comes from the server.
    clearTimeout(freshTimer.current);
    setFresh(kind === 'phone' ? id : shared.clientId || null);
    // Lit as long as its CSS glow (--dur-pulse), so a tab switch does not light it again.
    freshTimer.current = setTimeout(() => setFresh(null), tokenMs('--dur-pulse', 2000));
    setTab('costs');
    closeSheet();
    setDraft(newDraft());
    window.requestAnimationFrame(() => document.querySelector('.cst .is-fresh')?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' }));
    let undo = null;
    if (kind === 'phone') {
      undo = editing && before ? () => ledger.updateRow(before) : !editing ? () => {
        ledger.deleteRow(id);
        if (stored.photoId) deleteReceipt(stored.photoId);
      } : null;
    } else if (!editing) {
      undo = () => {
        const mine = ledger.rows.find((x) => x.clientId === shared.clientId);
        if (mine) ledger.deleteRow(mine.id).catch(failed);
      };
    }
    showToast(t(editing ? 'sp.saved' : 'cst.kept', { amount: eur(stored.cents) }), undo);
  };
  const deleteRow = async (row) => {
    const gone = kind === 'phone' ? (extras.expenses || []).find((x) => String(x.id) === String(row.id)) : null;
    const write = ledger.deleteRow(row.id);
    if (kind === 'phone') haptic('confirm');
    try { await write; } catch { failed(); return; }
    if (kind !== 'phone') haptic('confirm');
    closeSheet();
    const undo = kind === 'phone' && gone ? () => ledger.putRow(gone)
      : kind === 'group' && row.clientId ? () => ledger.putRow(row).catch(failed) : null;
    showToast(t('sp.deleted'), undo, () => { if (gone?.photoId) deleteReceipt(gone.photoId); });
  };
  const markPaid = async (tr) => {
    let entry = null;
    const write = ledger.markPaid(tr);
    if (kind === 'phone') haptic('confirm');
    try { entry = await write; } catch { failed(); return; }
    if (entry?.notYours) return;
    if (kind !== 'phone') haptic('confirm');
    const left = transfers.filter((x) => !(x.from === tr.from && x.to === tr.to)).length;
    const undo = entry?.id ? () => ledger.unmarkPaid(entry.id) : null;
    if (left === 0) { endToast(true); setToast(null); setSheet({ kind: 'done', tr, undo }); } else showToast(t('sp.paidToast'), undo);
  };
  // Undo of a payment made earlier (Payments made): the phone puts it back on
  // Undo; a group removal is final, as the group's own Undo after Mark as paid.
  const unmark = async (s) => {
    const write = ledger.unmarkPaid(s.id);
    haptic('confirm');
    try { await write; } catch { failed(); return; }
    showToast(t('cst.payUndone'), kind === 'phone' ? () => ledger.markPaid({ from: s.from, to: s.to, cents: s.cents }) : null);
  };
  const nudgeDone = (list) => ({ way, remind }) => {
    const before = extras.kas || kas;
    const at = Date.now();
    const nudged = { ...(before.nudged || {}) };
    const rem = { ...(before.remind || {}) };
    list.forEach((x) => { nudged[x.from] = at; if (remind) rem[x.from] = at + NUDGE_COOLDOWN_MS; else delete rem[x.from]; });
    save({ kas: { ...before, nudged, remind: rem } });
    haptic('tick');
    closeSheet();
    showToast(way === 'copy' ? t('sp.copied') : way === 'share' ? t('sp.nudged') : t('sp.nudgedVia', { way }), () => save({ kas: before }));
  };

  /* ── The crew (who shares), the same list My trips edits ── */
  const crew = readCrew(extras, { memory: extras.memory });
  const crewBar = kind === 'phone' ? (
    <CrewBar crew={crew} friends={[]}
      onAdd={(member) => { if (namedCrew(crew).length < MAX_CREW) save(writeCrew(extras, [...crew, member])); }}
      onRemove={(i) => {
        const before = crew;
        save(writeCrew(extras, crew.filter((_, j) => j !== i)));
        showToast(t('sp.deleted'), () => save(writeCrew(extras, before)));
      }} />
  ) : null;

  /* ── Opening the add ways ── */
  const openAdd = () => { setDraft(newDraft({ payer: ME })); setHeard((h) => ({ ...h, text: '' })); setSheet({ kind: 'add' }); };
  // The trip page's pinned Add a cost (trip days, another tab) lands here with the add sheet open.
  useEffect(() => {
    if (!addReq) return;
    openAdd();
    onAddOpened?.();
  }, [addReq]); // eslint-disable-line react-hooks/exhaustive-deps -- one request, one sheet
  // More's "Share these costs" (the trip page's menu, as the comp has it).
  useEffect(() => {
    if (!shareReq) return;
    setSheet({ kind: 'share' });
    onShareOpened?.();
  }, [shareReq]); // eslint-disable-line react-hooks/exhaustive-deps -- one request, one sheet
  const shareDone = (g) => {
    closeSheet();
    showToast(t('cst.sharedWith', { group: g.title }), () => {
      costs.unshare().then((r) => { if (r?.refused) failed(); }).catch(failed);
    });
  };
  const takeBack = async () => {
    try {
      const r = await costs.unshare();
      if (r?.refused) { failed(); return; }
    } catch { failed(); return; }
    haptic('confirm');
    showToast(t('cst.backOnPhone'));
  };
  const openRow = (id) => setSheet({ kind: 'detail', id });
  const startListening = () => {
    setHeard({ text: '', state: 'listening', which: null, currency: 'EUR' });
    speech.current = listen(lang, {
      onText: (text) => setHeard((h) => ({ ...h, text })),
      onEnd: (text, err) => {
        speech.current = null;
        // A blocked mic or Dictation off says so (it read "nothing heard" before, analysis.md point 3).
        const trouble = speechErrKind(err);
        if (!text && trouble !== 'nothing') { setHeard((h) => ({ ...h, text: '', state: 'error', trouble })); return; }
        const got = speechDraft(text, lang, people);
        if (!got) { setHeard((h) => ({ ...h, text, state: 'empty' })); return; }
        const d = got.draft;
        setDraft(d);
        if (got.which) { setHeard({ text, state: 'done', which: got.which, currency: d.currency }); setSheet({ kind: 'which' }); } else {
          setHeard({ text, state: 'done', which: null, currency: d.currency });
          setSheet({ kind: 'add' });
        }
      },
    });
  };
  const openMic = () => {
    if (!speechNoticeSeen()) { setSheet({ kind: 'listen', notice: true }); return; }
    // Speech starts inside the tap (Safari needs the gesture).
    setSheet({ kind: 'listen' });
    startListening();
  };
  const acceptNotice = () => { markSpeechNoticeSeen(); setSheet({ kind: 'listen' }); startListening(); };
  const pickWhich = (a) => setDraft((d) => withAmount(d, a, lang));
  const openCam = () => { setDraft(newDraft({ src: 'scan', cat: 'food' })); setScan(null); setHeard((h) => ({ ...h, text: '' })); setSheet({ kind: 'scan' }); };
  // The add row's Change (or Type it): its draft in the add sheet, with what was heard.
  const editDraft = (d, text = '') => {
    setDraft({ ...newDraft({ payer: ME }), ...d });
    setHeard({ text: text || '', state: text ? 'done' : 'idle', which: null, currency: d.currency || 'EUR' });
    setSheet({ kind: 'add' });
  };
  // My trips' card asked for one of the three ways. The ask rides with the
  // open itself and carries its own count, so every tap opens its sheet, also
  // when this tab already shows the trip (it used to be a module variable
  // read only when the plan key changed, and a second tap opened nothing).
  const askTaken = useRef(0);
  useEffect(() => {
    if (!ask?.n) return;
    // A cost to keep waits for the trip's own ledger: loaded (a group's, not
    // the phone's), and on the trip's plan key, not the draft's the page shows
    // for a moment while the plan loads (a save there was wiped with the draft).
    if (ask.draft && (loading || (ask.planKey && ask.planKey !== planKey))) return;
    // Once per ask (dev's StrictMode runs an effect twice: a cost was kept twice).
    if (askTaken.current === ask.n) return;
    askTaken.current = ask.n;
    onAskTaken?.();
    if (readOnly) { if (ask.draft) failed(); return; }
    setTab('costs');
    // After this commit: the page's store listens from its own effect, which
    // runs after this one, and a save before it was never read back.
    if (ask.kind === 'save' && ask.draft) { const d = ask.draft; window.setTimeout(() => saveDraftOf(d), 0); }
    else if (ask.kind === 'edit' && ask.draft) editDraft(ask.draft, ask.heard);
    else if (ask.kind === 'scan') openCam();
    else if (ask.kind === 'mic' && hasMic) openMic();
    else openAdd();
  }, [ask?.n, loading, planKey]); // eslint-disable-line react-hooks/exhaustive-deps -- one ask, one sheet
  const gotPhoto = async (fileOrBlob) => {
    setScan({ state: 'reading', progress: 0 });
    setSheet({ kind: 'receipt' });
    let blob = fileOrBlob;
    try { blob = await reencode(fileOrBlob); } catch { /* keep the original for reading */ }
    const photoId = await putReceipt(blob);
    setDraft((d) => ({ ...d, photoId }));
    try {
      const { readReceiptText } = await import('../../../auth/mytrips/spend/ocr.js');
      const text = await readReceiptText(blob, (status, progress) => setScan((s) => (s?.state === 'reading' ? { ...s, progress } : s)));
      const r = parseReceipt(text);
      const dateLabel = r.date === todayIso ? t('sp.today') : r.date ? dayLabel(r.date) : '';
      setScan({ state: r.lines.length ? 'done' : 'failed', ...r, pick: r.total, dateLabel });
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
  const pickFace = (id) => { faceFor.current = id; faceInput.current?.click(); };
  const faceChosen = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !faceFor.current) return;
    try {
      const url = await saveFace(planKey, faceFor.current, f);
      setFaces((m) => ({ ...m, [faceFor.current]: url }));
    } catch { /* a photo that does not decode is left out */ }
  };

  const detailRow = sheet?.kind === 'detail' ? rows.find((r) => r.id === sheet.id) : null;
  const photoId = sheet?.kind === 'detail' ? detailRow?.photoId : draft.photoId;
  const photoUrl = useReceiptUrl(sheet ? photoId : null);

  /* ── The head ── */
  // The estimate's parts live in a sheet behind the figure's own line.
  const estParts = lines.some((l) => l.estCents != null || l.notYet || l.paidCents > 0);
  const estCents = psf.estimateCents;
  const pct = estCents > 0 ? Math.min(100, Math.round((psf.paidCents / estCents) * 1000) / 10) : 0;
  const estText = estCents != null ? formatMoney(estCents / 100, { precision: 'whole', locale: lang }) : '';
  const settleWord = transfers.length === 1
    ? t('cst.onePay', { line: transfers[0].from === ME ? t('cst.youPayLine', { to: nameOf(transfers[0].to), eur: eur(transfers[0].cents) })
      : transfers[0].to === ME ? t('cst.paysYouLine', { from: nameOf(transfers[0].from), eur: eur(transfers[0].cents) })
        : t('cst.paysLine', { from: nameOf(transfers[0].from), to: nameOf(transfers[0].to), eur: eur(transfers[0].cents) }) })
    : t('cst.nPay', { n: transfers.length });
  // A name only when one payment settles you, as My trips' money block says it.
  const mineTr = transfers.filter((x) => x.from === ME || x.to === ME);
  const standWho = mineTr.length === 1 ? nameOf(mineTr[0].from === ME ? mineTr[0].to : mineTr[0].from) : '';
  const forWord = t('tp.dock.for', { n: countWord(t, head) });
  const unitGroup = forWord.charAt(0).toUpperCase() + forWord.slice(1);
  const head2 = (
    <div className="cst-head" data-testid="cst-head">
      <div className="cst-head-r">
        <span className="cst-lbl">{t('cst.paidSoFar')}</span>
        {head > 1 && onPer && (
          <label className="cst-unit cst-per">
            <span aria-hidden="true">{per === 'person' ? t('tp.forPerson') : unitGroup}</span><DownGlyph size={14} />
            <select aria-label={t('tp.showFor')} value={per} onChange={(e) => { haptic('tick'); onPer(e.target.value); }}>
              <option value="group">{unitGroup}</option>
              <option value="person">{t('tp.forPerson')}</option>
            </select>
          </label>
        )}
      </div>
      <p className="cst-fig">
        <b className="cst-paid" data-paid-cents={psf.paidCents}>{eur(psf.paidCents)}</b>
        {estText && (estParts ? (
          <Pressable type="button" className="cst-est-open" data-testid="cst-est-open" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet({ kind: 'estimate' })}>
            <span>{t('cst.ofEstimate', { eur: estText })}</span><ChevronRightIcon size={14} />
          </Pressable>
        ) : <span>{t('cst.ofEstimate', { eur: estText })}</span>)}
      </p>
      {estCents > 0 && (
        <span className="cst-bar" role="img" aria-label={t('cst.barAria', { paid: eur(psf.paidCents), est: estText })}>
          <i style={{ width: `${pct}%` }} />
        </span>
      )}
      {/* Where you stand, one line (comp v2): owing reads "You pay Sam" and the amount on a
          terracotta tint; money back is quiet green with its sign and words. */}
      {others.length > 0 && myNet !== 0 && (
        <Pressable type="button" className={`cst-stand is-${balanceSide(myNet)}`} haptic="tick" data-testid="cst-stand" data-net-cents={myNet}
          onClick={() => setSheet({ kind: 'settle' })}>
          {myNet < 0 ? (
            <span className="cst-stand-l">{standWho ? t('cst.youPayName', { name: standWho }) : t('cst.youOwe')} <b className="cst-stand-n">{eur(-myNet)}</b></span>
          ) : (
            <span className="cst-stand-l">{standWho ? t('cst.paysYou', { name: standWho }) : t('cst.youGetBack')} <Signed cents={myNet} /></span>
          )}
          <em>{t('tg2.settleUp')}<ChevronRightIcon size={14} /></em>
        </Pressable>
      )}
    </div>
  );

  /* ── Costs ── */
  const lineIcon = (l) => {
    if (l.key === 'travel') return l.driving ? <CarIcon size={20} /> : <HouseIcon.wayFly size={20} />;
    if (l.key === 'stay') return <HouseIcon.bookedSleep size={20} />;
    if (l.key === 'food') return <HouseIcon.goalFood size={20} />;
    return <HouseIcon.aroundTransit size={20} />;
  };
  // A part paid in the plan itself (a booked price) reads paid. A part with
  // costs added on the trip keeps its estimate, lighter, with what is paid on
  // it: those costs are their own lines above, so nothing shows twice as paid.
  const planPaid = (l) => l.paidCents > 0 && l.source !== 'ledger';
  const lineRank = (l) => (planPaid(l) ? 0 : l.notYet ? 2 : 1);
  const lineRow = (l) => {
    const paid = planPaid(l);
    if (!paid && l.estCents == null && !l.notYet) return null;
    const name = l.key === 'travel' && l.driving ? t('tp.tile.driving') : t(LINE_LABEL[l.key]);
    const estW = l.estCents != null ? eur(l.estCents) : '';
    const sub = paid ? (l.payers.length === 1 ? (l.payers[0] === ME ? t('cst.youPaid') : t('cst.namePaid', { name: nameOf(l.payers[0]) })) : t('cst.paid'))
      : l.notYet ? t('cst.outside') : l.paidCents > 0 ? t('cst.paidLine', { eur: eur(l.paidCents) }) : t('cst.notPaid');
    const payer = paid && l.payers.length === 1 ? byId(l.payers[0]) : null;
    // From the estimate's sheet the door opens on the page: the sheet steps aside first.
    const act = onLine && ['travel', 'stay', 'food', 'around'].includes(l.key) ? () => { if (sheet?.kind === 'estimate') setSheet(null); setEstOpen(true); onLine(l.key); } : l.rowIds.length ? () => setSheet({ kind: 'all' }) : null;
    const Tag = act ? Pressable : 'div';
    return (
      <Tag key={l.key} {...(act ? { type: 'button', onClick: act, haptic: 'tick' } : {})} className={`cst-line${paid ? ' is-paid' : l.notYet ? ' is-ny' : ' is-est'}`} data-line={l.key}>
        <i className="cst-ico" aria-hidden="true">{lineIcon(l)}</i>
        <span className="cst-nm">{name}<small>{sub}</small></span>
        <span className="cst-wh">{payer && <Face person={payer} people={people} faces={faces} size="xs" />}</span>
        <b className="cst-amt" data-cents={paid ? l.paidCents : (l.estCents ?? '')}>
          {paid ? eur(l.paidCents) : l.notYet ? <NotYet /> : <>{estW}<small>{t('cst.estimate')}</small></>}
        </b>
      </Tag>
    );
  };
  // One list (K1 trip overview, comp v2 section 3): the costs added, newest on
  // top; a part paid in the plan itself; then a part not paid yet with its
  // estimate, its mark dashed and the word "estimate" (a part outside every
  // sum stays in the estimate's sheet).
  const shownRows = rows.slice(0, LIST_MAX);
  const paidLines = lines.filter(planPaid);
  const estLines = lines.filter((l) => !planPaid(l) && !l.notYet && l.estCents != null);
  const isFresh = (r) => Boolean(fresh) && (fresh === r.id || fresh === r.clientId);
  const spendDays = new Set(rows.map((r) => r.day || '')).size;
  const fold = (open, setOpen, id, testId, label, body) => (
    <>
      <Pressable type="button" className={`cst-estdoor${open ? ' is-open' : ''}`} aria-expanded={open} aria-controls={open ? id : undefined}
        haptic="tick" onClick={() => setOpen((v) => !v)} data-testid={testId}>
        <span>{label}</span><DownGlyph size={18} />
      </Pressable>
      {open && body}
    </>
  );
  const costsBody = (
    <>
      <div className="cst-lines" data-testid="cst-list">
        {shownRows.map((r) => <SpendRow key={r.id} row={r} people={people} faces={faces} onOpen={openRow} fresh={isFresh(r)} />)}
        {paidLines.map(lineRow)}
        {estLines.map(lineRow)}
      </div>
      {rows.length === 0 && !paidLines.length && !estLines.length && <p className="cst-empty cst-none" data-testid="cst-none">{t('cst.none')}</p>}
      {(rows.length > LIST_MAX || spendDays > 1) && (
        <Pressable type="button" className="cst-all" haptic="tick" onClick={() => setSheet({ kind: 'all' })}>
          <span>{t('sp.allSpends')}</span><span className="cst-cnt">{rows.filter((r) => !r.priv).length}</span><ChevGlyph size={18} />
        </Pressable>
      )}
      {/* On a trip day: what each day cost you and today's food against the plan
          (the old day rail and food tiles, decision 0016), folded so the first
          screen is the picture's list. */}
      {dayTotals.length > 0 && fold(daysOpen, setDaysOpen, 'cst-days', 'cst-days-door', t('sp.perDayLabel'), (
        <div className="cst-days" id="cst-days">
          {plannedFood > 0 && (
            <div className="cst-food" data-testid="cst-food" role="img" aria-label={t('mt.foodVsPlan', { spent: formatMoney(foodToday), plan: formatMoney(plannedFood) })}>
              <span className="cst-food-h">
                <span>{t('cst.foodToday')}</span>
                <b>{t('sp.progressOf', { done: formatMoney(foodToday), n: formatMoney(plannedFood) })}</b>
              </span>
              <span className="cst-bar"><i style={{ width: `${Math.min(100, Math.round((foodToday / plannedFood) * 100))}%` }} /></span>
            </div>
          )}
          {dayTotals.map((d) => (
            <div key={d.iso} className="cst-day" data-day={d.iso}>
              <span>{dayLabel(d.iso)}</span><b>{eur(d.cents)}</b>
            </div>
          ))}
        </div>
      ))}
      {/* The estimate's own controls (budget, flying home from another town, the notes, Add what you
          paid) and its receipt line by line. */}
      {estimate && fold(estOpen, setEstOpen, 'cst-estimate', 'cst-est-door', t('cst.estLines'), (
        <div className="cst-estimate" id="cst-estimate">{estimate}</div>
      ))}
    </>
  );

  /* ── Balances ── */
  const balWord = (p, v) => (v === 0 ? t('cst.even') : p.me ? t(v > 0 ? 'cst.getBack' : 'cst.owe') : t(v > 0 ? 'cst.getsBack' : 'cst.owes'));
  // A trip of a Friends group (group_trips.booked_plan_id) opens that group in
  // Vrienden. No figure: no ledger counts a group over all its trips yet
  // (ROADMAP K1), and a number made up here would lie.
  const tripGroup = costs.group || groupOfPlan(planKey, costs.groups);
  const groupLine = tripGroup ? (
    <Pressable type="button" className="cst-grp" haptic="tick" data-testid="cst-group" onClick={() => openVrienden('group', tripGroup.id)}>
      <i className="cst-ico" aria-hidden="true"><HouseIcon.people size={20} /></i>
      <span className="cst-nm">{t('cst.groupAll', { group: tripGroup.title })}</span>
      <ChevGlyph size={18} />
    </Pressable>
  ) : null;
  const balancesBody = others.length === 0 ? (
    <div className="cst-nobody">
      <p>{t('sp.nobody')}</p>
      <div className="cst-crew">{crewBar}</div>
      {groupLine}
    </div>
  ) : (
    <>
      <div className="cst-bws">
        {people.map((p) => {
          const v = net[p.id] || 0;
          const name = personName(t, p, people);
          return (
            <Pressable key={p.id} type="button" className="cst-bw" haptic="tick" data-person={p.id} data-net={v} onClick={() => setSheet({ kind: 'person', id: p.id })}>
              {/* The name is the content (the label starts with what is seen, axe label-content-name-mismatch). */}
              <Face person={p} people={people} faces={faces} size="lg" />
              <span className="cst-bn">{name}</span>
              <Signed cents={v} word={balWord(p, v)} />
              <span className="sr-only">{`. ${t('cst.whoPaidWhat', { name })}`}</span>
              <ChevGlyph size={16} />
            </Pressable>
          );
        })}
        {/* Who came along is the list's last row, in the rows' own shape (owner, checkpoint F note 3). */}
        {crewBar && <div className="cst-crew">{crewBar}</div>}
      </div>
      {transfers.length > 0 ? (
        <Pressable type="button" className="cst-settle" haptic="tick" onClick={() => setSheet({ kind: 'settle' })}>
          <span>{t('tg2.settleUp')}<small>{settleWord}</small></span><ArrowGlyph size={20} />
        </Pressable>
      ) : sharedRows.length > 0 ? <p className="cst-square"><CheckGlyph size={18} />{t('sp.allSquare')}</p> : null}
      {groupLine}
      {settled.length > 0 && (
        <section className="cst-pays" data-testid="cst-pays" aria-labelledby="cst-pays-h">
          <h3 className="cst-pays-h" id="cst-pays-h">{t('cst.paymentsMade')}</h3>
          {settled.map((s) => {
            const words = t('cst.payRow', { from: nameOf(s.from), to: nameOf(s.to) });
            const canUndo = !readOnly && (kind === 'phone' || s.from === ME || s.to === ME);
            return (
              <div key={s.id} className="cst-pay-row" data-settled={s.id}>
                <span>{words}</span>
                <b>{eur(s.cents)}</b>
                {canUndo && (
                  <Pressable type="button" className="cst-takeback" onClick={() => unmark(s)}
                    aria-label={`${t('saved.undo')}: ${words} ${eur(s.cents)}`}>{t('saved.undo')}</Pressable>
                )}
              </div>
            );
          })}
        </section>
      )}
    </>
  );

  /* ── Sheets ── */
  const trow = (x) => {
    const from = byId(x.from);
    const to = byId(x.to);
    const isIn = x.to === ME;
    const mine = x.from === ME || x.to === ME;
    const line = x.from === ME ? t('cst.youPayName', { name: nameOf(x.to) }) : isIn ? t('cst.paysYou', { name: nameOf(x.from) }) : t('cst.aPaysB', { from: nameOf(x.from), to: nameOf(x.to) });
    const link = x.from === ME ? payLinkOf(x.to) : '';
    const canMark = !readOnly && (kind === 'phone' || mine);
    return (
      <div key={`${x.from}-${x.to}`} className="cst-mom" data-transfer={`${x.from}>${x.to}`}>
        <div className="cst-mom-r">
          <span className="cst-who"><Face person={from} people={people} faces={faces} size="xl" />{nameOf(x.from)}<Signed cents={-x.cents} word={t(from?.me ? 'cst.owe' : 'cst.owes')} /></span>
          <span className="cst-mid">
            <small>{line}</small><b>{eur(x.cents)}</b>
            <svg className="cst-arw" viewBox="0 0 120 16" preserveAspectRatio="none" aria-hidden="true">
              <path d="M2 8h108" fill="none" stroke="currentColor" strokeOpacity=".55" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 8" />
              <path d="M106 2l8 6-8 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="cst-who"><Face person={to} people={people} faces={faces} size="xl" />{nameOf(x.to)}<Signed cents={x.cents} word={t(to?.me ? 'cst.getBack' : 'cst.getsBack')} /></span>
        </div>
        {canMark && (
          <Go icon="check" className="cst-mark" onClick={() => markPaid(x)}
            aria-label={t('sp.markPaid', { from: nameOf(x.from), to: nameOf(x.to), amount: eur(x.cents) })}>{t('cst.markPaid')}</Go>
        )}
        {(link || (isIn && ledger.caps.nudge)) && (
          <div className="cst-mom-a">
            {link && (
              <a className="cst-pay" href={link} target="_blank" rel="noopener noreferrer" aria-label={t('sp.payAria', { name: nameOf(x.to), amount: eur(x.cents) })}>
                {t('cst.payWith', { site: payHost(link) || t('sp.pay') })}<ExternalIcon size={14} />
              </a>
            )}
            {isIn && ledger.caps.nudge && (nudgedRecently(x.from) ? (
              <span className="cst-nudged"><CheckGlyph size={14} />{t('sp.nudged')}</span>
            ) : (
              <Pressable type="button" className={`cst-nudge${remindDue(x.from) ? ' is-due' : ''}`} haptic="tick" onClick={() => setSheet({ kind: 'nudge', from: x.from })}
                aria-label={remindDue(x.from) ? t('sp.remindDue', { name: nameOf(x.from) }) : t('sp.nudgeAria', { name: nameOf(x.from) })}>{t('sp.nudge')}</Pressable>
            ))}
          </div>
        )}
      </div>
    );
  };
  let body = null;
  let sheetLabel = '';
  if (sheet?.kind === 'add') {
    sheetLabel = t('cst.add');
    body = <AddSheet draft={draft} setDraft={setDraft} people={people} faces={faces} last={draft.editId ? null : lastRow} busy={busy}
      goLabel={t(draft.editId ? 'cst.saveThis' : 'cst.addThis')} photoUrl={draft.src === 'scan' ? photoUrl : null}
      title={t(draft.editId ? 'cst.editCost' : 'cst.add')} onSay={!draft.editId && hasMic ? openMic : null} onScan={!draft.editId ? openCam : null}
      heard={draft.src === 'mic' && heard.text ? { text: heard.text, onAgain: openMic } : null}
      onAgain={() => { setDraft({ ...draftOf(lastRow, people, lang), editId: null, photoId: null, src: 'hand', clientId: null }); setSheet({ kind: 'confirm' }); }}
      onNext={saveDraft} />;
  } else if (sheet?.kind === 'confirm') {
    sheetLabel = t('sp.check');
    body = <ConfirmSheet draft={draft} people={people} faces={faces} photoUrl={photoUrl} onEdit={() => setSheet({ kind: 'add' })} onSave={saveDraft} />;
  } else if (sheet?.kind === 'detail') {
    sheetLabel = detailRow ? (detailRow.desc || t(`sp.cat_${detailRow.cat}`)) : '';
    const canEdit = !readOnly && detailRow && (ledger.canEdit ? ledger.canEdit(detailRow) : true);
    const canDel = !readOnly && detailRow && ledger.caps.del(detailRow);
    body = <DetailSheet row={detailRow} people={people} faces={faces} photoUrl={photoUrl} dayLabel={detailRow ? dayLabel(detailRow.day) : ''}
      onDelete={canDel ? () => deleteRow(detailRow) : null}
      onEdit={canEdit ? () => { setDraft(draftOf(detailRow, people, lang)); setSheet({ kind: 'add' }); } : null} />;
  } else if (sheet?.kind === 'all') {
    sheetLabel = t('sp.allSpends');
    body = <AllSheet rows={rows} people={people} faces={faces} dayLabel={dayLabel} onOpen={openRow} />;
  } else if (sheet?.kind === 'nudge') {
    const list = sheet.all ? inbound.filter((x) => !nudgedRecently(x.from)) : inbound.filter((x) => x.from === sheet.from);
    sheetLabel = t('sp.nudge');
    body = <NudgeSheet list={list} people={people} faces={faces} trip={title} payLink={payLink} onDone={nudgeDone(list)} />;
  } else if (sheet?.kind === 'listen') {
    sheetLabel = t('sp.sayIt');
    body = <ListenSheet notice={!!sheet.notice} heard={heard.text} state={heard.state} trouble={heard.trouble} exampleName={others.find((p) => p.name)?.name || ''}
      onStart={acceptNotice} onStop={() => speech.current?.stop()} onRetry={startListening}
      onType={() => { speech.current?.stop(); speech.current = null; setDraft(newDraft({ payer: ME })); setSheet({ kind: 'add' }); }}
      onScan={() => { speech.current?.stop(); speech.current = null; openCam(); }} />;
  } else if (sheet?.kind === 'which') {
    sheetLabel = t('sp.which');
    body = <WhichSheet heard={heard.text} which={heard.which || []} currency={heard.currency} onPick={(a) => { pickWhich(a); setSheet({ kind: 'add' }); }}
      onType={() => { setDraft((d) => ({ ...d, amount: '' })); setSheet({ kind: 'add' }); }} />;
  } else if (sheet?.kind === 'scan') {
    sheetLabel = t('sp.cam');
    body = <ScanSheet onShot={gotPhoto} onFile={gotPhoto} />;
  } else if (sheet?.kind === 'receipt' && scan) {
    sheetLabel = t('sp.onReceipt');
    body = <ReceiptSheet scan={scan} photoUrl={photoUrl} onPick={(i) => setScan((s) => ({ ...s, pick: i }))} onNext={receiptNext} />;
  } else if (sheet?.kind === 'person') {
    const p = byId(sheet.id);
    const s = personSums(rows, settled, sheet.id);
    const name = personName(t, p, people);
    sheetLabel = t('cst.whoPaidWhat', { name });
    body = p ? (
      <div className="cst-ps">
        <h2 className="sp-ctitle cst-ps-h"><Face person={p} people={people} faces={faces} size="md" />{sheetLabel}</h2>
        <div className="cst-sumr"><span>{t('cst.paid')}</span><b>{eur(s.paidCents)}</b></div>
        <div className="cst-sumr"><span>{t('cst.part')}</span><b>{`−${eur(s.partCents)}`}</b></div>
        {s.sentCents > 0 && <div className="cst-sumr"><span>{t('cst.sent')}</span><b>{eur(s.sentCents)}</b></div>}
        {s.gotCents > 0 && <div className="cst-sumr"><span>{t('cst.got')}</span><b>{`−${eur(s.gotCents)}`}</b></div>}
        <div className="cst-sumr is-fin"><span>{balWord(p, s.net)}</span><Signed cents={s.net} /></div>
        <Pressable type="button" className="cst-facebtn" onClick={() => pickFace(p.id)}>{t('sp.facePhoto', { name })}</Pressable>
      </div>
    ) : null;
  } else if (sheet?.kind === 'estimate') {
    sheetLabel = t('cst.estTitle');
    const toLines = () => {
      setSheet(null);
      setEstOpen(true);
      window.requestAnimationFrame(() => document.querySelector('[data-testid="cst-est-door"]')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }));
    };
    body = (
      <div className="cst-est" data-testid="cst-est">
        <h2 className="sp-ctitle">{sheetLabel}</h2>
        <p className="cst-est-fig"><b>{estText}</b><span>{per === 'person' ? t('tp.forPerson') : unitGroup}</span></p>
        <div className="cst-lines">{[...lines].sort((a, b) => lineRank(a) - lineRank(b)).map(lineRow)}</div>
        {estimate && (
          <Pressable type="button" className="cst-all cst-est-more" haptic="tick" onClick={toLines} data-testid="cst-est-lines">
            <span>{t('cst.estLines')}</span><ChevGlyph size={18} />
          </Pressable>
        )}
      </div>
    );
  } else if (sheet?.kind === 'settle') {
    sheetLabel = t('tg2.settleUp');
    const canNudgeAll = ledger.caps.nudge && inbound.filter((x) => !nudgedRecently(x.from)).length > 1;
    body = (
      <div className="cst-st">
        <h2 className="sp-ctitle">{sheetLabel}</h2>
        {totalCount > 1 && <p className="cst-prog">{t(totalCount === 1 ? 'cst.progress1' : 'cst.progressN', { done: doneCount, n: totalCount })}</p>}
        {transfers.map(trow)}
        {canNudgeAll && <Pressable type="button" className="sp-quiet" haptic="tick" onClick={() => setSheet({ kind: 'nudge', all: true })}>{t('sp.nudgeAll')}</Pressable>}
        {transfers.length === 0 && <p className="cst-square"><CheckGlyph size={18} />{t('sp.allSquare')}</p>}
      </div>
    );
  } else if (sheet?.kind === 'share') {
    sheetLabel = t('cst.share');
    body = <ShareCostsSheet costs={costs} people={people} faces={faces} onDone={shareDone} onFailed={failed}
      onToast={(text) => showToast(text)} title={title} tripStart={tripStart} tripEnd={tripEnd} />;
  } else if (sheet?.kind === 'done') {
    sheetLabel = t('sp.allSquare');
    const tr = sheet.tr;
    body = (
      <div className="cst-done" data-testid="cst-done">
        <span className="cst-burst" aria-hidden="true">
          <svg viewBox="0 0 160 160">
            {Array.from({ length: 28 }, (_, i) => (
              <path key={i} d={`M80 ${i % 2 ? 12 : 6}v${i % 2 ? 12 : 18}`} transform={`rotate(${(i * 360 / 28).toFixed(1)} 80 80)`} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            ))}
          </svg>
          <i><CheckGlyph size={44} /></i>
        </span>
        <h2>{sheetLabel}</h2>
        <p>{t('cst.gotFrom', { to: nameOf(tr.to), eur: eur(tr.cents), from: nameOf(tr.from) })} {t('cst.nobodyOwes')}</p>
        <div className="cst-dfaces" aria-hidden="true">
          <Face person={byId(tr.from)} people={people} faces={faces} size="lg" /><Face person={byId(tr.to)} people={people} faces={faces} size="lg" />
        </div>
        <Go icon="check" haptic="tick" onClick={closeSheet}>{t('mt.done')}</Go>
        {sheet.undo && (
          <Pressable type="button" className="sp-quiet" onClick={() => { haptic('tick'); sheet.undo(); closeSheet(); }}>{t('saved.undo')}</Pressable>
        )}
      </div>
    );
  }

  return (
    <div className={`cst${kind !== 'phone' ? ` is-${kind}` : ''}`} data-testid="cst" data-ledger={kind} data-start={tripStart || undefined}>
      {head2}
      {kind === 'link' && ledger.info?.id && (
        <p className="cst-shared" data-testid="cst-shared-link">
          <span>{t(ledger.state?.locked ? 'cst.sharedLinkLocked' : 'cst.sharedLink')}</span>
        </p>
      )}
      {kind === 'group' && costs.group && (
        <p className="cst-shared" data-testid="cst-shared">
          <span>{t('cst.sharedWith', { group: costs.group.title })}</span>
          {costs.undoable && (
            <Pressable type="button" className="cst-takeback" haptic="tick" onClick={takeBack}>{t('cst.takeBack')}</Pressable>
          )}
        </p>
      )}
      <Tabs label={t('tp.tab.costs')} className="cst-tabs" value={tab} onChange={setTab} panelId="cst-panel"
        tabs={[{ id: 'costs', label: t('cst.tabCosts') }, { id: 'balances', label: t('cst.tabBalances') }]} />
      <div id="cst-panel" role="tabpanel" className="cst-panel" data-pane={tab} aria-busy={loading || undefined}>
        {tab === 'costs' ? costsBody : balancesBody}
      </div>
      {!readOnly && (
        <AddRow className="cst-bar-pin" testId="cst-pin" people={people} onAdd={openAdd} onSave={saveDraftOf} onEdit={editDraft} />
      )}
      <input ref={faceInput} type="file" accept="image/*" hidden onChange={faceChosen} />
      {sheet && body && createPortal(
        <div className="cst-layer">
          <Sheet kind={sheet.kind} dark={sheet.kind === 'scan'} label={sheetLabel} onClose={closeSheet}>{body}</Sheet>
        </div>,
        document.body,
      )}
      {toast && createPortal(
        <DarkLine className="cst-toast" key={toast.id} text={toast.text} undoLabel={t('saved.undo')}
          onUndo={toast.undo ? undoToast : null} onClose={() => { endToast(true); setToast(null); }} />,
        document.body,
      )}
    </div>
  );
}

export default CostsTab;

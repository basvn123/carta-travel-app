import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { CamGlyph, PlusGlyph } from '../../auth/mytrips/spend/icons.jsx';
import { ReceiptIcon } from '../../components/Icons.jsx';
import { useUndo, UndoToast } from '../DayPlanPanel.jsx';
import { TripExtras } from '../TripExtras.jsx';
import { bookingKind } from './tripKit.js';
import { walletCards, kindsToAdd, passTitle, passKey } from './docWallet.js';
import {
  listFiles, addFiles, readFile, deleteFile, filesAvailable, fmtBytes, MAX_FILE_BYTES,
} from '../dayFileStore.js';
import '../../styles/79-doc-wallet.css';

const ACCEPT = 'application/pdf,image/*';
const KIND_WORD = { flight: 'mtc.slotFlight', stay: 'mtc.slotStay', insurance: 'mtc.slotInsurance', id: 'tbw.kindId', other: 'tbw.kindOther' };
// The mail reader fills bookings (a flight, a stay, one typed by hand), so only those cards offer it.
const MAIL_KINDS = new Set(['flight', 'stay', 'other']);
// The stack (comp v9): each closed card peeks 78 px; with one open the others
// fold under it, 44 px each (a full tap target), the last one 60 px.
const PEEK = 78;
const CLOSED_H = 196;
const FOLD = 44;
const FOLD_LAST = 52;
const GAP = 16;

/** An image document earns its picture; anything else a pass with its name and key. */
function Preview({ file }) {
  const [url, setUrl] = useState('');
  const isImage = String(file.type || '').startsWith('image/');
  useEffect(() => {
    if (!isImage) return undefined;
    let dead = false;
    let made = '';
    readFile(file.id).then((blob) => {
      if (dead || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => { dead = true; if (made) URL.revokeObjectURL(made); };
  }, [file.id, isImage]);
  if (url) return <img className="tbw-img" src={url} alt="" decoding="async" />;
  const key = passKey(file);
  return (
    <span className="tbw-pass" aria-hidden="true">
      <span className="tbw-pass-ic"><ReceiptIcon size={28} /></span>
      <b>{key || passTitle(file.name)}</b>
      <span>{fmtBytes(file.size)}</span>
    </span>
  );
}

/**
 * Boekingen as a wallet (K1 Reizen round 3, comp v9 "Boekingen", owner W12:
 * "tik en hij komt omhoog"). Only the documents: one card a kind (Vlucht,
 * Verblijf, Verzekering; Paspoort of ID and Overig once used), stacked in
 * cream and sand tints, each peeking. A tap slides the card up and open
 * (transform and height only; reduced motion shows the open state): a filled
 * card shows its document with Openen and Vervangen (and delete, with Undo);
 * an empty one the ways in: Scannen, Bestand, Mail (the booking reader, which
 * parses a pasted mail, a scan or an upload). A second tap or Escape closes
 * it. The terracotta + adds another kind. The trip's derived bookings
 * (Heenvlucht, Terugvlucht, Verblijf) stay in Reisplan; a booked one names
 * its card's line. Files stay in this browser (dayFileStore), as before.
 *
 *   planId     the plan the files belong to
 *   rows       the trip's bookable parts [{ key, label, when }]
 *   extras, onChange, days, importContext   as TripExtras takes them
 */
export function DocWallet({ planId, rows = [], extras, onChange, days = [], importContext = null }) {
  const { t } = useI18n();
  const [files, setFiles] = useState([]);
  const [ready, setReady] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [hidden, setHidden] = useState(() => new Set());
  const [open, setOpen] = useState('');
  const [pick, setPick] = useState(0);
  const [extra, setExtra] = useState([]);
  const [adding, setAdding] = useState(false);
  const [reader, setReader] = useState(null); // 'add' or a booking key
  const [openH, setOpenH] = useState(CLOSED_H);
  const fileRef = useRef(null);
  const scanRef = useRef(null);
  const target = useRef({ kind: 'other', replace: null });
  const bodyRef = useRef(null);
  const { pending, offer, undo } = useUndo();

  const refresh = useCallback(async () => { setFiles(await listFiles(planId)); }, [planId]);
  useEffect(() => {
    let dead = false;
    filesAvailable().then((ok) => { if (!dead) setReady(ok); });
    refresh();
    return () => { dead = true; };
  }, [refresh]);

  const bookings = extras?.bookings || {};
  const custom = Object.keys(bookings).filter((k) => k.startsWith('custom:')).sort()
    .map((key) => ({ key, label: bookings[key]?.label || '' }));
  const shown = files.filter((f) => !hidden.has(f.id));
  const cards = walletCards(shown, { extra, custom: custom.length });
  const at = cards.findIndex((c) => c.kind === open);

  // The open card's height follows what it holds.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return undefined;
    // The head above the body plus the body itself: the card hugs both.
    const fit = () => setOpenH(Math.max(CLOSED_H, Math.ceil((el.previousElementSibling?.offsetHeight || 0) + el.offsetHeight)));
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, pick, shown.length]);

  const take = async (list) => {
    if (!list?.length || busy) return;
    const { kind, replace } = target.current;
    setBusy(true);
    setProblem('');
    const { added, rejected } = await addFiles(planId, list, { kind });
    if (rejected.length) {
      const r = rejected[0];
      setProblem(r.code === 'size'
        ? t('dayws.fileTooBig', { name: r.name, mb: Math.round(MAX_FILE_BYTES / (1024 * 1024)) })
        : r.code === 'full' ? t('dayws.fileFull') : t('dayws.fileFailed', { name: r.name }));
    }
    // Vervangen: the old file goes once the new one is in.
    if (replace && added.length) await deleteFile(replace);
    await refresh();
    setPick(0);
    setBusy(false);
  };
  const choose = (kind, how, replace = null) => {
    target.current = { kind, replace };
    (how === 'scan' ? scanRef : fileRef).current?.click();
  };

  const openFile = async (f) => {
    const blob = await readFile(f.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank', 'noopener');
    if (!w) {
      // A blocked pop-up still gets the file: it saves instead.
      const a = document.createElement('a');
      a.href = url;
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const drop = (f) => {
    const unhide = () => setHidden((s) => { const n = new Set(s); n.delete(f.id); return n; });
    setHidden((s) => new Set(s).add(f.id));
    setPick(0);
    offer(t('dayws.fileDeleted'), unhide, async () => { await deleteFile(f.id); await refresh(); unhide(); });
  };

  const toggle = (kind) => { setPick(0); setOpen((o) => (o === kind ? '' : kind)); };
  const addKind = (kind) => {
    setAdding(false);
    if (!extra.includes(kind)) setExtra((x) => [...x, kind]);
    setPick(0);
    setOpen(kind);
  };
  // Escape closes the open card wherever focus went (a file picker leaves it
  // on the page); a sheet over the wallet takes its own Escape first.
  useEffect(() => {
    if (!open || adding || reader) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) setOpen(''); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, adding, reader]);

  // A booked flight or stay names its card (the reader or Reisplan filled it).
  const bookedOf = (kind) => rows.find((r) => bookingKind(r.key) === kind && bookings[r.key]?.done) || null;

  const n = cards.length;
  const place = (i) => {
    if (at < 0) return { y: i * PEEK, h: CLOSED_H };
    if (i === at) return { y: 0, h: openH };
    const k = i < at ? i : i - 1;
    const last = k === n - 2;
    return { y: openH + GAP + k * FOLD, h: last ? FOLD_LAST : FOLD + 24 };
  };
  const height = at < 0 ? (n - 1) * PEEK + CLOSED_H : openH + GAP + Math.max(0, n - 2) * FOLD + FOLD_LAST;
  const left = kindsToAdd(cards);

  const card = (c, i) => {
    const word = t(KIND_WORD[c.kind]);
    const isOpen = i === at;
    const f = c.files[Math.min(pick, c.files.length - 1)] || null;
    const front = c.files[0] || null;
    const booked = bookedOf(c.kind);
    const line = front ? passTitle(front.name) : booked ? booked.label : t('tbw.none');
    const sub = booked?.when || (front ? fmtBytes(front.size) : t('tbw.tapToAdd'));
    const state = c.files.length > 1 ? t('tbw.nFiles', { n: c.files.length }) : front ? passKey(front) : booked ? t('kit.booked') : '';
    const { y, h } = place(i);
    // A card under another shows only what peeks: no half-cut line.
    const under = at < 0 ? i < n - 1 : !isOpen;
    return (
      <li key={c.kind} className={`tbw-card is-${c.kind}${isOpen ? ' is-open' : ''}${front ? ' is-filled' : ''}${under ? (at < 0 ? ' is-under' : ' is-folded') : ''}`}
        data-tint={i % 3} style={{ transform: `translateY(${y}px)`, height: h, zIndex: isOpen ? n + 1 : i + 1 }} data-tbw={c.kind}>
        <Pressable className="tbw-head" haptic="tick" aria-expanded={isOpen} onClick={() => toggle(c.kind)}
          aria-label={`${word}, ${line}`} data-tbw-head={c.kind}>
          <span className="tbw-top"><b className="tbw-kind">{word}</b>{state && <span className="tbw-state">{state}</span>}</span>
          <b className="tbw-line">{line}</b>
          <span className="tbw-sub">{sub}</span>
        </Pressable>
        {isOpen && (
          <div className="tbw-body" ref={bodyRef} data-tbw="body">
            {f ? (
              <>
                <Preview file={f} />
                {c.files.length > 1 && (
                  <div className="tbw-files" role="group" aria-label={word}>
                    {c.files.map((x, k) => (
                      <Pressable key={x.id} className={`tbw-file${k === pick ? ' is-on' : ''}`} haptic="tick" aria-pressed={k === pick} onClick={() => setPick(k)}>
                        {passTitle(x.name)}
                      </Pressable>
                    ))}
                  </div>
                )}
                <div className="tbw-acts">
                  <Button variant="primary" className="tbw-open" haptic="tick" onClick={() => openFile(f)} data-tbw="open"
                    aria-label={t('tp.docs.open', { name: f.name })}>
                    {t('mtc.docOpen')}
                  </Button>
                  <Button variant="secondary" className="tbw-swap" haptic="tick" disabled={busy || !ready} onClick={() => choose(c.kind, 'file', f.id)} data-tbw="replace">
                    {t('tbw.replace')}
                  </Button>
                  <IconButton tone="plain" className="tbw-disc" label={t('tbw.addMore', { kind: word })} disabled={busy || !ready} onClick={() => choose(c.kind, 'file')}>
                    <PlusGlyph size={18} />
                  </IconButton>
                  <IconButton tone="plain" className="tbw-disc" label={t('tp.docs.delete', { name: f.name })} onClick={() => drop(f)} data-tbw="delete">
                    <HouseIcon.bin size={18} />
                  </IconButton>
                </div>
              </>
            ) : (
              <div className="tbw-ways">
                <Pressable className="tbw-way" haptic="tick" disabled={busy || !ready} onClick={() => choose(c.kind, 'scan')} data-tbw="scan">
                  <CamGlyph size={22} />{t('tbw.scan')}
                </Pressable>
                <Pressable className="tbw-way" haptic="tick" disabled={busy || !ready} onClick={() => choose(c.kind, 'file')} data-tbw="file">
                  <HouseIcon.upload size={22} />{t('mtc.docsFile')}
                </Pressable>
                {MAIL_KINDS.has(c.kind) && (
                  <Pressable className="tbw-way" haptic="tick" aria-haspopup="dialog" onClick={() => setReader('add')} data-tbw="mail">
                    <HouseIcon.import size={22} />{t('tbw.mail')}
                  </Pressable>
                )}
              </div>
            )}
            {c.kind === 'other' && custom.length > 0 && (
              <ul className="tbw-own">
                {custom.map((r) => (
                  <li key={r.key}>
                    <Pressable className="tbw-ownrow" haptic="tick" aria-haspopup="dialog" onClick={() => setReader(r.key)}>
                      <b>{r.label || t('kit.ownBooking')}</b>
                      {bookings[r.key]?.done && <span>{bookings[r.key]?.ref ? `${t('kit.booked')} ${bookings[r.key].ref}` : t('kit.booked')}</span>}
                      <HouseIcon.next size={16} />
                    </Pressable>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </li>
    );
  };

  const readerRow = reader && reader !== 'add' ? custom.find((r) => r.key === reader) || rows.find((r) => r.key === reader) : null;
  return (
    <section className="tbw" aria-labelledby="tbw-h" data-tbw="wallet"
      onDragOver={ready ? (e) => e.preventDefault() : undefined}
      onDrop={ready ? (e) => { e.preventDefault(); target.current = { kind: open || 'other', replace: null }; take(e.dataTransfer.files); } : undefined}>
      <div className="tbw-headrow">
        <h2 className="tbw-h" id="tbw-h">{t('tp.docs.title')}</h2>
        <IconButton tone="plain" className="tbw-plus" label={t('tbw.addKind')} aria-haspopup="dialog" onClick={() => (left.length ? setAdding(true) : addKind('other'))} data-tbw="plus">
          <PlusGlyph size={20} />
        </IconButton>
      </div>
      {!ready && <p className="tbw-quiet">{t('dayws.filesUnavailable')}</p>}
      {problem && <p className="tbw-problem" role="alert">{problem}</p>}
      <ol className={`tbw-stack${at >= 0 ? ' has-open' : ''}`} style={{ height }}>{cards.map(card)}</ol>
      <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden data-tbw="input"
        onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
      <input ref={scanRef} type="file" accept="image/*" capture="environment" hidden data-tbw="scan-input"
        onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
      {adding && (
        <SheetShell title={t('tbw.addKind')} onClose={() => setAdding(false)} labelId="tbw-add-title" width={460} className="mte-menu-sheet tbw-sheet">
          <ul className="tbw-kinds">
            {left.map((k) => (
              <li key={k}>
                <Pressable className="tbw-kindrow" haptic="tick" onClick={() => addKind(k)} data-tbw-add={k}>
                  <b>{t(KIND_WORD[k])}</b><HouseIcon.next size={18} />
                </Pressable>
              </li>
            ))}
          </ul>
        </SheetShell>
      )}
      {reader && (reader === 'add' || readerRow) && (
        <SheetShell title={reader === 'add' ? t('kit.addBooking') : (readerRow.label || t('kit.ownBooking'))} onClose={() => setReader(null)}
          labelId="tbw-reader-title" width={520} className="itin-tool-sheet tbk-sheet">
          <TripExtras only="bookings" rows={rows} extras={extras} onChange={onChange} days={days} importContext={importContext}
            rowKey={reader === 'add' ? null : reader} importOnly={reader === 'add'} onAdded={(key) => setReader(key)} />
        </SheetShell>
      )}
      {pending && <UndoToast pending={pending} onUndo={undo} />}
    </section>
  );
}

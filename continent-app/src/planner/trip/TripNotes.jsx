import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton, Segmented } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { DarkLine } from '../../components/ui/DarkLine.jsx';
import { TrashIcon, ReceiptIcon, TicketIcon } from '../../components/Icons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useOptionalAuth } from '../../auth/AuthContext.jsx';
import { BackGlyph, CamGlyph, ChevGlyph, MeGlyph, PlusGlyph } from '../../auth/mytrips/spend/icons.jsx';
import { PinGlyph } from '../../auth/mytrips/cardGlyphs.jsx';
import { localToday } from '../../lib/myTrips.js';
import { useUndo, UndoToast } from '../DayPlanPanel.jsx';
import { notePlan } from './noteRows.js';
import { walletPasses } from './docWallet.js';
import '../../styles/77-trip-photos-notes.css';
import '../../styles/78-trip-kit.css';
import {
  listFiles, addFiles, readFile, deleteFile, filesAvailable, fmtBytes, MAX_FILE_BYTES,
} from '../dayFileStore.js';

const ACCEPT = 'application/pdf,image/*';

/** An image document earns a real picture; a PDF or anything else its mark. */
function Thumb({ id, type, name }) {
  const [url, setUrl] = useState('');
  const isImage = (type || '').startsWith('image/');
  useEffect(() => {
    if (!isImage) return undefined;
    let dead = false;
    let made = '';
    readFile(id).then((blob) => {
      if (dead || !blob) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    });
    return () => { dead = true; if (made) URL.revokeObjectURL(made); };
  }, [id, isImage]);
  if (url) return <img className="tnt-thumb" src={url} alt="" loading="lazy" decoding="async" />;
  const pdf = (type || '').includes('pdf') || (name || '').toLowerCase().endsWith('.pdf');
  return (
    <span className={`tnt-thumb is-mark${pdf ? ' is-pdf' : ''}`} aria-hidden="true">
      {pdf ? <ReceiptIcon size={32} /> : <TicketIcon size={32} />}
    </span>
  );
}

const NOTE_MS = 4000;
const weekdayOf = (lang, iso) => {
  try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)); } catch { return ''; }
};
const clock = (lang, ms) => {
  try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { hour: '2-digit', minute: '2-digit' }).format(new Date(Number(ms))); } catch { return ''; }
};

/**
 * One note to write or change. It asks first where the note belongs: the
 * whole trip or a day (comp v3 section 5); a day is picked with a stepper,
 * never a dropdown. Then a title and the words.
 */
function NoteSheet({ draft, days, todayN, onSave, onDelete, onClose }) {
  const { t } = useI18n();
  const [d, setD] = useState(draft);
  const titleRef = useRef(null);
  const steps = days.map((x) => x.n);
  const onDay = d.day != null;
  const at = Math.max(0, steps.indexOf(d.day));
  const can = Boolean((d.title || '').trim() || (d.text || '').trim());
  return (
    <SheetShell title={draft.id ? t('tp.notes.editTitle') : t('mt.addNote')} onClose={onClose} labelId="tnt-sheet-title" width={460}
      className="mte-menu-sheet tnt-sheet" initialFocusRef={draft.tripText ? null : titleRef}>
      <div className="tnt-form">
        {!draft.tripText && steps.length > 0 && (
          <Segmented block className="tnt-where" label={t('mtc.noteFor')} value={onDay ? 'day' : 'trip'}
            onChange={(v) => setD({ ...d, day: v === 'day' ? (d.day ?? (steps.includes(todayN) ? todayN : steps[0])) : null })}
            options={[{ value: 'trip', label: t('tp.wholeTrip') }, { value: 'day', label: t('mtc.aDay') }]} />
        )}
        {!draft.tripText && onDay && (
          <div className="tnt-step" role="group" aria-label={t('tp.photos.whichDay')}>
            <IconButton tone="plain" className="tnt-step-b" label={t('tp.notes.dayPrev')} disabled={at === 0} onClick={() => setD({ ...d, day: steps[at - 1] })}>
              <BackGlyph size={18} />
            </IconButton>
            <b aria-live="polite">{t('day.dayN', { n: d.day })}</b>
            <IconButton tone="plain" className="tnt-step-b" label={t('tp.notes.dayNext')} disabled={at >= steps.length - 1} onClick={() => setD({ ...d, day: steps[at + 1] })}>
              <ChevGlyph size={18} />
            </IconButton>
          </div>
        )}
        {!draft.tripText && (
          <label className="tnt-field">
            <span>{t('tp.notes.titleField')}</span>
            <input ref={titleRef} value={d.title || ''} maxLength={120} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </label>
        )}
        <label className="tnt-field">
          <span>{t('tp.notes.textField')}</span>
          <textarea value={d.text || ''} rows={5} placeholder={t('tp.notes.hint')} onChange={(e) => setD({ ...d, text: e.target.value })} />
        </label>
        <div className="tnt-acts">
          {draft.id && (
            <Button variant="quiet" className="tnt-del-note" iconStart={<TrashIcon size={16} />} haptic="confirm" onClick={() => onDelete(draft)}>
              {t('tp.notes.delete')}
            </Button>
          )}
          <Button variant="primary" className="tnt-save" haptic="confirm" disabled={!can} onClick={() => onSave(d)} data-tnt="save">
            {t('qa.save')}
          </Button>
        </div>
      </div>
    </SheetShell>
  );
}

/** One document, large: its picture or mark, its name and size, Open and Delete. */
function DocSheet({ file, onOpen, onDelete, onClose }) {
  const { t } = useI18n();
  return (
    <SheetShell title={file.name} onClose={onClose} labelId="tnt-doc-title" width={520} className="mte-menu-sheet tnt-sheet tnt-docsheet">
      <div className="tnt-doc-view" data-tnt="doc">
        <Thumb id={file.id} type={file.type} name={file.name} />
        <span className="tnt-meta">{fmtBytes(file.size)}</span>
        <div className="tnt-acts">
          <Button variant="quiet" className="tnt-del" iconStart={<TrashIcon size={16} />} haptic="confirm"
            aria-label={t('tp.docs.delete', { name: file.name })} onClick={() => onDelete(file)} data-tnt="doc-del">
            {t('mtc.docDelete')}
          </Button>
          <Button variant="primary" className="tnt-save" haptic="tick" onClick={() => onOpen(file)} data-tnt="doc-open">
            {t('mtc.docOpen')}
          </Button>
        </div>
      </div>
    </SheetShell>
  );
}

/**
 * The trip page's Notes tab (T1015, owner: "it doesn't work; simple, clean,
 * with uploaded documents"). After a research round (TripIt's Documents
 * section with one +, Google Wallet's private on-device documents, the
 * Rick Steves and Fodor's threads on what travellers keep: bookings, a
 * passport scan, insurance, tickets, emergency contacts, addresses).
 *
 * K1 trip overview phase 4 (comp v2 section 4, Notities): words only, the
 * photos have their own tab. Per day a heading ("Dag 10", "donderdag"),
 * then each note as a row on the ground (no white card): who wrote it and
 * when ("Sanne om 14:20", no middle dot, owner note 46) over a bold title
 * and the words. A row opens the note to change or delete it (with Undo).
 *
 * Phase 5c (comp v3 section 5, approved unchanged, owner notes 47 and 48):
 * the heading "Notities" with a "+ Notitie" pill; the whole trip's notes
 * pinned on a tint panel on top (not tied to a day; the trip's one notes
 * text from before, which the day planner writes too, is one of them); then
 * the days as built. The add sheet asks "Hele reis" or a day.
 *
 * Documents are a wallet of stacked passes: each pass an umber, its title
 * and a key (PDF, JPG) on the right, the newest in front and taller (a
 * flight's with a barcode band). A tap opens it large (its picture, Open,
 * Delete with Undo). Empty, three outlined slots say what goes in, then
 * Scan (the camera at once) and Bestand. The files stay in this browser
 * (dayFileStore: IndexedDB, never uploaded), so they open offline too.
 *
 *   planId     the plan the files belong to
 *   notes      the trip's notes text;  onNotes(text)
 *   extras, onExtras(next)   the trip's extras (noteRows); onExtras returns false when the phone refused them
 *   days       [{ n, iso, place }], the trip's days
 */
export function TripNotes({ planId, notes = '', onNotes, extras = null, onExtras = null, days = [], part = null }) {
  // K1 round 2 (L11): under Notities | Boekingen the notes and the documents
  // show apart (`part` 'notes' or 'docs'); without it both, as before.
  const showNotes = part !== 'docs';
  const showDocs = part !== 'notes';
  const { t, lang } = useI18n();
  const user = useOptionalAuth()?.user || null;
  const myId = user?.id || null;
  const myName = user?.user_metadata?.full_name || user?.user_metadata?.name || '';
  const rows = useMemo(() => extras?.noteRows || [], [extras]);
  const [gone, setGone] = useState(() => new Set());
  const plan = useMemo(() => notePlan(rows.filter((r) => !gone.has(r.id)), gone.has('trip-text') ? '' : notes), [rows, notes, gone]);
  const today = localToday();
  const todayN = days.find((d) => d.iso === today)?.n || null;
  const [editing, setEditing] = useState(null);
  const [fresh, setFresh] = useState('');
  const [line, setLine] = useState(null);
  const lineTimer = useRef(0);
  const say = (text) => {
    window.clearTimeout(lineTimer.current);
    setLine({ id: Date.now(), text });
    lineTimer.current = window.setTimeout(() => setLine(null), NOTE_MS);
  };
  useEffect(() => () => window.clearTimeout(lineTimer.current), []);
  const write = (next) => (onExtras ? onExtras({ ...(extras || {}), noteRows: next }) !== false : false);
  const saveNote = (d) => {
    if (d.tripText) {
      onNotes?.(d.text || '');
      setEditing(null);
      return;
    }
    const row = {
      id: d.id || `n${Date.now()}`, day: d.day ?? null, title: (d.title || '').trim(), text: (d.text || '').trim(),
      at: d.at ?? Date.now(), by: d.id ? (d.by ?? null) : myId, name: d.id ? (d.name || '') : myName,
    };
    const next = d.id ? rows.map((r) => (r.id === d.id ? row : r)) : [row, ...rows];
    if (!write(next)) { say(t('tp.notes.full')); return; }
    setEditing(null);
    setFresh(row.id);
    say(t('tp.notes.kept'));
  };
  const dropNote = (d) => {
    setEditing(null);
    const unhide = () => setGone((s) => { const n = new Set(s); n.delete(d.id); return n; });
    setGone((s) => new Set(s).add(d.id));
    offer(t('tp.notes.deleted'), unhide, () => {
      if (d.tripText) onNotes?.('');
      else write(rows.filter((r) => r.id !== d.id));
      unhide();
    });
  };
  const whoOf = (r) => (!r.by || r.by === myId ? t('sp.you') : (r.name || ''));

  const [files, setFiles] = useState([]);
  const [ready, setReady] = useState(true);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState('');
  const [hidden, setHidden] = useState(() => new Set());
  const [viewing, setViewing] = useState(null);
  const inputRef = useRef(null);
  const scanRef = useRef(null);
  const { pending, offer, undo } = useUndo();

  const refresh = useCallback(async () => { setFiles(await listFiles(planId)); }, [planId]);
  useEffect(() => {
    let dead = false;
    filesAvailable().then((ok) => { if (!dead) setReady(ok); });
    refresh();
    return () => { dead = true; };
  }, [refresh]);

  const take = async (list) => {
    if (!list?.length || busy) return;
    setBusy(true);
    setProblem('');
    const { rejected } = await addFiles(planId, list);
    if (rejected.length) {
      const r = rejected[0];
      setProblem(r.code === 'size'
        ? t('dayws.fileTooBig', { name: r.name, mb: Math.round(MAX_FILE_BYTES / (1024 * 1024)) })
        : r.code === 'full' ? t('dayws.fileFull') : t('dayws.fileFailed', { name: r.name }));
    }
    await refresh();
    setBusy(false);
  };

  const open = async (f) => {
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
    setViewing(null);
    const unhide = () => setHidden((s) => { const n = new Set(s); n.delete(f.id); return n; });
    setHidden((s) => new Set(s).add(f.id));
    offer(t('dayws.fileDeleted'), unhide, async () => { await deleteFile(f.id); await refresh(); unhide(); });
  };
  const shown = files.filter((f) => !hidden.has(f.id));
  const passes = walletPasses(shown);

  const noteRow = (r, { pinned = false } = {}) => {
    const who = r.tripText ? '' : whoOf(r);
    const time = r.at ? clock(lang, r.at) : '';
    const mine = !r.by || r.by === myId;
    // On the pin the author shows only when it is someone else (comp v3: title and words).
    const byLine = pinned ? (!mine && who ? who : '') : (who && (time ? t('tp.notes.byAt', { who, time }) : who));
    return (
      <li key={r.id} className={`tnt-note${fresh === r.id ? ' is-fresh' : ''}`}>
        <Pressable className="tnt-note-b" haptic="tick" onClick={() => setEditing(r)} data-tnt="note">
          {!pinned && !r.tripText && (
            <span className={`tnt-av${mine ? ' is-me' : ''}`} aria-hidden="true">
              {mine ? <MeGlyph size={16} /> : (who || '?').slice(0, 1).toLocaleUpperCase()}
            </span>
          )}
          <span className="tnt-note-tx">
            {byLine && <small>{byLine}</small>}
            {r.title && <b>{r.title}</b>}
            {r.text && <span>{r.text}</span>}
          </span>
        </Pressable>
      </li>
    );
  };
  const none = plan.whole.length === 0 && plan.days.length === 0;

  const addNote = () => setEditing({ day: todayN, title: '', text: '' });

  return (
    <div className={`tnt${part ? ` is-${part}` : ''}`}>
      {showNotes && <section className="tnt-block tnt-notes-list" aria-labelledby="tnt-notes-h">
        {/* Under the switch the tab names the list; the heading stays for a screen reader. */}
        <div className={`tnt-head${none && part ? ' is-empty' : ''}`}>
          <h2 className={`tnt-h${part ? ' sr-only' : ''}`} id="tnt-notes-h">{t('tp.notes.title')}</h2>
          {onExtras && !(none && part) && (
            <Button variant="primary" size="sm" className="tnt-add tnt-addnote" haptic="tick" iconStart={<PlusGlyph size={16} />}
              aria-label={t('mt.addNote')} onClick={addNote} data-tnt="add">
              {t('mtc.noteAdd')}
            </Button>
          )}
        </div>
        {none && (
          // K1 round 2 (L5, comp `Notities.dc.html`): the notebook and the
          // speech bubble, the title and one way on.
          <div className="tnt-none" data-tnt="none">
            <svg className="kit-pic tnt-none-pic" viewBox="0 0 190 150" aria-hidden="true">
              <ellipse className="kp-shade" cx="95" cy="138" rx="66" ry="8" />
              <g transform="rotate(4 90 74)">
                <rect className="kp-paper" x="44" y="20" width="96" height="112" rx="12" />
                <rect className="kp-mark" x="58" y="42" width="52" height="7" rx="3.5" />
                <rect className="kp-line" x="58" y="60" width="66" height="5" rx="2.5" />
                <rect className="kp-line" x="58" y="72" width="60" height="5" rx="2.5" />
                <rect className="kp-line" x="58" y="84" width="44" height="5" rx="2.5" />
              </g>
              <path className="kp-bubble" d="M118 88h44a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10h-22l-12 10v-10h-10a10 10 0 0 1-10-10V98a10 10 0 0 1 10-10z" />
              <rect className="kp-bubble-line" x="124" y="101" width="34" height="4" rx="2" />
              <rect className="kp-bubble-line" x="124" y="110" width="24" height="4" rx="2" />
            </svg>
            <b>{t('tp.notes.empty')}</b>
            {part && onExtras && (
              <Button variant="primary" className="tnt-none-go" haptic="tick" iconStart={<PlusGlyph size={20} />}
                aria-label={t('mt.addNote')} onClick={addNote} data-tnt="add">
                {t('mtc.noteAdd')}
              </Button>
            )}
          </div>
        )}
        {plan.whole.length > 0 && (
          <div className="tnt-pin" data-tnt="pin" data-day="">
            <h3 className="tnt-pin-h"><PinGlyph size={12} />{t('tp.wholeTrip')}</h3>
            <ul className="tnt-rows">{plan.whole.map((r) => noteRow(r, { pinned: true }))}</ul>
          </div>
        )}
        {plan.days.map((g) => {
          const d = days.find((x) => x.n === g.day) || null;
          return (
            <div key={g.day} className="tnt-day" data-day={g.day}>
              <h3 className="tnt-dayh">
                <b>{t('day.dayN', { n: g.day })}</b>
                {d?.iso && <small>{weekdayOf(lang, d.iso)}</small>}
              </h3>
              <ul className="tnt-rows">{g.notes.map((r) => noteRow(r))}</ul>
            </div>
          );
        })}
      </section>}

      {showDocs && <section
        className={`tnt-block tnt-docs${over ? ' is-over' : ''}`}
        aria-labelledby="tnt-docs-h"
        onDragOver={ready ? (e) => { e.preventDefault(); setOver(true); } : undefined}
        onDragLeave={() => setOver(false)}
        onDrop={ready ? (e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); } : undefined}
      >
        <div className="tnt-head">
          <h2 className="tnt-h" id="tnt-docs-h">
            {t('tp.docs.title')}
            {shown.length > 0 && <span className="tnt-count">{shown.length}</span>}
          </h2>
          {ready && shown.length > 0 && (
            <Button variant="primary" size="sm" className="tnt-add" haptic="tick" iconStart={<PlusGlyph size={16} />}
              onClick={() => inputRef.current?.click()} disabled={busy} data-tnt="doc-add">
              {t('tp.docs.add')}
            </Button>
          )}
          <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden data-tnt="file"
            onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
          <input ref={scanRef} type="file" accept="image/*" capture="environment" hidden data-tnt="scan"
            onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
        </div>

        {!ready && <p className="tnt-quiet">{t('dayws.filesUnavailable')}</p>}
        {problem && <p className="tnt-problem" role="alert">{problem}</p>}

        {ready && shown.length === 0 && (
          <div className="tnt-wallet-empty" data-tnt="wallet-empty">
            <div className="tnt-wallet is-empty" aria-hidden="true">
              <span className="tnt-slot"><small>{t('mtc.slotInsurance')}</small></span>
              <span className="tnt-slot"><small>{t('mtc.slotStay')}</small></span>
              <span className="tnt-slot is-front">
                <small>{t('mtc.slotFlight')}</small>
                <b>{t('mtc.docsEmptyTitle')}</b>
                <span>{t('mtc.docsOffline')}</span>
              </span>
            </div>
            <p className="sr-only">{`${t('mtc.docsEmptyTitle')}. ${t('mtc.docsOffline')}`}</p>
            <div className="tnt-wbtns">
              <Button variant="primary" className="tnt-scan" haptic="tick" iconStart={<CamGlyph size={18} />}
                onClick={() => scanRef.current?.click()} disabled={busy} data-tnt="doc-scan">
                {t('mtc.docsScan')}
              </Button>
              <Button variant="secondary" className="tnt-file" haptic="tick"
                onClick={() => inputRef.current?.click()} disabled={busy} data-tnt="doc-file">
                {t('mtc.docsFile')}
              </Button>
            </div>
          </div>
        )}

        {passes.length > 0 && (
          <ol className="tnt-wallet" data-tnt="wallet">
            {passes.map((p) => (
              <li key={p.file.id} className={`tnt-pass is-${p.kind}${p.depth === 0 ? ' is-front' : ''}`} data-depth={Math.min(p.depth, 2)}>
                <Pressable className="tnt-pass-b" haptic="tick" onClick={() => setViewing(p.file)}
                  aria-label={t('tp.docs.open', { name: p.file.name })} data-tnt="pass">
                  {p.kind === 'flight' && <small className="tnt-pass-kind">{t('mtc.slotFlight')}</small>}
                  <b className="tnt-pass-t">{p.title}</b>
                  {p.key && <span className="tnt-pass-k">{p.key}</span>}
                  {p.depth === 0 && p.kind === 'flight' && <span className="tnt-pass-bars" aria-hidden="true" />}
                </Pressable>
              </li>
            ))}
          </ol>
        )}

        {/* T1016 (owner): no line about where the files are kept. */}
      </section>}
      {pending && <UndoToast pending={pending} onUndo={undo} />}
      {editing && <NoteSheet draft={editing} days={days} todayN={todayN} onSave={saveNote} onDelete={dropNote} onClose={() => setEditing(null)} />}
      {viewing && <DocSheet file={viewing} onOpen={open} onDelete={drop} onClose={() => setViewing(null)} />}
      {line && createPortal(<DarkLine key={line.id} className="tph-note" text={line.text} onClose={() => setLine(null)} />, document.body)}
    </div>
  );
}

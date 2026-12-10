import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { DarkLine } from '../../components/ui/DarkLine.jsx';
import { PlusIcon, TrashIcon, ReceiptIcon, TicketIcon } from '../../components/Icons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useOptionalAuth } from '../../auth/AuthContext.jsx';
import { BackGlyph, ChevGlyph, MeGlyph, NoteGlyph, PlusGlyph } from '../../auth/mytrips/spend/icons.jsx';
import { localToday } from '../../lib/myTrips.js';
import { useUndo, UndoToast } from '../DayPlanPanel.jsx';
import { noteGroups } from './noteRows.js';
import '../../styles/77-trip-photos-notes.css';
import {
  listFiles, addFiles, readFile, deleteFile, filesAvailable, fmtBytes, MAX_FILE_BYTES,
} from '../dayFileStore.js';

const ACCEPT = 'application/pdf,image/*';

/** An image document earns a real thumbnail; a PDF or anything else its mark. */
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
      {pdf ? <ReceiptIcon size={18} /> : <TicketIcon size={18} />}
      {pdf && <small>PDF</small>}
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

/** One note to write or change: the day (a stepper, never a dropdown), a title and the words. */
function NoteSheet({ draft, days, onSave, onDelete, onClose }) {
  const { t } = useI18n();
  const [d, setD] = useState(draft);
  const titleRef = useRef(null);
  // Hele reis, then each trip day.
  const steps = [null, ...days.map((x) => x.n)];
  const at = Math.max(0, steps.indexOf(d.day ?? null));
  const dayWord = d.day ? t('day.dayN', { n: d.day }) : t('tp.wholeTrip');
  const can = Boolean((d.title || '').trim() || (d.text || '').trim());
  return (
    <SheetShell title={draft.id ? t('tp.notes.editTitle') : t('mt.addNote')} onClose={onClose} labelId="tnt-sheet-title" width={460}
      className="mte-menu-sheet tnt-sheet" initialFocusRef={draft.tripText ? null : titleRef}>
      <div className="tnt-form">
        {!draft.tripText && (
          <div className="tnt-step" role="group" aria-label={t('tp.photos.whichDay')}>
            <IconButton tone="plain" className="tnt-step-b" label={t('tp.notes.dayPrev')} disabled={at === 0} onClick={() => setD({ ...d, day: steps[at - 1] })}>
              <BackGlyph size={18} />
            </IconButton>
            <b aria-live="polite">{dayWord}</b>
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

/**
 * The trip page's Notes tab (T1015, owner: "it doesn't work; simple, clean,
 * with uploaded documents"). After a research round (TripIt's Documents
 * section with one +, Google Wallet's private on-device documents, the
 * Rick Steves and Fodor's threads on what travellers keep: bookings, a
 * passport scan, insurance, tickets, emergency contacts, addresses):
 *
 *   Notes      one field that saves as it is typed, with the plan's synced
 *              extras (small, useful on every device)
 *   Documents  one Add (on a phone it offers the camera or a file), then a
 *              row per file: its thumbnail or PDF mark, its name, its size;
 *              a tap opens it, the bin removes it (with Undo). The files stay
 *              in this browser (dayFileStore: IndexedDB, never uploaded), and
 *              one quiet line says so.
 *
 * K1 trip overview phase 4 (comp v2 section 4, Notities): words only, the
 * photos have their own tab. Per day a heading ("Dag 10", "donderdag"),
 * then each note as a row on the ground (no white card): who wrote it and
 * when ("Sanne om 14:20", no middle dot, owner note 46) over a bold title
 * and the words. A row opens the note to change or delete it (with Undo);
 * Notitie toevoegen writes one, today's day picked while the trip runs. The
 * trip's one notes text (the day planner writes it too) is the row for the
 * whole trip. Documents stay below, as before.
 *
 *   planId     the plan the files belong to
 *   notes      the trip's notes text;  onNotes(text)
 *   extras, onExtras(next)   the trip's extras (noteRows); onExtras returns false when the phone refused them
 *   days       [{ n, iso, place }], the trip's days
 */
export function TripNotes({ planId, notes = '', onNotes, extras = null, onExtras = null, days = [] }) {
  const { t, lang } = useI18n();
  const user = useOptionalAuth()?.user || null;
  const myId = user?.id || null;
  const myName = user?.user_metadata?.full_name || user?.user_metadata?.name || '';
  const rows = useMemo(() => extras?.noteRows || [], [extras]);
  const [gone, setGone] = useState(() => new Set());
  const groups = useMemo(() => noteGroups(rows.filter((r) => !gone.has(r.id)), gone.has('trip-text') ? '' : notes), [rows, notes, gone]);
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
  const inputRef = useRef(null);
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
    const unhide = () => setHidden((s) => { const n = new Set(s); n.delete(f.id); return n; });
    setHidden((s) => new Set(s).add(f.id));
    offer(t('dayws.fileDeleted'), unhide, async () => { await deleteFile(f.id); await refresh(); unhide(); });
  };
  const shown = files.filter((f) => !hidden.has(f.id));

  return (
    <div className="tnt">
      <section className="tnt-block tnt-notes-list" aria-labelledby="tnt-notes-h">
        <h2 className="sr-only" id="tnt-notes-h">{t('tp.notes.title')}</h2>
        {groups.length === 0 && (
          <div className="tnt-none">
            <span className="tnt-none-ic" aria-hidden="true"><NoteGlyph size={26} /></span>
            <b>{t('tp.notes.empty')}</b>
          </div>
        )}
        {groups.map((g) => {
          const d = g.day ? days.find((x) => x.n === g.day) : null;
          return (
            <div key={g.day ?? 'trip'} className="tnt-day" data-day={g.day ?? ''}>
              <h3 className="tnt-dayh">
                <b>{g.day ? t('day.dayN', { n: g.day }) : t('tp.wholeTrip')}</b>
                {d?.iso && <small>{weekdayOf(lang, d.iso)}</small>}
              </h3>
              <ul className="tnt-rows">
                {g.notes.map((r) => {
                  const who = r.tripText ? '' : whoOf(r);
                  const time = r.at ? clock(lang, r.at) : '';
                  const mine = !r.by || r.by === myId;
                  return (
                    <li key={r.id} className={`tnt-note${fresh === r.id ? ' is-fresh' : ''}`}>
                      <Pressable className="tnt-note-b" haptic="tick" onClick={() => setEditing(r)} data-tnt="note">
                        {!r.tripText && (
                          <span className={`tnt-av${mine ? ' is-me' : ''}`} aria-hidden="true">
                            {mine ? <MeGlyph size={16} /> : (who || '?').slice(0, 1).toLocaleUpperCase()}
                          </span>
                        )}
                        <span className="tnt-note-tx">
                          {who && <small>{time ? t('tp.notes.byAt', { who, time }) : who}</small>}
                          {r.title && <b>{r.title}</b>}
                          {r.text && <span>{r.text}</span>}
                        </span>
                      </Pressable>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        {onExtras && (
          <div className="tnt-addbar">
            <Button variant="primary" className="tnt-addnote" haptic="tick" iconStart={<PlusGlyph size={20} />}
              onClick={() => setEditing({ day: todayN, title: '', text: '' })} data-tnt="add">
              {t('mt.addNote')}
            </Button>
          </div>
        )}
      </section>

      <section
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
          {ready && (
            <Button variant="primary" size="sm" className="tnt-add" iconStart={<PlusIcon size={16} />}
              onClick={() => inputRef.current?.click()} disabled={busy}>
              {t('tp.docs.add')}
            </Button>
          )}
          <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden
            onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
        </div>

        {!ready && <p className="tnt-quiet">{t('dayws.filesUnavailable')}</p>}
        {problem && <p className="tnt-problem" role="alert">{problem}</p>}

        {ready && shown.length === 0 && (
          <button type="button" className="tnt-empty" onClick={() => inputRef.current?.click()} disabled={busy}>
            <span className="tnt-empty-ic" aria-hidden="true"><PlusIcon size={20} /></span>
            <span className="tnt-empty-text">
              <b>{t('tp.docs.emptyTitle')}</b>
            </span>
          </button>
        )}

        {shown.length > 0 && (
          <ul className="tnt-list">
            {shown.map((f) => (
              <li key={f.id} className="tnt-row">
                <button type="button" className="tnt-open" onClick={() => open(f)} aria-label={t('tp.docs.open', { name: f.name })}>
                  <Thumb id={f.id} type={f.type} name={f.name} />
                  <span className="tnt-info">
                    <span className="tnt-name">{f.name}</span>
                    <span className="tnt-meta">{fmtBytes(f.size)}</span>
                  </span>
                </button>
                <IconButton tone="plain" className="tnt-del" label={t('tp.docs.delete', { name: f.name })} onClick={() => drop(f)}>
                  <TrashIcon size={18} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}

        {/* T1016 (owner): no line about where the files are kept. */}
      </section>
      {pending && <UndoToast pending={pending} onUndo={undo} />}
      {editing && <NoteSheet draft={editing} days={days} onSave={saveNote} onDelete={dropNote} onClose={() => setEditing(null)} />}
      {line && createPortal(<DarkLine key={line.id} className="tph-note" text={line.text} onClose={() => setLine(null)} />, document.body)}
    </div>
  );
}

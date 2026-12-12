import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { DarkLine } from '../../components/ui/DarkLine.jsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { useOptionalAuth } from '../../auth/AuthContext.jsx';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { BackGlyph, CamGlyph, ChevGlyph, CloseGlyph, ShareGlyph } from '../../auth/mytrips/spend/icons.jsx';
import { addTripPhotos, MAX_PHOTOS } from '../../auth/pastTripMemory.js';
import { readPhoto } from '../../auth/readPhoto.js';
import { cityLabel } from '../../lib/placeName.js';
import { loadTripExtras, subscribeDayPlanStore } from '../dayPlanStore.js';
import { photoGroups, tripDays, wallKinds, photoRatio } from './photoWall.js';
import '../../styles/77-trip-photos-notes.css';

const NOTE_MS = 4000;
const fmt = (lang, iso, opts) => {
  try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`)); } catch { return ''; }
};
const clock = (lang, ms) => {
  try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { hour: '2-digit', minute: '2-digit' }).format(new Date(Number(ms))); } catch { return ''; }
};
const upper = (s) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);

/** A data URL (or our own path) as a file to share. */
async function photoFile(src, name) {
  let blob;
  if (src.startsWith('data:')) {
    const [head, body] = src.split(',');
    const type = (head.match(/^data:([^;]+)/) || [])[1] || 'image/jpeg';
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blob = new Blob([bytes], { type });
  } else {
    blob = await (await fetch(src)).blob();
  }
  return new File([blob], name, { type: blob.type || 'image/jpeg' });
}

/**
 * A photo full size (comp v2 section 4, "Een foto open"): the trip's photos
 * on one dark ground, swiped one at a time; the place, the date and time,
 * who added it; close and share. Arrow keys and the pointer's arrows step,
 * Escape closes.
 *
 *   items    [{ id, src, place, when, who }] in the wall's order
 *   start    the index tapped
 */
function PhotoViewer({ items, start, onClose }) {
  const { t } = useI18n();
  const panel = useRef(null);
  const track = useRef(null);
  const [at, setAt] = useState(start);
  useFocusTrap(panel, onClose);
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = start * el.clientWidth;
  }, [start]);
  const go = (i) => {
    const el = track.current;
    if (!el) return;
    const n = Math.max(0, Math.min(items.length - 1, i));
    el.scrollTo({ left: n * el.clientWidth, behavior: 'instant' });
    setAt(n);
  };
  const onScroll = () => {
    const el = track.current;
    if (el && el.clientWidth) setAt(Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); }
  };
  const share = async () => {
    const p = items[at];
    if (!p) return;
    const name = `viantra-${at + 1}.jpg`;
    try {
      const file = await photoFile(p.src, name);
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: p.place || undefined }); return; }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    // No share sheet (a desktop browser): the photo saves instead.
    const a = document.createElement('a');
    a.href = p.src;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const cur = items[at] || items[0];
  return createPortal(
    <div className="tph-viewer" role="dialog" aria-modal="true" aria-label={t('tp.tab.photos')} ref={panel} onKeyDown={onKeyDown} data-testid="tph-viewer">
      <div className="tph-track" ref={track} onScroll={onScroll}>
        {items.map((p, i) => (
          <figure key={p.id} className="tph-slide" aria-hidden={i !== at}>
            <img src={p.src} alt={p.place || ''} decoding="async" />
          </figure>
        ))}
      </div>
      <div className="tph-vtop">
        <Pressable className="tph-vdisc" aria-label={t('saved.close')} haptic="tick" onClick={onClose} data-tph="close"><CloseGlyph size={20} /></Pressable>
        <Pressable className="tph-vdisc" aria-label={t('tp.photos.share')} haptic="tick" onClick={share} data-tph="share"><ShareGlyph size={20} /></Pressable>
      </div>
      {items.length > 1 && (
        <>
          <Pressable className="tph-vdisc tph-vprev" aria-label={t('tp.photos.prev')} haptic="tick" disabled={at === 0} onClick={() => go(at - 1)}><BackGlyph size={20} /></Pressable>
          <Pressable className="tph-vdisc tph-vnext" aria-label={t('tp.photos.next')} haptic="tick" disabled={at === items.length - 1} onClick={() => go(at + 1)}><ChevGlyph size={20} /></Pressable>
        </>
      )}
      <div className="tph-vfoot" aria-live="polite">
        {items.length > 1 && (
          <span className="tph-dots" aria-hidden="true">{items.map((p, i) => <i key={p.id} className={i === at ? 'is-on' : ''} />)}</span>
        )}
        {cur?.place && <b>{cur.place}</b>}
        <small>{[cur?.when, cur?.who].filter(Boolean).join(', ')}</small>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The trip's Foto's tab (K1 trip overview phase 4, comp v2 section 4). Per
 * day a heading "Dag 10" with "donderdag in Genoa" (no middle dot, owner note
 * 46) and the day's photos as one wall without frames, edge to edge on a
 * phone, the first one big. A tap opens the photo full size. The round
 * camera adds photos: to today while the trip runs, else to the day picked
 * first. Photos of every trip show, past, live and coming. A full phone
 * says so instead of "1 photo added" (the write is checked).
 *
 *   planKey      the trip's plan key (its extras hold the photos)
 *   stopDetails, tripStart   the trip, for each day's date and town
 *   todayN       today's trip day while the trip runs, else null
 */
export function TripPhotos({ planKey, stopDetails, tripStart, todayN = null }) {
  const { t, lang } = useI18n();
  const myId = useOptionalAuth()?.user?.id || null;
  const [tick, setTick] = useState(0);
  useEffect(() => subscribeDayPlanStore((e) => { if (e.planId === planKey) setTick((n) => n + 1); }), [planKey]);
  const photos = useMemo(() => loadTripExtras(planKey).memory?.photos || [], [planKey, tick]); // eslint-disable-line react-hooks/exhaustive-deps -- tick re-reads storage
  const days = useMemo(() => tripDays(stopDetails, tripStart), [stopDetails, tripStart]);
  const dayOf = (n) => days.find((d) => d.n === n) || null;
  const groups = useMemo(() => photoGroups(photos), [photos]);

  // One list for the viewer, in the wall's order, each with its line.
  const items = useMemo(() => groups.flatMap((g) => g.photos.map((p) => {
    const d = g.day ? dayOf(g.day) : null;
    const date = d?.iso ? fmt(lang, d.iso, { weekday: 'long', day: 'numeric', month: 'short' }) : '';
    const time = p.at ? clock(lang, p.at) : '';
    const when = upper(date && time ? t('tp.photos.at', { date, time }) : date || time);
    const who = !p.by || p.by === myId ? t('sp.you') : (p.name || '');
    return { id: p.id, src: p.src, place: d ? cityLabel(d.place) : '', when, who };
  })), [groups, days, lang, myId]); // eslint-disable-line react-hooks/exhaustive-deps -- dayOf and t follow days and lang
  const [open, setOpen] = useState(null);
  // Each photo's own shape, read when it loads, so the wall shows it whole.
  const [ratios, setRatios] = useState({});
  const measure = (id) => (e) => {
    const r = photoRatio(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight);
    setRatios((m) => (m[id] === r ? m : { ...m, [id]: r }));
  };

  const [note, setNote] = useState(null);
  const noteTimer = useRef(0);
  const say = useCallback((text) => {
    window.clearTimeout(noteTimer.current);
    setNote({ id: Date.now(), text });
    noteTimer.current = window.setTimeout(() => setNote(null), NOTE_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);

  const fileRef = useRef(null);
  const forDay = useRef(todayN);
  const [picking, setPicking] = useState(false);
  const ask = () => {
    if (todayN) { forDay.current = todayN; fileRef.current?.click(); return; }
    setPicking(true);
  };
  const add = async (list) => {
    const files = [...(list || [])].filter((f) => f.type.startsWith('image/'));
    if (fileRef.current) fileRef.current.value = '';
    if (!files.length) return;
    const day = forDay.current;
    const read = [];
    let failed = false;
    for (const f of files) {
      try {
        read.push({ id: `ph${Date.now()}${read.length}`, src: await readPhoto(f), caption: '', day, at: Date.now(), by: myId });
      } catch { failed = true; }
    }
    const r = addTripPhotos(planKey, read);
    if (!r.ok) say(t('tp.photos.full'));
    else if (r.added) say(t(r.added === 1 ? 'mt.photoAdded1' : 'mt.photoAddedN', { n: r.added, day }));
    else if (r.capped) say(t('saved.pastPhotoCap', { n: MAX_PHOTOS }));
    else if (failed) say(t('saved.pastPhotoFailed'));
  };

  let k = 0;
  return (
    <div className="tph" data-testid="tpg-photos">
      {groups.length === 0 && (
        <div className="tph-empty">
          <span className="tph-empty-ic" aria-hidden="true"><CamGlyph size={28} /></span>
          <b>{t('tp.photos.empty')}</b>
        </div>
      )}
      {groups.map((g) => {
        const d = g.day ? dayOf(g.day) : null;
        const kinds = wallKinds(g.photos.length);
        const weekday = d?.iso ? fmt(lang, d.iso, { weekday: 'long' }) : '';
        return (
          <section key={g.day ?? 'trip'} className="tph-day" data-day={g.day ?? ''} aria-label={g.day ? t('day.dayN', { n: g.day }) : t('tp.wholeTrip')}>
            <h2 className="tph-dayh">
              <b>{g.day ? t('day.dayN', { n: g.day }) : t('tp.wholeTrip')}</b>
              {d && weekday && <small>{t('tp.photos.dayIn', { weekday, place: cityLabel(d.place) })}</small>}
            </h2>
            <div className="tph-wall">
              {g.photos.map((p, i) => {
                const idx = k++;
                // Until it loads, a camera's 4:3, so the wall barely moves when the real shape arrives.
                const r = ratios[p.id] || 1.333;
                // The day's first photo, when it lies flat, still leads the wall across the width.
                const lead = i === 0 && r >= 1 && kinds[i] !== 'half';
                return (
                  <Pressable key={p.id} className={`tph-tile is-${kinds[i]}${lead ? ' is-lead' : ''}`} haptic="tick" onClick={() => setOpen(idx)}
                    style={{ '--r': r }}
                    aria-label={g.day ? t('tp.photos.openN', { i: i + 1, day: g.day }) : t('tp.photos.openTrip', { i: i + 1 })}>
                    <img src={p.src} alt="" loading="lazy" decoding="async" onLoad={measure(p.id)} />
                  </Pressable>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="tph-fabwrap">
        <Pressable className="tph-fab" haptic="tick" aria-label={t('mte.addPhotos')} onClick={ask} data-tph="add">
          <CamGlyph size={24} />
        </Pressable>
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden data-tph="file" onChange={(e) => add(e.target.files)} />

      {picking && (
        <MenuSheet title={t('tp.photos.whichDay')} labelId="tph-day-title" onClose={() => setPicking(false)}>
          {(close) => days.filter((d) => d.n <= Math.max(1, days.length - 1)).map((d) => (
            // The file chooser opens inside this tap, as phones ask.
            <MenuRow key={d.n} onClick={() => { forDay.current = d.n; fileRef.current?.click(); close(); }}>
              {t('day.dayN', { n: d.n })}
              {d.iso && <small className="tph-pick-sub">{t('tp.photos.dayIn', { weekday: fmt(lang, d.iso, { weekday: 'long' }), place: cityLabel(d.place) })}</small>}
            </MenuRow>
          ))}
        </MenuSheet>
      )}

      {open != null && items.length > 0 && <PhotoViewer items={items} start={Math.min(open, items.length - 1)} onClose={() => setOpen(null)} />}
      {note && createPortal(<DarkLine key={note.id} className="tph-note" text={note.text} onClose={() => setNote(null)} />, document.body)}
    </div>
  );
}


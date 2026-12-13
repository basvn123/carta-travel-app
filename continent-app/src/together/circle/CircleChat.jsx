import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { usePlaceNames } from '../PlaceName.jsx';
import { groupMessages, CHAT_MAX, NOTE_MAX } from './circleChat.js';
import { useCircleChat } from './useCircleChat.js';
import '../../styles/95-friends-r5-chat.css';

/**
 * A group's one chat (K1, Friends round 5, lane C, comp v13 board I; owner
 * note 67i: one chat per group about everything, where people share
 * thoughts, react and keep a shared album; it replaces the notes per step).
 * A full page on the sand, from the group's page or any step:
 *
 *   the head      back (to where it was opened from), the group's name, the
 *                 members' first names, the album disc
 *   the strip     "Album <n>", the newest three photos and an add tile; a tap
 *                 opens the album grid, a photo there the viewer
 *   the messages  others' in sand bubbles with a face and a name over each
 *                 run, yours in terracotta; a moved note says "<naam>, bij
 *                 <stap>"; a place proposed in Waar is a photo card with
 *                 "Stem" (to Waar); hearts sit as a small chip
 *   the composer  a pill: camera, the field, send
 *
 * A tap on a text or a card (or a long press on any message) opens its menu:
 * a heart, and Verwijder on your own. A photo opens the viewer, which has
 * both too. Without 087 the chat runs on 086's notes (circleChat.js): no
 * album, no camera, no hearts; a message is a note at `noteStep`.
 */

// Feather's camera in the house stroke (1.75, square caps), as the comp's camplus.
function CameraIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" focusable="false" className="hs-icon">
      <path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v11H4z" />
      <circle cx="12" cy="13.6" r="3.3" />
    </svg>
  );
}

const STEP_KEY = { who: 'fr.stepWho', when: 'fr.stepWhen', where: 'fr.stepWhere', trip: 'fr.stepTravel', done: 'fr.stepDone' };

// A press of half a second opens a message's menu on touch; the click after
// it is swallowed so the same press does not also open the photo or menu twice.
function useLongPress(onLong) {
  const timer = useRef(0);
  const start = useRef(null);
  const fired = useRef(false);
  const clear = () => { clearTimeout(timer.current); timer.current = 0; };
  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse') return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = setTimeout(() => { fired.current = true; onLong(); }, 500);
    },
    onPointerMove: (e) => {
      if (!timer.current || !start.current) return;
      if (Math.abs(e.clientX - start.current.x) > 10 || Math.abs(e.clientY - start.current.y) > 10) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onContextMenu: (e) => { if (fired.current) e.preventDefault(); },
    swallow: () => { if (fired.current) { fired.current = false; return true; } return false; },
  };
}

function dayLabel(day, t, lang) {
  const d = new Date(`${day}T12:00:00`);
  const today = new Date();
  const key = (x) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  if (key(d) === key(today)) return t('f5c.today');
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (key(d) === key(y)) return t('f5c.yesterday');
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, {
      day: 'numeric', month: 'long', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
    }).format(d);
  } catch { return day; }
}

function timeOf(iso, lang) {
  try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); } catch { return ''; }
}

/* A full-screen layer (the album grid, the photo viewer): a dialog with its own focus trap. */
function Layer({ label, onClose, className = '', initialFocusRef, children }) {
  const ref = useRef(null);
  useFocusTrap(ref, onClose, { initialFocusRef });
  return createPortal(
    <div className={`f5c-layer ${className}`.trim()} role="dialog" aria-modal="true" aria-label={label} ref={ref}>
      {children}
    </div>,
    document.body,
  );
}

function Photo({ url, alt = '', className = '' }) {
  return url
    ? <img className={className} src={url} alt={alt} loading="lazy" decoding="async" />
    : <span className={`${className} is-wait`} aria-hidden="true" />;
}

function HeartChip({ h, onToggle, t, disabled }) {
  if (!h || h.n < 1) return null;
  return (
    <Pressable className={`f5c-heart${h.mine ? ' is-mine' : ''}`} haptic="tick" aria-pressed={h.mine} disabled={disabled}
      aria-label={t(h.mine ? 'f5c.heartsMine' : 'f5c.hearts', { n: h.n })} onClick={onToggle}>
      <span className="f5c-heart-pill"><HouseIcon.heartSolid size={12} /><span className="num">{h.n}</span></span>
    </Pressable>
  );
}

function Message({ m, mine, chat, ctx }) {
  const { t, name, onMenu, onPhoto, onVote, urls } = ctx;
  const press = useLongPress(() => onMenu(m));
  const h = chat.hearts[m.id];
  const heart = chat.mode === 'chat' ? <HeartChip h={h} t={t} onToggle={() => ctx.onHeart(m)} /> : null;
  if (m.kind === 'proposal') {
    const place = name(m.placeId);
    const d = ctx.destinations?.[m.placeId];
    return (
      <div className="f5c-msg f5c-msg-card">
        <div className="f5c-card">
          <Pressable className="f5c-card-main" aria-haspopup="menu" aria-label={t('f5c.menuOf', { what: t('f5c.proposed', { place }) })}
            {...press} onClick={() => { if (!press.swallow()) onMenu(m); }}>
            <span className="f5c-card-pic">
              {d?.image?.url
                ? <HeroImage url={d.image.url} image={d.image} city={d.city} iso2={d.iso2} maxWidth={640} sizes="300px" ratio={[12, 5]} />
                : <span className="f5c-card-blank" aria-hidden="true" />}
            </span>
            <span className="f5c-card-tx">{t('f5c.proposed', { place })}</span>
          </Pressable>
          <Pressable className="f5c-card-vote" haptic="tick" aria-label={t('f5c.voteOn', { place })} onClick={() => onVote()}>
            {t('f5c.vote')}
          </Pressable>
        </div>
        {heart}
      </div>
    );
  }
  if (m.kind === 'photo') {
    return (
      <div className={`f5c-msg f5c-msg-photo${mine ? ' is-mine' : ''}`}>
        <Pressable className="f5c-photo" aria-label={t('f5c.photoOf', { name: ctx.who(m.author) })} {...press}
          onClick={() => { if (!press.swallow()) onPhoto(m); }}>
          <Photo url={urls[m.photoPath]} className="f5c-photo-img" />
        </Pressable>
        {heart}
      </div>
    );
  }
  return (
    <div className={`f5c-msg${mine ? ' is-mine' : ''}`}>
      <Pressable className="f5c-bubble" aria-haspopup="menu" {...press}
        onClick={() => { if (!press.swallow()) onMenu(m); }}>
        <span className="f5c-bubble-tx">{m.body}</span>
        <span className="sr-only">{t('f5c.menuHint')}</span>
      </Pressable>
      {heart}
    </div>
  );
}

function Run({ run, chat, ctx }) {
  const { t, lang, me, who } = ctx;
  const name = run.mine ? t('tg.you') : who(run.author);
  const step = run.origin ? t(STEP_KEY[run.origin] || 'fr.stepWho') : '';
  const label = step ? t('f5c.from', { name, step }) : name;
  const showLabel = !run.mine || !!step;
  return (
    <li className={`f5c-run${run.mine ? ' is-mine' : ''}`}>
      {!run.mine && <Face id={run.author} me={me} name={ctx.fullName(run.author)} size="xs" className="f5c-face" />}
      <div className="f5c-run-body">
        {showLabel && <span className="f5c-by" aria-hidden="true">{label}</span>}
        <span className="sr-only">{`${label}, ${timeOf(run.messages[0].createdAt, lang)}`}</span>
        {run.messages.map((m) => <Message key={m.id} m={m} mine={run.mine} chat={chat} ctx={ctx} />)}
      </div>
    </li>
  );
}

function Viewer({ list, at, setAt, urls, ctx, onClose, onDelete }) {
  const { t, me, who } = ctx;
  const closeRef = useRef(null);
  const m = list[at];
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft' && at > 0) setAt(at - 1);
      if (e.key === 'ArrowRight' && at < list.length - 1) setAt(at + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [at, list.length, setAt]);
  if (!m) return null;
  const h = ctx.chat.hearts[m.id] || { n: 0, mine: false };
  return (
    <Layer label={t('f5c.photoOf', { name: who(m.author) })} onClose={onClose} className="f5c-viewer" initialFocusRef={closeRef}>
      <div className="f5c-viewer-bar">
        <Pressable ref={closeRef} className="f5c-disc is-glass" haptic="tick" aria-label={t('f5c.close')} onClick={onClose}>
          <HouseIcon.close size={20} />
        </Pressable>
        <span className="f5c-viewer-who">{m.author === me ? t('tg.you') : who(m.author)}</span>
        <Pressable className={`f5c-disc is-glass${h.mine ? ' is-on' : ''}`} haptic="tick" aria-pressed={h.mine}
          aria-label={h.mine ? t('f5c.heartTake') : t('f5c.heartGive')} onClick={() => ctx.onHeart(m)}>
          <HouseIcon.heartSolid size={20} />
          {h.n > 0 && <span className="f5c-viewer-n num">{h.n}</span>}
        </Pressable>
        {m.author === me && (
          <Pressable className="f5c-disc is-glass" haptic="confirm" aria-label={t('f5c.delete')} onClick={() => onDelete(m)}>
            <HouseIcon.bin size={20} />
          </Pressable>
        )}
      </div>
      <div className="f5c-viewer-pic">
        <Photo url={urls[m.photoPath]} alt={t('f5c.photoOf', { name: who(m.author) })} className="f5c-viewer-img" />
      </div>
      {list.length > 1 && (
        <div className="f5c-viewer-nav">
          <Pressable className="f5c-disc is-glass" haptic="tick" disabled={at === 0} aria-label={t('f5c.prev')} onClick={() => setAt(at - 1)}>
            <HouseIcon.prev size={20} />
          </Pressable>
          <span className="f5c-viewer-count num" aria-live="polite">{t('f5c.photoN', { n: at + 1, m: list.length })}</span>
          <Pressable className="f5c-disc is-glass" haptic="tick" disabled={at === list.length - 1} aria-label={t('f5c.next')} onClick={() => setAt(at + 1)}>
            <HouseIcon.next size={20} />
          </Pressable>
        </div>
      )}
    </Layer>
  );
}

function AlbumGrid({ chat, ctx, onClose, onAdd, onOpen }) {
  const { t } = ctx;
  const backRef = useRef(null);
  const photos = chat.album.photos;
  return (
    <Layer label={t('f5c.album')} onClose={onClose} className="f5c-album" initialFocusRef={backRef}>
      <header className="f5c-head">
        <Pressable ref={backRef} className="f5c-disc" haptic="tick" aria-label={t('f5c.close')} onClick={onClose}>
          <HouseIcon.back size={20} />
        </Pressable>
        <span className="f5c-head-tx">
          <h2 className="f5c-h">{t('f5c.album')}</h2>
          <span className="f5c-sub num">{t(chat.album.count === 1 ? 'f5c.photosOne' : 'f5c.photos', { n: chat.album.count })}</span>
        </span>
        <span className="f5c-head-gap" aria-hidden="true" />
      </header>
      <ul className="f5c-grid">
        <li>
          <Pressable className="f5c-grid-add" haptic="tick" aria-label={t('f5c.addPhoto')} onClick={onAdd}>
            <CameraIcon size={24} />
            <span>{t('f5c.addPhoto')}</span>
          </Pressable>
        </li>
        {photos.map((p, i) => (
          <li key={p.id}>
            <Pressable className="f5c-grid-pic" haptic="tick" aria-label={t('f5c.photoOf', { name: ctx.who(p.author) })} onClick={() => onOpen(i)}>
              <Photo url={chat.urls[p.photoPath]} className="f5c-grid-img" />
            </Pressable>
          </li>
        ))}
      </ul>
    </Layer>
  );
}

export function CircleChat({ c, me, destinations, headRef, backLabel, onBack, onVote, noteStep = 'who' }) {
  const { t, lang } = useI18n();
  const chat = useCircleChat(c.id, me);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [line, setLine] = useState('');
  const [live, setLive] = useState('');
  const [menu, setMenu] = useState(null);
  const [albumOpen, setAlbumOpen] = useState(false);
  const [viewer, setViewer] = useState(null); // { list, at }
  const field = useRef(null);
  const pick = useRef(null);
  const end = useRef(null);
  const lastId = useRef('');

  const byId = useMemo(() => new Map(c.members.map((m) => [m.userId, m])), [c.members]);
  const fullName = (uid) => byId.get(uid)?.name || byId.get(uid)?.handle || '';
  const who = (uid) => (uid === me ? t('tg.you') : firstName(fullName(uid)) || t('f5c.someone'));
  const joined = c.members.filter((m) => m.status === 'joined');
  const names = useMemo(() => {
    const list = joined.map((m) => firstName(m.name || m.handle)).filter(Boolean);
    try { return new Intl.ListFormat(lang === 'en' ? 'en-GB' : lang, { type: 'conjunction' }).format(list); } catch { return list.join(', '); }
  }, [joined, lang]);
  const placeIds = chat.messages.filter((m) => m.kind === 'proposal').map((m) => m.placeId);
  const name = usePlaceNames(destinations, placeIds);
  const groups = useMemo(() => groupMessages(chat.messages, me), [chat.messages, me]);
  const isChat = chat.mode === 'chat';
  const canWrite = chat.mode === 'chat' || chat.mode === 'notes';
  const max = isChat ? CHAT_MAX : NOTE_MAX;

  // Escape goes back where the chat came from, before the Friends page's own
  // Escape (which would go to the group's page); an open sheet or layer
  // closes itself first.
  const backRef = useRef(onBack);
  backRef.current = onBack;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      backRef.current?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Open at the newest message, and follow a new one in.
  useEffect(() => {
    const last = chat.messages[chat.messages.length - 1]?.id || '';
    if (chat.status !== 'ready' || last === lastId.current) return;
    const first = !lastId.current;
    lastId.current = last;
    end.current?.scrollIntoView?.({ block: 'end', behavior: first ? 'auto' : 'smooth' });
    // Photos and the album strip settle after the first paint: land on the end once more.
    if (first) setTimeout(() => end.current?.scrollIntoView?.({ block: 'end' }), 400);
  }, [chat.status, chat.messages]);

  const send = async (e) => {
    e?.preventDefault?.();
    const body = text.trim();
    if (!body) { field.current?.focus(); return; }
    setBusy('text');
    setLine('');
    try {
      await chat.sendText(body, noteStep);
      setText('');
      if (field.current) field.current.style.height = '';
      setLive(t('f5c.sent'));
    } catch {
      setLine(t('fr.failLine'));
    }
    setBusy('');
  };
  // Where field-sizing is not there yet (Safari), the field grows by hand.
  const grow = (el) => {
    if (!el || (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content'))) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };
  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e);
  };
  const addPhoto = () => pick.current?.click();
  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('photo');
    setLine('');
    try {
      await chat.sendPhoto(file);
      setLive(t('f5c.photoSent'));
    } catch {
      setLine(t('f5c.photoFail'));
    }
    setBusy('');
  };
  const onHeart = async (m) => {
    try {
      const on = await chat.toggleHeart(m);
      setLive(on ? t('f5c.heartGiven') : t('f5c.heartTaken'));
    } catch { setLine(t('fr.failLine')); }
  };
  const onDelete = async (m) => {
    setMenu(null);
    setViewer(null);
    try {
      await chat.remove(m);
      setLive(t('f5c.deleted'));
    } catch { setLine(t('fr.failLine')); }
    field.current?.focus();
  };
  const openPhoto = (m, list = chat.album.photos) => {
    const all = list.some((p) => p.id === m.id) ? list : chat.messages.filter((x) => x.kind === 'photo');
    chat.openAlbum();
    setViewer({ list: all, at: Math.max(0, all.findIndex((p) => p.id === m.id)) });
  };
  const ctx = {
    t, lang, me, who, fullName, name, destinations, chat, urls: chat.urls,
    onMenu: (m) => setMenu(m), onPhoto: (m) => openPhoto(m), onVote, onHeart,
  };

  let list;
  if (chat.status === 'loading') {
    list = (
      <div className="f5c-wait" role="status">
        <span className="sr-only">{t('saved.loading')}</span>
        <span className="f5c-wait-b" /><span className="f5c-wait-b is-mine" /><span className="f5c-wait-b" />
      </div>
    );
  } else if (chat.status === 'failed') {
    list = (
      <div className="f5c-empty">
        <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>
        <Pressable className="f5c-go" haptic="tick" onClick={chat.refresh}>{t('f5c.retry')}</Pressable>
      </div>
    );
  } else if (!chat.messages.length) {
    list = (
      <div className="f5c-empty">
        <span className="f5c-empty-pic" aria-hidden="true">
          <i className="f5c-eb is-a" /><i className="f5c-eb is-b" /><i className="f5c-eb is-c"><HouseIcon.heartSolid size={14} /></i>
        </span>
        <h2 className="f5c-empty-h">{canWrite ? t('f5c.emptyTitle') : t('f5c.soon')}</h2>
        {canWrite && (
          <Pressable className="f5c-go" haptic="tick" onClick={() => { setText(t('f5c.hello')); field.current?.focus(); }}>
            {t('f5c.emptyGo')}
          </Pressable>
        )}
      </div>
    );
  } else {
    list = (
      <>
        {chat.hasMore && (
          <Pressable className="f5c-older" haptic="tick" onClick={() => chat.loadOlder().catch(() => setLine(t('fr.failLine')))}>
            {t('f5c.older')}
          </Pressable>
        )}
        <ol className="f5c-list" aria-label={t('f5c.log')}>
          {groups.map((g) => (g.type === 'day'
            ? <li key={g.key} className="f5c-day"><span>{dayLabel(g.day, t, lang)}</span></li>
            : <Run key={g.key} run={g} chat={chat} ctx={ctx} />))}
        </ol>
      </>
    );
  }

  const strip = chat.album.photos.slice(0, 3);
  return (
    <div className="tg-page vr-page fr-page fr-sub-page f5c">
      <header className="f5c-head">
        <Pressable className="f5c-disc" haptic="tick" aria-label={backLabel} onClick={onBack}>
          <HouseIcon.back size={20} />
        </Pressable>
        <span className="f5c-head-tx">
          <h1 className="f5c-h" ref={headRef} tabIndex={-1} data-focus-quiet="">{c.name}</h1>
          <span className="f5c-sub">{names}</span>
        </span>
        {isChat ? (
          <Pressable className="f5c-disc" haptic="tick" aria-haspopup="dialog" aria-label={t('f5c.albumOf', { n: chat.album.count })}
            onClick={() => { chat.openAlbum(); setAlbumOpen(true); }}>
            <HouseIcon.picture size={20} />
          </Pressable>
        ) : <span className="f5c-head-gap" aria-hidden="true" />}
      </header>

      {isChat && (
        <div className="f5c-strip">
          <Pressable className="f5c-strip-open" haptic="tick" aria-haspopup="dialog" aria-label={t('f5c.albumOf', { n: chat.album.count })}
            onClick={() => { chat.openAlbum(); setAlbumOpen(true); }}>
            <b>{t('f5c.album')}</b>
            <span className="f5c-strip-n num">{chat.album.count}</span>
            <span className="f5c-strip-pics" aria-hidden="true">
              {strip.map((p) => <Photo key={p.id} url={chat.urls[p.photoPath]} className="f5c-strip-pic" />)}
            </span>
          </Pressable>
          <Pressable className="f5c-strip-add" haptic="tick" aria-label={t('f5c.addPhoto')} onClick={addPhoto} disabled={busy === 'photo'}>
            {busy === 'photo' ? <span className="f5c-spin" aria-hidden="true" /> : <HouseIcon.plus size={18} />}
          </Pressable>
        </div>
      )}

      <section className="f5c-body" aria-busy={chat.status === 'loading'}>
        {list}
        <span ref={end} className="f5c-end" aria-hidden="true" />
      </section>

      {line && <p className="fr-line-fail f5c-line" role="alert">{line}</p>}
      {canWrite && (
        <form className="f5c-compose" onSubmit={send} noValidate>
          {isChat && (
            <Pressable className="f5c-disc f5c-cam" haptic="tick" aria-label={t('f5c.camera')} onClick={addPhoto} disabled={busy === 'photo'}>
              {busy === 'photo' ? <span className="f5c-spin" aria-hidden="true" /> : <CameraIcon size={20} />}
            </Pressable>
          )}
          <label className="sr-only" htmlFor="f5c-in">{t('f5c.field')}</label>
          <textarea id="f5c-in" ref={field} className="f5c-in" rows={1} maxLength={max} value={text} placeholder={t('f5c.field')}
            enterKeyHint="send" onKeyDown={onKeyDown} onChange={(e) => { setText(e.target.value); grow(e.target); if (line) setLine(''); }} />
          <Pressable type="submit" className="f5c-disc f5c-send" haptic="confirm" aria-label={t('f5c.send')} aria-busy={busy === 'text'}
            disabled={busy === 'text'}>
            {busy === 'text' ? <span className="f5c-spin" aria-hidden="true" /> : <HouseIcon.send size={20} />}
          </Pressable>
          <input ref={pick} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onPick} />
        </form>
      )}
      <span className="vr-live" role="status" aria-live="polite">{live}</span>

      {menu && (
        <MenuSheet title={t('f5c.menuTitle')} labelId="f5c-menu-h" onClose={() => setMenu(null)}>
          {(close) => (
            <>
              {isChat && (
                <MenuRow icon={<HouseIcon.heartSolid size={18} />} onClick={() => { const m = menu; close(); onHeart(m); }}>
                  {chat.hearts[menu.id]?.mine ? t('f5c.heartTake') : t('f5c.heartGive')}
                </MenuRow>
              )}
              {menu.kind === 'proposal' && (
                <MenuRow icon={<HouseIcon.voteUp size={18} />} onClick={() => { close(); onVote(); }}>{t('f5c.vote')}</MenuRow>
              )}
              {menu.kind === 'photo' && (
                <MenuRow icon={<HouseIcon.picture size={18} />} onClick={() => { const m = menu; close(); openPhoto(m); }}>{t('f5c.viewPhoto')}</MenuRow>
              )}
              {menu.author === me && menu.kind !== 'proposal' && (
                <MenuRow danger icon={<HouseIcon.bin size={18} />} onClick={() => onDelete(menu)}>{t('f5c.delete')}</MenuRow>
              )}
            </>
          )}
        </MenuSheet>
      )}
      {albumOpen && (
        <AlbumGrid chat={chat} ctx={ctx} onClose={() => setAlbumOpen(false)} onAdd={addPhoto}
          onOpen={(i) => setViewer({ list: chat.album.photos, at: i })} />
      )}
      {viewer && (
        <Viewer list={viewer.list} at={viewer.at} setAt={(at) => setViewer((v) => ({ ...v, at }))} urls={chat.urls}
          ctx={ctx} onClose={() => setViewer(null)} onDelete={onDelete} />
      )}
    </div>
  );
}

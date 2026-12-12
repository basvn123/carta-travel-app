import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { MiniButton, useSend } from '../ui/MiniButton.jsx';
import { togetherActions } from '../useTogether.js';
import { useCircleNotes, NOTE_MAX } from './circleNotes.js';

/**
 * A step's shared notes (K1, Friends round 4, decision.md "Notes per step";
 * migration 086's circle_notes): the speech disc in each step's head opens
 * this sheet. Every member reads the group's notes for that step; each adds
 * and deletes only their own. No count on the disc (owner-eye critic).
 *
 * Before 086 is live the table is missing: the sheet says notes come here
 * soon and shows no field. Someone who has not joined reads nothing and
 * writes nothing (086's policies), so they get the same quiet line.
 */
export function StepNotes({ c, me, step, title, canWrite, onClose }) {
  const { t, lang } = useI18n();
  const notes = useCircleNotes(c.id, step);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [state, run, reset] = useSend();
  const field = useRef(null);
  const nameOf = (uid) => c.members.find((m) => m.userId === uid)?.name || '';
  const when = (iso) => {
    try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); } catch { return ''; }
  };
  const ready = notes.state === 'ready';
  const add = async (e) => {
    e?.preventDefault?.();
    const text = body.trim();
    if (!text) { field.current?.focus(); return; }
    setError('');
    let made = null;
    if (await run(async () => { made = await togetherActions.addCircleNote(c.id, step, text); })) {
      notes.setNotes((list) => [...list, made]);
      setBody('');
    } else setError(t('fr.failLine'));
  };
  const remove = async (n) => {
    notes.setNotes((list) => list.filter((x) => x.id !== n.id));
    try { await togetherActions.deleteCircleNote(n.id); } catch {
      notes.setNotes((list) => [...list, n].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))));
      setError(t('fr.failLine'));
    }
  };

  let list;
  if (notes.state === 'loading') list = <p className="f4n-quiet" role="status">{t('f4.notesLoading')}</p>;
  else if (notes.state === 'missing' || !canWrite) list = <p className="f4n-quiet">{t('f4.notesSoon')}</p>;
  else if (notes.state === 'failed') list = <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>;
  else if (!notes.notes.length) {
    list = (
      <div className="f4n-empty">
        <span className="f4n-empty-pic" aria-hidden="true"><HouseIcon.ask size={30} /></span>
        <p>{t('f4.notesEmpty')}</p>
      </div>
    );
  } else {
    list = (
      <ul className="f4n-list">
        {notes.notes.map((n) => (
          <li key={n.id} className="f4n-note">
            <Face id={n.author} me={me} name={nameOf(n.author)} size="s" />
            <span className="f4n-tx">
              <span className="f4n-by"><b>{n.author === me ? t('tg.you') : firstName(nameOf(n.author))}</b><small>{when(n.createdAt)}</small></span>
              <span className="f4n-body">{n.body}</span>
            </span>
            {n.author === me && (
              <Pressable className="fr-disc fr-disc-q f4n-x" haptic="tick" aria-label={t('f4.noteDelete')} onClick={() => remove(n)}>
                <HouseIcon.close size={16} />
              </Pressable>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <SheetShell title={t('f4.notesTitle', { step: title })} labelId="f4n-h" width={480} className="f4n" onClose={onClose}
      initialFocusRef={ready && canWrite ? field : null}>
      {list}
      {ready && canWrite && (
        <form className="f4n-add" onSubmit={add} noValidate>
          <label className="sr-only" htmlFor="f4n-in">{t('f4.noteField')}</label>
          <textarea id="f4n-in" ref={field} className="f4n-in" rows={2} maxLength={NOTE_MAX} value={body} placeholder={t('f4.noteField')}
            onChange={(e) => { setBody(e.target.value); setError(''); if (state) reset(); }} />
          <MiniButton state={state === 'done' ? null : state} haptic="confirm" onClick={add}>{t('f4.notePost')}</MiniButton>
        </form>
      )}
      {error && <p className="fr-line-fail" role="alert">{error}</p>}
    </SheetShell>
  );
}

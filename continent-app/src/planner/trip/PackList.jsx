import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { MeGlyph } from '../../auth/mytrips/spend/icons.jsx';
import { readCrew, namedCrew } from '../../auth/tripCrew.js';
import { useUndo, UndoToast } from '../DayPlanPanel.jsx';
import { BASICS_KEYS, packStats, nextWho, packRow } from './tripKit.js';
import '../../styles/78-trip-kit.css';

// Fewer rows than this and the basics are still offered (the brief: "when the
// list is empty or short").
const SHORT = 6;
const RING_R = 23;
const RING_C = 2 * Math.PI * RING_R;

/** The progress ring with the share packed in its middle. */
function Ring({ pct }) {
  return (
    <svg className="pk-ring" viewBox="0 0 56 56" aria-hidden="true">
      <circle className="pk-ring-trk" cx="28" cy="28" r={RING_R} />
      <circle className="pk-ring-on" cx="28" cy="28" r={RING_R} strokeDasharray={`${(RING_C * pct) / 100} ${RING_C}`} transform="rotate(-90 28 28)" />
      <text x="28" y="33" textAnchor="middle">{`${pct}%`}</text>
    </svg>
  );
}

/**
 * The Paklijst (K1 round 2, L12, comp `Paklijst.dc.html`): the ring with
 * the share packed, "5 van 9 ingepakt", one cream add field (Enter adds),
 * then the rows tinted cream with a round tick; a tap on a row ticks it, the
 * small x takes it off (with Undo). On a trip with a crew each row may carry
 * who packs it (`who`, a crew id or "me"); a tap on the face goes round the
 * crew and back to nobody. Old rows without `who` show an empty face.
 * Everything lands in the trip's extras record (`checklist`), which the
 * parent persists on every change, so a reload keeps it.
 */
export function PackList({ extras, onChange, onClose }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const [fresh, setFresh] = useState('');
  const inputRef = useRef(null);
  const latest = useRef(extras);
  useEffect(() => { latest.current = extras; }, [extras]);
  const { pending, offer, undo } = useUndo();
  const list = extras.checklist || [];
  const { done, total, pct } = packStats(list);
  const crew = namedCrew(readCrew(extras, { memory: extras.memory }));
  const ids = crew.length ? ['me', ...crew.map((c) => c.id)] : [];
  const nameOf = (who) => (who === 'me' ? t('sp.you') : crew.find((c) => c.id === who)?.name || '');

  const write = (checklist) => onChange({ ...latest.current, checklist });
  const add = (e) => {
    e.preventDefault();
    const row = packRow(draft, list.length);
    if (!row) return;
    write([...list, row]);
    setDraft('');
    setFresh(row.id);
    inputRef.current?.focus();
  };
  const flip = (id) => write(list.map((c) => (c.id === id ? { ...c, done: !c.done } : c)));
  const cycle = (id) => write(list.map((c) => {
    if (c.id !== id) return c;
    const who = nextWho(c.who ?? null, ids);
    const rest = { ...c };
    delete rest.who;
    return who ? { ...rest, who } : rest;
  }));
  const drop = (row) => {
    const at = list.findIndex((c) => c.id === row.id);
    write(list.filter((c) => c.id !== row.id));
    // Undo puts the row back where it stood in the list as it is then.
    offer(t('kit.packRemoved', { item: row.text }), () => {
      const cur = latest.current.checklist || [];
      if (cur.some((c) => c.id === row.id)) return;
      const next = [...cur];
      next.splice(Math.min(at, next.length), 0, row);
      onChange({ ...latest.current, checklist: next });
    });
  };
  const have = new Set(list.map((c) => String(c.text).toLowerCase()));
  const basics = BASICS_KEYS.map((k) => t(k)).filter((txt) => !have.has(txt.toLowerCase()));
  const addBasics = () => {
    const now = Date.now();
    write([...list, ...basics.map((text, i) => ({ id: `${now}-b${i}`, text, done: false }))]);
  };

  const title = (
    <span className="pk-head">
      <Ring pct={pct} />
      <span className="pk-head-tx">
        <span>{t('plan.toolPacking')}</span>
        <small>{t('kit.packedOf', { n: done, of: total })}</small>
      </span>
    </span>
  );

  return (
    <SheetShell title={title} onClose={onClose} labelId="pk-title" width={520} className="itin-tool-sheet pk-sheet">
      <div className="pk" data-pk="list">
        <form className="pk-add" onSubmit={add}>
          <label className="sr-only" htmlFor="pk-new">{t('kit.packNew')}</label>
          <input id="pk-new" ref={inputRef} value={draft} maxLength={80} autoComplete="off"
            placeholder={t('extras.checkPlaceholder')} onChange={(e) => setDraft(e.target.value)} data-pk="input" />
          <Pressable type="submit" className="pk-add-go" haptic="tick" aria-label={t('extras.checkAdd')} disabled={!draft.trim()} data-pk="add">
            <HouseIcon.plus size={20} />
          </Pressable>
        </form>
        {list.length > 0 && (
          <ul className="pk-rows">
            {list.map((c) => {
              const who = c.who && (c.who === 'me' || crew.some((m) => m.id === c.who)) ? c.who : null;
              return (
                <li key={c.id} className={`pk-row${c.done ? ' is-done' : ''}${fresh === c.id ? ' is-fresh' : ''}`} data-pk="row">
                  <Pressable className="pk-tick-b" haptic="tick" aria-pressed={!!c.done} onClick={() => flip(c.id)}>
                    <span className="pk-tick" aria-hidden="true"><HouseIcon.check size={16} /></span>
                    <span className="pk-text">{c.text}</span>
                  </Pressable>
                  {ids.length > 0 && (
                    <Pressable className={`pk-who${who ? ' is-on' : ''}${who === 'me' ? ' is-me' : ''}`} haptic="tick"
                      data-at={who ? ids.indexOf(who) % 3 : undefined}
                      aria-label={who ? t('kit.packedBy', { name: nameOf(who) }) : t('kit.packWho')} onClick={() => cycle(c.id)} data-pk="who">
                      <span aria-hidden="true">
                        {who === 'me' ? <MeGlyph size={14} /> : who ? nameOf(who).slice(0, 1).toLocaleUpperCase() : <HouseIcon.people size={14} />}
                      </span>
                    </Pressable>
                  )}
                  <Pressable className="pk-del" haptic="tick" aria-label={t('kit.packRemove', { item: c.text })} onClick={() => drop(c)} data-pk="del">
                    <span aria-hidden="true"><HouseIcon.close size={12} /></span>
                  </Pressable>
                </li>
              );
            })}
          </ul>
        )}
        {list.length < SHORT && basics.length > 0 && (
          <Pressable className="pk-basics" haptic="tick" onClick={addBasics} data-pk="basics">
            <HouseIcon.plus size={16} />{t('extras.checkBasics')}
          </Pressable>
        )}
      </div>
      {pending && <UndoToast pending={pending} onUndo={undo} />}
    </SheetShell>
  );
}

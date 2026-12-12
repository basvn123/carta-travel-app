import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { StepNotes } from './StepNotes.jsx';
import '../../styles/93-friends-r4-steps.css';

/**
 * A step of a group's plan as a full page on the sand (K1, Friends round 4,
 * comp v7 V7Wie to V7Klaar): the back disc (to the group's page), the
 * step's name with the group's name under it, and the speech disc that
 * opens the step's shared notes (StepNotes, no count). Reizen's ground: no
 * route line any more, the group page's five tiles open each step.
 *
 *   step      'who' | 'when' | 'where' | 'trip' | 'done' (the notes' step)
 *   line      the line under the title; the group's name when empty
 *   canWrite  a joined member (086 lets only them read and write notes)
 */
export function StepPage({ c, me, step, title, line = '', headRef, onBack, canWrite, className = '', children }) {
  const { t } = useI18n();
  const [notes, setNotes] = useState(false);
  const notesRef = useRef(null);
  return (
    <div className={`tg-page vr-page fr-page fr-sub-page f4s f4s-${step} ${className}`.trim()}>
      <header className="f4s-head">
        <Pressable className="fr-disc f4s-disc f4s-back" haptic="tick" aria-label={t('f4.backTo', { name: c.name })} onClick={onBack}>
          <HouseIcon.back size={20} />
        </Pressable>
        <span className="f4s-head-tx">
          <h1 className="f4s-h" ref={headRef} tabIndex={-1} data-focus-quiet="">{title}</h1>
          <span className="f4s-sub">{line || c.name}</span>
        </span>
        <Pressable ref={notesRef} className="fr-disc f4s-disc f4s-notes" haptic="tick" aria-haspopup="dialog"
          aria-label={t('f4.notesOf', { step: title })} onClick={() => setNotes(true)}>
          <HouseIcon.ask size={20} />
        </Pressable>
      </header>
      {children}
      {notes && (
        <StepNotes c={c} me={me} step={step} title={title} canWrite={canWrite}
          onClose={() => { setNotes(false); notesRef.current?.focus?.(); }} />
      )}
    </div>
  );
}

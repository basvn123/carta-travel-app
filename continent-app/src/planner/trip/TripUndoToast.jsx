import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { DarkLine } from '../../components/ui/index.js';
import { UNDO_MS } from '../../auth/mytrips/parts.jsx';
import { changeText } from './undoText.js';

/**
 * The trip page's Undo message (T835, carta-design "Bottom slot and undo"):
 * what just changed and Undo, for six seconds, in the shell's one bottom
 * slot, as the app's one dark line (K1 checkpoint E). A `note` (what a
 * changed setting did, T731) replaces the change's own words. Undo here and
 * the lasting Undo button are the same step.
 */
export function TripUndoToast({ change, note = '', cityOf, onUndo, onClose }) {
  const { t } = useI18n();
  const text = note || changeText(t, change, cityOf);
  useEffect(() => {
    if (!text) return undefined;
    const id = window.setTimeout(onClose, UNDO_MS);
    return () => window.clearTimeout(id);
  }, [change?.seq, change?.at, text, onClose]);
  if (!text) return null;
  const node = (
    <DarkLine className="tpg-undo" text={text} undoLabel={t('saved.undo')}
      onUndo={change && onUndo ? onUndo : null} onClose={onClose} />
  );
  const slot = typeof document !== 'undefined' ? document.querySelector('.bottom-slot') : null;
  return slot ? createPortal(node, slot) : node;
}

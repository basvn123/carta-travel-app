import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { DarkLine } from '../../components/ui/DarkLine.jsx';
import { PENDING_MS } from '../pending.js';

/**
 * The dark line on Friends (K1, `friends-small-lines.png`,
 * `friends-undo-line.png`): the kit's DarkLine, placed in the bottom slot
 * over the dock like My trips' (`fr-dline`). `line` is usePending's: a held
 * removal has Undo; a failed call has none and closes itself after the
 * same time.
 */
export function UndoLine({ line, onUndo, onClose }) {
  const { t } = useI18n();
  const failed = Boolean(line?.failed);
  useEffect(() => {
    if (!failed) return undefined;
    const id = setTimeout(onClose, PENDING_MS);
    return () => clearTimeout(id);
  }, [failed, line, onClose]);
  if (!line) return null;
  const node = (
    <DarkLine className="fr-dline" data-fr="dline" text={line.text}
      undoLabel={t('saved.undo')} onUndo={failed ? null : onUndo} onClose={onClose} />
  );
  const slot = typeof document !== 'undefined' ? document.querySelector('.bottom-slot') : null;
  return slot ? createPortal(node, slot) : node;
}

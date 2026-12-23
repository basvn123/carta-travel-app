/*
 * The sort (K1, the final round): the list's title is its door. A sheet that
 * rises on a phone, a small panel in the middle on a wide screen. A choice
 * closes it; so do the cross, the ground behind it, Escape and a pull down.
 *
 *   <SortSheet options={[{ key, label }]} value onPick={(key) => } onClose />
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useRovingRadios } from '../../../components/ui/radioGroup.js';
import { useFocusTrap } from '../../../hooks/useFocusTrap.js';
import { useI18n } from '../../../i18n/index.jsx';
import { useDialogExit } from '../../../lib/motion.js';
import { Ic } from './icons.jsx';
import { usePullDown } from './usePull.js';

// The arrows walk the choices; Enter or Space takes one, so the sheet does
// not close under a keyboard at its first step.
const STEP = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
function walk(e) {
  const all = [...e.currentTarget.querySelectorAll('[role=radio]')];
  const i = all.indexOf(document.activeElement);
  const j = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : STEP[e.key] ? (i + STEP[e.key] + all.length) % all.length : -1;
  if (j < 0) return;
  e.preventDefault();
  all[j]?.focus();
}

export function SortSheet({ options, value, onPick, onClose }) {
  const { t } = useI18n();
  const panel = React.useRef(null);
  const group = React.useRef(null);
  const exit = useDialogExit(onClose);
  useFocusTrap(panel, exit.close);
  useRovingRadios(group);
  const pull = usePullDown(panel, exit.close);
  return createPortal(
    <div className={`xf-dim${exit.leaving ? ' is-leaving' : ''}`} onClick={exit.close}>
      <div className="xf-sheet" role="dialog" aria-modal="true" aria-labelledby="xf-sort-h" ref={panel}
        onClick={(e) => e.stopPropagation()}>
        <div className="xf-sheethead" {...pull}>
          <h2 id="xf-sort-h">{t('xf.sort')}</h2>
          <Pressable className="xf-shut" aria-label={t('a11y.close')} onClick={exit.close}><Ic n="x" size={18} w={2.6} /></Pressable>
        </div>
        <div className="xf-radios" role="radiogroup" aria-labelledby="xf-sort-h" ref={group} onKeyDown={walk}>
          {options.map((o) => (
            <Pressable key={o.key} role="radio" className="xf-radio" haptic="tick" aria-checked={o.key === value} data-sort={o.key}
              onClick={() => { onPick(o.key); exit.close(); }}>
              {o.label}<i aria-hidden="true" />
            </Pressable>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

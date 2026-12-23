/*
 * Explore's six kinds twice (K1, the final round): as photo tiles at the head
 * of the list, and as a small row that folds in under the bar once those have
 * scrolled away, over the map, and on the search screen.
 *
 *   <FrontTiles current="places" onPick={(key) => } />
 *   <FrontMinis current="places" onPick={(key) => } className="" />
 */
import React from 'react';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useI18n } from '../../../i18n/index.jsx';
import { FRONT_KINDS } from './kinds.js';

export const FrontTiles = React.memo(React.forwardRef(function FrontTiles({ current, onPick }, ref) {
  const { t } = useI18n();
  return (
    <nav className="xf-tiles" aria-label={t('xf.kinds')} ref={ref}>
      {FRONT_KINDS.map((k) => (
        <Pressable key={k.key} className="xf-tile" haptic="tick" data-kind={k.key}
          aria-current={k.key === current ? 'page' : undefined} onClick={() => onPick(k.key)}>
          <img src={k.img} alt="" width="240" height="208" decoding="async" draggable="false" />
          <b>{t(k.labelKey)}</b>
        </Pressable>
      ))}
    </nav>
  );
}));

export const FrontMinis = React.memo(function FrontMinis({ current, onPick, className = '', label = null, hidden = false }) {
  const { t } = useI18n();
  const ref = React.useRef(null);
  // The chosen one is in view without the reader looking for it.
  React.useEffect(() => {
    const row = ref.current;
    const on = row?.querySelector('[aria-current]');
    if (!on) return;
    const over = on.offsetLeft + on.offsetWidth + 16 - (row.scrollLeft + row.clientWidth);
    if (over > 0) row.scrollLeft += over;
    else if (on.offsetLeft - 16 < row.scrollLeft) row.scrollLeft = on.offsetLeft - 16;
  }, [current, hidden]);
  return (
    <nav className={`xf-minis ${className}`.trim()} aria-label={label || t('xf.kinds')} ref={ref} inert={hidden ? '' : undefined}>
      {FRONT_KINDS.map((k) => (
        <Pressable key={k.key} className="xf-mini" haptic="tick" data-kind={k.key}
          aria-current={k.key === current ? 'page' : undefined} onClick={() => onPick(k.key)}>
          <img src={k.img} alt="" width="32" height="32" decoding="async" draggable="false" />
          {t(k.labelKey)}
        </Pressable>
      ))}
    </nav>
  );
});

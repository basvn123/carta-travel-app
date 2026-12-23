/*
 * The chips above Explore's list (K1, the final round; the comp's .x-tg): one
 * word per filter that is on, a tap takes it off. Draws nothing without one.
 *
 *   <FilterChips kind state onChange ctx extra={[{ id, label, remove }]} />
 *
 * `extra` is what the list holds and the pane does not draw (a typed feel, an
 * area, near a place): the same chip, with its own way off.
 */
import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { FilterIcon } from './filterArt.jsx';
import { drop, monthOf, tags } from './kindFilters.js';
import '../../styles/99-explore-g.css';

const NO_CTX = {};
const NONE = [];

export function FilterChips({ kind, state, onChange, ctx = NO_CTX, extra = NONE }) {
  const { t, lang } = useI18n();
  const row = React.useRef(null);
  const on = state ? tags(kind, state, { t, lang, factor: ctx.factor || 1, month: monthOf(kind, state, ctx) }) : NONE;
  const list = [
    ...on.map((x) => ({ ...x, take: () => onChange(drop(kind, state, x.id)) })),
    ...extra.map((x) => ({ id: `x:${x.id}`, label: x.label, take: x.remove })),
  ];
  if (!list.length) return null;
  // The chip that goes hands its focus to its neighbour, so a keyboard walk goes on.
  const takeOff = (x, i) => {
    const all = row.current?.querySelectorAll('.xg-tag') || [];
    (all[i + 1] || all[i - 1])?.focus({ preventScroll: true });
    x.take();
  };
  return (
    <div ref={row} className="xg-tags" role="group" aria-label={t('kf.active')}>
      {list.map((x, i) => (
        <Pressable key={x.id} className="xg-tag" haptic="tick" data-drop={x.id}
          aria-label={t('kf.remove', { name: x.label })} onClick={() => takeOff(x, i)}>
          {x.label}<FilterIcon name="close" size={15} stroke={2.8} />
        </Pressable>
      ))}
    </div>
  );
}

/*
 * TabStrip (K1 round 3, owner V10, comp v7 "V10 Reizen", approved "top"):
 * the full-width tab strip of Reizen (Reizen / Bewaard / Europa) and of the
 * trip page (Reisplan / Kosten / Notities / Foto's), after a football app's
 * header pager. Equal cells on a hairline; the chosen label in umber, a
 * terracotta bar under it that slides between tabs.
 *
 * Real tabs: role="tablist" with role="tab" and aria-selected, arrow keys
 * move, Home and End jump (as ui/Tabs). The bar's place is the CSS variable
 * --ts-pos (a tab index, fractional while a finger drags the page);
 * useSwipeTabs writes it straight onto `stripRef` during a drag, so the bar
 * follows the finger without a render.
 *
 *   <TabStrip label="Reizen" tabs={[{ id, label }]} value={tab} onChange={setTab}
 *     panelId="mytrips-panel" stripRef={stripRef} />
 */
import React, { useRef } from 'react';
import '../../styles/96-tab-strip.css';

export function TabStrip({ label, tabs, value, onChange, panelId, className = '', stripRef = null }) {
  const own = useRef(null);
  const ref = stripRef || own;
  const at = Math.max(0, tabs.findIndex((x) => x.id === value));
  const go = (i) => {
    const x = tabs[(i + tabs.length) % tabs.length];
    onChange?.(x.id);
    requestAnimationFrame(() => ref.current?.querySelector('[aria-selected="true"]')?.focus());
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); }
    if (e.key === 'Home') { e.preventDefault(); go(0); }
    if (e.key === 'End') { e.preventDefault(); go(tabs.length - 1); }
  };
  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={label}
      className={`tstrip${tabs.length > 3 ? ' is-four' : ''} ${className}`.trim()}
      style={{ '--ts-n': tabs.length, '--ts-pos': at }}
      onKeyDown={onKeyDown}
    >
      {tabs.map((x) => {
        const on = x.id === value;
        return (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={panelId}
            tabIndex={on ? 0 : -1}
            className={`tstrip-tab${on ? ' is-on' : ''}`}
            data-tab={x.id}
            onClick={() => onChange?.(x.id)}
          >
            {x.label}
          </button>
        );
      })}
      <span className="tstrip-bar" aria-hidden="true" />
    </div>
  );
}

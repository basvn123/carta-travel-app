import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { CalendarIcon, GlobeIcon, MountainIcon, TrainIcon } from '../../components/Icons.jsx';

const BADGE_ICON = { region: GlobeIcon, next: GlobeIcon, nightTrain: TrainIcon, longest: CalendarIcon, north: MountainIcon, ten: GlobeIcon };

/**
 * Every badge as a line (K1, reel tabs v2, checkpoint E, P37): the Badges
 * row on Your Europe opens this sheet. Earned ones carry their fact line;
 * the ones still ahead are quiet and say "Not yet", or what earns them.
 *   items [{ id, key, label, sub, earned }]
 */
export function BadgesSheet({ items, anchorRef = null, onClose }) {
  const { t } = useI18n();
  const earned = items.filter((b) => b.earned).length;
  return (
    <SheetShell
      title={<>{t('mte.badges')} <small className="mte-badges-n">{t('mt.nOf', { n: earned, total: items.length })}</small></>}
      onClose={onClose}
      labelId="mte-badges-title"
      width={420}
      anchorRef={anchorRef}
      className="mte-menu-sheet mte-badges"
    >
      {/* Focusable, so the keyboard can scroll the lines where the sheet is short (axe scrollable-region-focusable). */}
      <ul className="mte-badge-list" tabIndex={0} aria-labelledby="mte-badges-title">
        {items.map((b) => {
          const Icon = BADGE_ICON[b.key] || GlobeIcon;
          const sub = b.earned ? b.sub : [t('mt.ctyNotYet'), b.sub].filter(Boolean).join(', ');
          return (
            <li key={b.id} className={`mte-badge-row${b.earned ? '' : ' is-ahead'}`} data-earned={b.earned ? 'yes' : 'no'}>
              <i aria-hidden="true"><Icon size={20} /></i>
              <span>
                <b>{b.label}</b>
                {sub && <small>{sub}</small>}
              </span>
            </li>
          );
        })}
      </ul>
    </SheetShell>
  );
}

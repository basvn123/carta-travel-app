import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { nodeLabel } from '../../lib/taste/profile.js';
import '../../styles/71-taste.css';

/** What an interest rests on: the counts and names in one line, and every
 *  item behind it once opened (T1152, T1215). */
export function EvidenceLine({ ev }) {
  const { t } = useI18n();
  const parts = [];
  if (ev.trips) parts.push(t(ev.trips === 1 ? 'taste.profile.evTrip1' : 'taste.profile.evTripN', { n: ev.trips }));
  if (ev.saves) parts.push(t(ev.saves === 1 ? 'taste.profile.evSave1' : 'taste.profile.evSaveN', { n: ev.saves }));
  if (ev.filters) parts.push(t('taste.profile.evFilter'));
  const names = ev.names.join('; ') + (ev.more ? ` ${t('taste.profile.evMore', { n: ev.more })}` : '');
  return (
    <p className="tp-ev">
      <span className="tp-ev-kinds">{parts.join(', ')}</span>
      {names && <span className="tp-ev-names">{names}</span>}
    </p>
  );
}

const KIND_KEY = { trip: 'taste.profile.kindTrip', save: 'taste.profile.kindSave', filter: 'taste.profile.kindFilter' };

/**
 * Every item behind a chip (T1215, T1152-e): a disclosure under the
 * evidence line, each item with its kind and, when it reached the chip
 * through a narrower interest (the roll-up), that interest's name.
 */
export function EvidenceAll({ node, label, ev, locale }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const all = ev.all || [];
  if (!all.length) return null;
  const listId = `tp-all-${node.replace(/[^a-z0-9-]/gi, '-')}`;
  return (
    <div className="tp-all">
      <Button
        variant="quiet"
        size="sm"
        className="tp-all-toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? t('taste.profile.openHide') : t('taste.profile.open', { n: all.length })}
      </Button>
      {open && (
        <ul className="tp-all-list" id={listId} aria-label={t('taste.profile.listAria', { label })}>
          {all.map((i) => (
            <li key={i.key} className="tp-all-row" data-kind={i.kind}>
              <span className="tp-all-kind">{t(KIND_KEY[i.kind])}</span>
              <span className="tp-all-name">{i.name || t('taste.profile.evFilter')}</span>
              {i.via && <span className="tp-all-via">{t('taste.profile.via', { label: nodeLabel(i.via, locale) })}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

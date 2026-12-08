import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { haptic } from '../../lib/haptics.js';

const Disc = React.forwardRef(function Disc({ icon, label, sub = '', onClick, ...rest }, ref) {
  return (
    <li className="pfq-item">
      <Pressable ref={ref} className="pfq-btn" haptic="tick" onClick={onClick} {...rest}>
        <span className="pfq-disc" aria-hidden="true">{icon}</span>
        <span className="pfq-word">
          {label}
          {sub && <span className="pfq-sub">{sub}</span>}
        </span>
      </Pressable>
    </li>
  );
});

/**
 * The quick starts on Plan home (K1, reel tabs v2, checkpoint C): the other
 * ways to start, in one even row of discs on a drawn line, right under the
 * typed line and above the traveller's trips. Always the same three in the
 * same place; a fourth joins with a past trip.
 *
 *   onSurprise()         the fast path: straight to priced trips
 *   groups               the Vrienden groups in play (lib/plan/doorGroup.js)
 *   onGroup(g)           plan with that group
 *   onAllFriends()       Friends; also what the disc opens with no group
 *   cheaper              how many kept trips got cheaper since (0: no mark)
 *   onOpenKept()         My trips on the kept trips, or null
 *   past                 { name, onPlan } of the latest past trip, or null
 */
export function QuickStarts({ onSurprise, groups = [], onGroup, onAllFriends, cheaper = 0, onOpenKept = null, past = null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const friendsRef = useRef(null);
  return (
    <>
      <ul className="pfq pfa" style={{ '--t': 260 }} aria-label={t('pf.quick.label')}>
        <Disc icon={<HouseIcon.surprise size={24} />} label={t('pf.quick.surprise')} data-quick="surprise" onClick={onSurprise} />
        <Disc ref={friendsRef} icon={<HouseIcon.dockFriends size={24} />} label={t('pf.quick.friends')} data-quick="friends"
          aria-haspopup={groups.length ? 'dialog' : undefined}
          onClick={() => (groups.length ? setOpen(true) : onAllFriends())} />
        {onOpenKept && (
          <Disc icon={<HouseIcon.dockTrips size={24} />} label={t('pf.quick.saved')} data-quick="saved"
            sub={cheaper > 0 ? t('pf.quick.cheaper', { n: cheaper }) : ''} onClick={onOpenKept} />
        )}
        {past && (
          <Disc icon={<HouseIcon.like size={24} />} label={t('pf.quick.like', { name: past.name })} data-quick="like" onClick={past.onPlan} />
        )}
      </ul>
      {open && (
        <SheetShell title={t('pf.quick.groups')} className="pfx-sheet pfq-sheet" labelId="pfq-sheet-title" anchorRef={friendsRef}
          onClose={() => { haptic('tick'); setOpen(false); }}>
          <ul className="pfq-groups">
            {groups.map((g) => (
              <li key={`${g.kind}:${g.id}`}>
                <Pressable className="pfq-group" haptic="tick" onClick={() => { setOpen(false); onGroup(g); }}>
                  <span className="pfq-group-ic" aria-hidden="true"><HouseIcon.dockFriends size={22} /></span>
                  <span className="pfq-group-name">{g.title || t('tg.groupTrips')}</span>
                  <HouseIcon.next size={18} className="pfq-group-go" />
                </Pressable>
              </li>
            ))}
          </ul>
          <Button variant="quiet" block className="pfq-all" haptic="tick" onClick={() => { setOpen(false); onAllFriends(); }}>
            {t('pf.quick.allFriends')}
          </Button>
        </SheetShell>
      )}
    </>
  );
}

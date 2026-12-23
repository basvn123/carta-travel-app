import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { useI18n } from '../../../i18n/index.jsx';
import { normalizeStyle } from '../../../lib/travelStyles.js';
import { useTogether } from '../../../together/useTogether.js';
import { GroupStyleHost, useGroupStyles } from '../GroupStyleCards.jsx';
import { styleName } from '../styleBits.jsx';
import { StyleLines, StyleThumb, whoClay } from './styleWords.jsx';
import { Ico } from './SheetIcons.jsx';

/*
 * The styles of the groups you are in, after your own (K1, final round). A
 * group's style is the group's: a tap opens that group's style page
 * (today's rule, GroupStyleHost) and never makes it yours. Loaded for a
 * traveller with an account only.
 */
function useGroups() {
  const s = useTogether();
  const circles = useMemo(() => (s.circles || []).filter((c) => c.myStatus === 'joined'), [s.circles]);
  const { rows, reload } = useGroupStyles(circles, s.loaded);
  const list = useMemo(() => circles.map((c) => ({ c, style: rows?.get(c.id)?.style ? normalizeStyle(rows.get(c.id).style) : null }))
    .filter((x) => x.style), [circles, rows]);
  return { list, me: s.userId, reload };
}

function GroupPage({ c, me, onClose, onLeave }) {
  const destinations = useSettings()?.data?.destinations || null;
  return createPortal(<GroupStyleHost c={c} me={me} destinations={destinations} onClose={onClose} onLeave={onLeave} />, document.body);
}

/** In the row above the list. */
export function GroupStyleRow() {
  const { t } = useI18n();
  const { list, me, reload } = useGroups();
  const [open, setOpen] = useState(null);
  return (
    <>
      {list.map(({ c, style }) => (
        <Pressable key={c.id} className="xs2-card is-group" haptic="tick" aria-haspopup="dialog"
          aria-label={t('xst.groupAria', { name: styleName(t, style), group: c.name })} onClick={() => setOpen(c)}>
          <StyleThumb kind="group" />
          <StyleLines t={t} name={c.name} style={style} />
        </Pressable>
      ))}
      {open && <GroupPage c={open} me={me} onClose={() => { setOpen(null); reload(); }} />}
    </>
  );
}

/** Among the covers of the sheet. */
export function GroupStyleCovers({ onOpenChange, onLeave }) {
  const { t } = useI18n();
  const { list, me, reload } = useGroups();
  const [open, setOpen] = useState(null);
  const show = (c) => { setOpen(c); onOpenChange?.(Boolean(c)); };
  // The sheet is inert while a group's page stands over it, so the page
  // cannot hand the focus back itself: the cover takes it once it can.
  const opener = useRef(null);
  useEffect(() => {
    if (open || !opener.current) return;
    const el = opener.current;
    opener.current = null;
    requestAnimationFrame(() => el.focus({ preventScroll: true }));
  }, [open]);
  return (
    <>
      {list.map(({ c, style }) => (
        <div key={c.id} className="xs2-cover xs-group">
          <Pressable className="xs2-cover-btn" haptic="tick" aria-haspopup="dialog"
            aria-label={t('xst.groupAria', { name: styleName(t, style), group: c.name })} onClick={(e) => { opener.current = e.currentTarget; show(c); }}>
            <b className="xs2-cover-name">{c.name}</b>
            <span className="xs2-tag"><Ico k="people" size={15} w={2.3} />{t('xst.group')}</span>
            <img className="xs2-fig" src={whoClay('group')} alt="" draggable="false" />
          </Pressable>
        </div>
      ))}
      {open && <GroupPage c={open} me={me} onClose={() => { show(null); reload(); }} onLeave={onLeave} />}
    </>
  );
}

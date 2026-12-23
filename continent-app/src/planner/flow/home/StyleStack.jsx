import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../../i18n/index.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { IconButton, Segmented } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { StyleCover } from '../../../browse/styles/StyleCover.jsx';
import { styleName, styleSummary } from '../../../browse/styles/styleBits.jsx';
import { openStudio } from '../../../browse/styles/studioDoors.js';
import { GroupStyleHost, useGroupStyles } from '../../../browse/styles/GroupStyleCards.jsx';
import { MAX_STYLES, normalizeStyle } from '../../../lib/travelStyles.js';
import { prefersReducedMotion, useDialogExit } from '../../../lib/motion.js';
import { useFocusTrap } from '../../../hooks/useFocusTrap.js';
import { useTogether } from '../../../together/useTogether.js';
import { openVrienden } from '../../../together/openVrienden.js';
import '../../../styles/97-plan-r1b-t.css';

/** One style as a wallet card: its cover, its name, what sets it apart. */
function Card({ cover, name, sub, chip = null, on = false, i, ...rest }) {
  return (
    <li className="psw-slot" style={{ '--i': i }}>
      <Pressable className={`psw-card${on ? ' is-on' : ''}`} {...rest}>
        <span className="psw-cover" aria-hidden="true">{cover}</span>
        <span className="psw-txt">
          <span className="psw-name">{name}</span>
          {sub && <span className="psw-sub">{sub}</span>}
          {chip}
        </span>
        {on && <span className="psw-tick" aria-hidden="true"><HouseIcon.check size={16} /></span>}
      </Pressable>
    </li>
  );
}

/**
 * "Van je groepen": the style of every group the traveller is in, as the
 * same wallet cards, read the way Reisstijlen reads them (GroupStyleCards'
 * useGroupStyles). A group's style is the group's, so a tap follows
 * today's rule: it opens that group's style page (GroupStyleHost), never
 * makes it the app's own style. No group: a calm empty state whose one
 * way on starts a group in Vrienden.
 */
function GroupCards({ t, onOpen, onStartGroup }) {
  const s = useTogether();
  const circles = useMemo(() => (s.circles || []).filter((c) => c.myStatus === 'joined'), [s.circles]);
  const { rows } = useGroupStyles(circles, s.loaded);
  if (s.signedIn && (!s.loaded || (circles.length > 0 && !rows))) return <div className="psw-wait" aria-busy="true" />;
  if (!circles.length) {
    return (
      <div className="psw-empty">
        <span className="psw-empty-art" aria-hidden="true"><StyleCover kind="group" fit="thumb" /></span>
        <p className="psw-empty-title">{t('s5.groupsEmptyTitle')}</p>
        <Pressable className="psw-btn is-main" haptic="tick" onClick={onStartGroup}>
          <HouseIcon.people size={20} />{t('s5.groupsEmptyGo')}
        </Pressable>
      </div>
    );
  }
  return (
    <ul className="psw-list" aria-label={t('s5.groups')}>
      {circles.map((c, i) => {
        const style = rows?.get(c.id)?.style ? normalizeStyle(rows.get(c.id).style) : null;
        return (
          <Card key={c.id} i={i} haptic="tick" onClick={() => onOpen(c.id)}
            cover={style ? <StyleCover style={style} tone={style.tone} /> : <StyleCover kind="group" />}
            name={style ? styleName(t, style) : c.name}
            sub={style ? styleSummary(t, style) : t('s5.noGroupStyle')}
            chip={style ? <span className="psw-group"><HouseIcon.people size={14} />{c.name}</span> : null} />
        );
      })}
    </ul>
  );
}

/**
 * The style stack (K1, Plan round 1b, owner note 77 g, comp v6-6): a tap on
 * the ticket's Stijl row and a sheet springs up with the traveller's styles
 * as a wallet stack that fans open into a list. Each card shows the style's
 * cover, its name and what sets it apart (styleSummary: who and how many,
 * the bed, the shape), the one in use ringed with a tick. A tap makes that
 * style the one in use (`ts.switchTo`, as the Studio's cards and the old
 * fan) and closes the sheet. "Van jou" and "Van je groepen" as on
 * Reisstijlen. The foot opens the Studio, full screen, on its overview or
 * on a new style, after the sheet has gone. Escape, the cross, the dimmed
 * page or a swipe down close it. Reduced motion: the list stands open.
 *
 *   ts        the travel styles hook (useSettings().travelStyles)
 *   onClose() the sheet is gone (focus goes back to the Stijl row)
 */
// K1 Plan round 2 (lane F): onPick(id) and activeId make a pick on a
// question the trip's own style (useTripStyleDoor's holdForTrip), marked by
// the trip's style; without them a pick is the app's style, as on Plan home.
export function StyleStack({ ts, onClose, onPick = null, activeId = undefined }) {
  const { t } = useI18n();
  const destinations = useSettings()?.data?.destinations || null;
  const panelRef = useRef(null);
  const [whose, setWhose] = useState('mine');
  const [fanned, setFanned] = useState(() => prefersReducedMotion());
  const [groupId, setGroupId] = useState('');
  const together = useTogether();
  const group = groupId ? (together.circles || []).find((c) => c.id === groupId) || null : null;
  const list = ts?.list || [];
  const canAdd = list.length < MAX_STYLES;

  // What runs once the sheet is gone: the Studio opens on a clean screen.
  const after = useRef(null);
  const exit = useDialogExit(() => {
    const then = after.current;
    after.current = null;
    onClose();
    then?.();
  }, '--dur-3');
  const close = (then = null) => { after.current = then; exit.close(); };
  useFocusTrap(panelRef, () => close(), { enabled: !group });

  // The stack springs up closed, then fans open into the list.
  useEffect(() => {
    if (fanned) return undefined;
    let b = 0;
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setFanned(true)); });
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival

  // Swipe down on the head closes it, as every sheet in the app.
  const drag = useRef({ id: null, y0: 0 });
  const onDown = (e) => {
    if (e.pointerType === 'mouse') return;
    drag.current = { id: e.pointerId, y0: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    if (drag.current.id !== e.pointerId || !panelRef.current) return;
    panelRef.current.style.transition = 'none';
    panelRef.current.style.transform = `translateY(${Math.max(0, e.clientY - drag.current.y0)}px)`;
  };
  const onUp = (e) => {
    if (drag.current.id !== e.pointerId) return;
    const dy = Math.max(0, e.clientY - drag.current.y0);
    drag.current = { id: null, y0: 0 };
    if (panelRef.current) { panelRef.current.style.transition = ''; panelRef.current.style.transform = ''; }
    if (dy > 90) close();
  };

  const mine = whose === 'mine';
  return createPortal(
    <div className={`psw${fanned ? ' is-fanned' : ''}${exit.leaving ? ' is-leaving' : ''}`}>
      <Pressable className="psw-dim" tabIndex={-1} aria-label={t('pf.fan.close')} haptic="tick" onClick={() => close()} />
      <div className="psw-panel" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="psw-title"
        inert={group ? '' : undefined}>
        <div className="psw-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span className="psw-grab" aria-hidden="true" />
          <div className="psw-head-row">
            <h2 className="psw-title" id="psw-title">{t('pf.fan.title')}</h2>
            <IconButton className="psw-x" label={t('pf.fan.close')} haptic="tick" onClick={() => close()}>
              <HouseIcon.close size={20} />
            </IconButton>
          </div>
        </div>
        <Segmented label={t('s5.whose')} block className="psw-seg" value={whose} onChange={setWhose}
          options={[{ value: 'mine', label: t('s5.mine') }, { value: 'groups', label: t('s5.groups') }]} />
        <div className="psw-body">
          {mine ? (
            <ul className="psw-list" aria-label={t('s5.mine')}>
              {list.map((s, i) => {
                const on = s.id === (activeId === undefined ? ts.activeId : activeId);
                return (
                  <Card key={s.id} i={i} on={on} aria-pressed={on} haptic={on ? 'tick' : 'confirm'}
                    onClick={() => { if (!on) { if (onPick) onPick(s.id); else ts.switchTo(s.id); } close(); }}
                    cover={<StyleCover style={s} tone={s.tone} />}
                    name={styleName(t, s)}
                    sub={styleSummary(t, s)} />
                );
              })}
            </ul>
          ) : (
            <GroupCards t={t} onOpen={setGroupId} onStartGroup={() => close(() => openVrienden('newcircle'))} />
          )}
        </div>
        <div className={`psw-foot${canAdd ? '' : ' is-one'}`}>
          <Pressable className="psw-btn psw-studio" haptic="tick" onClick={() => close(() => openStudio(ts))}>
            {t('pf.fan.studio')}
          </Pressable>
          {canAdd && (
            <Pressable className="psw-btn psw-new is-main" haptic="tick" onClick={() => close(() => ts.setOpen({ view: 'create' }))}>
              <HouseIcon.plus size={20} />{t('pf.fan.new')}
            </Pressable>
          )}
        </div>
      </div>
      {group && (
        <GroupStyleHost c={group} me={together.userId} destinations={destinations}
          onClose={() => setGroupId('')} onLeave={() => close()} />
      )}
    </div>,
    document.body,
  );
}

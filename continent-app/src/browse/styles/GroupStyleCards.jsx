import React, { Suspense, lazy } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { normalizeStyle } from '../../lib/travelStyles.js';
import { rankProposals } from '../../lib/circles/rank.js';
import { bestWindow } from '../../lib/circles/window.js';
import { useTogether } from '../../together/useTogether.js';
import { loadCircle086, useCirclePlan } from '../../together/circle/circlePlans.js';
import { leadOf } from '../../together/circle/whereView.js';
import { usePlaceNames } from '../../together/PlaceName.jsx';
import { openVrienden } from '../../together/openVrienden.js';
import { firstName } from '../../together/parts.jsx';
import { StyleCover } from './StyleCover.jsx';
import { styleMeta } from './StyleCards.jsx';
import { styleName } from './styleBits.jsx';

const GroupStylePage = lazy(() => import('../../together/circle/GroupStylePage.jsx').then((m) => ({ default: m.GroupStylePage })));

/**
 * "Van je groepen" on Reisstijlen (K1 round 5, lane S, owner note 67n): the
 * travel style of every group you are in (086 circles.travel_style, lane G's
 * round 4 group style), as the same cover card as your own styles, with the
 * group's name on the cover and "Gekozen door <naam>" under the facts. A
 * card opens that group's style page (GroupStylePage), priced at the
 * group's leading place and best window as from the group's Reis step. No
 * price on the card (note 67o). With no group: one designed empty state
 * whose one way on is starting a group.
 *
 *   <GroupStyleCards destinations={app.data.destinations} onLeave={exit.close} />
 */
export function GroupStyleCards({ destinations, onLeave, onOpenChange }) {
  const { t } = useI18n();
  const s = useTogether();
  const me = s.userId;
  const circles = React.useMemo(() => (s.circles || []).filter((c) => c.myStatus === 'joined'), [s.circles]);
  const { rows, reload } = useGroupStyles(circles, s.loaded);
  const [openId, setOpenId] = React.useState('');
  const open = circles.find((c) => c.id === openId) || null;
  const backRef = React.useRef(new Map());

  React.useEffect(() => { onOpenChange?.(Boolean(open)); }, [open, onOpenChange]);

  const close = () => {
    const id = openId;
    setOpenId('');
    reload();
    requestAnimationFrame(() => backRef.current.get(id)?.focus());
  };

  if (!s.loaded || (circles.length > 0 && !rows)) return <div className="s5-groups is-loading" aria-busy="true" />;

  if (!circles.length) {
    return (
      <div className="s5-gempty">
        <span className="s5-gempty-art" aria-hidden="true"><StyleCover kind="group" fit="thumb" /></span>
        <h2 className="s5-gempty-title">{t('s5.groupsEmptyTitle')}</h2>
        <p className="s5-gempty-line">{t('s5.groupsEmptyLine')}</p>
        <Button variant="primary" block className="s5-gempty-go" haptic="confirm" iconStart={<HouseIcon.people size={20} />}
          onClick={() => { onLeave?.(); openVrienden('newcircle'); }}>
          {t('s5.groupsEmptyGo')}
        </Button>
      </div>
    );
  }

  return (
    <>
      <ul className="s5-groups stp-cards" aria-label={t('s5.groups')}>
        {circles.map((c) => (
          <li key={c.id} className="stp-card-slot">
            <GroupCard
              c={c}
              me={me}
              t={t}
              row={rows.get(c.id)}
              btnRef={(el) => { if (el) backRef.current.set(c.id, el); else backRef.current.delete(c.id); }}
              onOpen={() => setOpenId(c.id)}
            />
          </li>
        ))}
      </ul>
      {open && <GroupStyleHost c={open} me={me} destinations={destinations} onClose={close} onLeave={onLeave} />}
    </>
  );
}

/** One group's style card: the cover with the style's name and the group's
 *  name, the facts, who chose it. A group without a style yet says so. */
function GroupCard({ c, me, t, row, btnRef, onOpen }) {
  const style = row?.style ? normalizeStyle(row.style) : null;
  const owner = c.members.find((m) => m.userId === c.ownerId) || null;
  const by = !owner ? '' : owner.userId === me ? t('s5.chosenByYou') : t('f4g.chosenBy', { name: firstName(owner.name || owner.handle || '') });
  return (
    <div className="stp-card s5-gcard">
      <Pressable ref={btnRef} className="stp-card-hit" haptic="tick" data-cid={c.id} onClick={onOpen}>
        <span className="stp-card-art">
          {style ? <StyleCover style={style} tone={style.tone} /> : <StyleCover kind="group" />}
          <span className="stp-card-top">
            <span className="stp-card-name">{style ? styleName(t, style) : c.name}</span>
          </span>
          {style && (
            <span className="stp-inuse s5-gname"><HouseIcon.people size={16} />{c.name}</span>
          )}
        </span>
        {style ? (
          <span className="stp-card-facts">
            {styleMeta(t, style).map(({ key, Icon, text }) => (
              <span key={key} className="stp-card-fact"><Icon size={18} />{text}</span>
            ))}
            {by && <span className="stp-card-fact s5-by">{by}</span>}
          </span>
        ) : (
          <span className="stp-card-facts"><span className="stp-card-fact s5-none">{t('s5.noGroupStyle')}</span></span>
        )}
      </Pressable>
    </div>
  );
}

/** Each joined group's 086 part (its style), read once the list is there,
 *  again after the group's page closes (its style may have changed). A
 *  failed read shows the group without a style, never a guess. */
// eslint-disable-next-line react-refresh/only-export-components -- shared with Plan's style stack (K1 round 1b)
export function useGroupStyles(circles, loaded) {
  const ids = circles.map((c) => c.id).join(',');
  const [st, setSt] = React.useState({ for: null, rows: null });
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    if (!loaded || !ids) return undefined;
    let live = true;
    const list = ids.split(',');
    Promise.all(list.map((id) => loadCircle086(id).catch(() => null))).then((res) => {
      if (live) setSt({ for: ids, rows: new Map(list.map((id, i) => [id, res[i]])) });
    });
    return () => { live = false; };
  }, [ids, loaded, tick]);
  const reload = React.useCallback(() => setTick((n) => n + 1), []);
  return { rows: st.for === ids ? st.rows : null, reload };
}

/** The group's style page, fed as the group's Reis step feeds it
 *  (CircleView.jsx): its plan, best window and leading place, so the page
 *  prints the same figure from either door. Before 086 there is no page:
 *  the group's own page opens instead. */
export function GroupStyleHost({ c, me, destinations, onClose, onLeave }) {
  const plan = useCirclePlan(c.id, me);
  const ids = React.useMemo(() => c.members.filter((m) => m.status === 'joined').map((m) => m.userId), [c]);
  const ranked = React.useMemo(() => rankProposals(c.proposals || [], c.votes || [], { me }), [c, me]);
  const win = React.useMemo(() => bestWindow(c.availability || [], ids, { minNights: 1 }), [c, ids]);
  const lead = React.useMemo(() => leadOf(ranked, plan.chosenId), [ranked, plan.chosenId]);
  const name = usePlaceNames(destinations, lead ? [lead.destId] : []);
  const gone = plan.settled && !plan.has086;
  React.useEffect(() => {
    if (!gone) return;
    onClose();
    onLeave?.();
    openVrienden('circlehub', c.id);
  }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the answer is in
  if (!plan.settled || !plan.has086) return null;
  return (
    <Suspense fallback={null}>
      <GroupStylePage c={c} me={me} plan={plan} win={win} lead={lead} placeName={lead ? name(lead.destId) : ''}
        destinations={destinations} onClose={onClose} />
    </Suspense>
  );
}

/*
 * "Share these costs" with a Friends group (K1 reel tabs v2, G15 phase 2,
 * build-plan-costs.md section B; the approved comp's "With my group"). Pick
 * a group, then "Who is who": two columns said once (on this phone, in the
 * group), a row a person with the group member they are beside them and a
 * round tick to confirm; nobody is matched without it (owner, checkpoint F
 * note 5: the picker has room for its value at 390 px).
 * Then "Share with <group>" sends the costs (useTripCosts.share). What stays
 * on this phone is said with its count. Sharing by link (ShareLinkSheet) is
 * the second choice, drawn only once migration 079 answered (`costs.links`);
 * before that this sheet is the group part alone, as it was.
 *
 *   costs     useTripCosts()'s result (groups, movePlan, share, moving)
 *   people    the phone's people (kasPeople), faces
 *   onDone(g) the move finished; onFailed() it stopped half way
 */
import React, { useMemo, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Button, Chip, ChipGroup } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { haptic } from '../../../lib/haptics.js';
import { ME } from '../../../lib/spend/model.js';
import { suggestMember } from '../../../lib/costs/move.js';
import { openVrienden } from '../../../together/openVrienden.js';
import { Face, personName } from '../../../auth/mytrips/spend/parts.jsx';
import { CheckGlyph, PlusGlyph, ChevGlyph, DownGlyph } from '../../../auth/mytrips/spend/icons.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { LinkIcon } from '../../../components/Icons.jsx';
import { ShareLinkSheet } from './ShareLinkSheet.jsx';

const joined = (g) => (g?.members || []).filter((m) => m.status === 'joined' || m.userId === g?.ownerId);

export function ShareCostsSheet({ costs, people, faces = {}, onDone, onFailed, onToast, title = '', tripStart = null, tripEnd = null }) {
  const { t } = useI18n();
  // Shared by link already: its links. Link sharing there: the two choices first. Else the group.
  const [way, setWay] = useState(() => (costs.kind === 'link' ? 'link' : costs.links ? null : 'group'));
  if (way === 'link') {
    return <ShareLinkSheet costs={costs} people={people} title={title} tripStart={tripStart} tripEnd={tripEnd} onToast={onToast} onFailed={onFailed} />;
  }
  if (!way) {
    const pick = (w) => { haptic('tick'); setWay(w); };
    return (
      <div className="cst-share" data-testid="cst-share-ways">
        <h2 className="sp-ctitle">{t('cst.share')}</h2>
        <Pressable type="button" className="cst-mrow is-big" onClick={() => pick('group')} data-testid="cst-way-group">
          <i aria-hidden="true"><HouseIcon.whoFriends size={24} /></i>
          <span>{t('cst.withGroup')}<small>{t('cst.withGroupSub')}</small></span><ChevGlyph size={16} />
        </Pressable>
        <Pressable type="button" className="cst-mrow is-big" onClick={() => pick('link')} data-testid="cst-way-link">
          <i aria-hidden="true"><LinkIcon size={24} /></i>
          <span>{t('cst.withLink')}<small>{t('cst.withLinkSub')}</small></span><ChevGlyph size={16} />
        </Pressable>
      </div>
    );
  }
  return <GroupShare costs={costs} people={people} faces={faces} onDone={onDone} onFailed={onFailed} />;
}

function GroupShare({ costs, people, faces = {}, onDone, onFailed }) {
  const { t } = useI18n();
  const { groups, movePlan, share, moving, me } = costs;
  const [gid, setGid] = useState(() => groups[0]?.id || null);
  const g = groups.find((x) => x.id === gid) || null;
  const members = useMemo(() => joined(g).filter((m) => m.userId !== me), [g, me]);
  const needs = movePlan.needs.map((id) => people.find((p) => p.id === id)).filter(Boolean);
  // { personId: uid } picked, and the ones confirmed by a tap; a new group starts over.
  const [pick, setPick] = useState({});
  const [ok, setOk] = useState({});
  const [failed, setFailed] = useState(false);
  const choose = (id) => { setGid(id); setPick({}); setOk({}); setFailed(false); };
  const picked = (p) => (p.id in pick ? pick[p.id] : suggestMember(p.name, members)?.userId || '');
  const allOk = needs.every((p) => ok[p.id] && picked(p));
  const meMember = joined(g).find((m) => m.userId === me);
  const kept = movePlan.kept.priv + movePlan.kept.legacy;

  const go = async () => {
    if (!g || !allOk || moving) return;
    const map = Object.fromEntries(needs.map((p) => [p.id, picked(p)]));
    const r = await share(g, map);
    if (r.ok) { haptic('confirm'); onDone?.(g); } else { setFailed(true); onFailed?.(); }
  };

  return (
    <div className="cst-share" data-testid="cst-share">
      <h2 className="sp-ctitle">{t('cst.withGroup')}</h2>
      <p className="cst-share-lab">{t('cst.group')}</p>
      <ChipGroup label={t('cst.group')} className="cst-share-groups">
        {groups.map((x) => (
          <Chip key={x.id} kind="choice" selected={x.id === gid} onClick={() => choose(x.id)}>{x.title}</Chip>
        ))}
        <Pressable type="button" className="cst-share-new" haptic="tick" onClick={() => openVrienden('newgroup')}>
          <PlusGlyph size={14} />{t('cst.newGroup')}
        </Pressable>
      </ChipGroup>
      {g && (
        <>
          <p className="cst-share-lab">{t('cst.whoIsWho')}</p>
          {/* The two sides are named once, above the rows; each row repeats them for a screen reader. */}
          <div className="cst-mp-h" aria-hidden="true"><span>{t('cst.onPhone')}</span><span>{t('cst.inGroup')}</span></div>
          <div className="cst-mp" data-person={ME}>
            <span className="cst-mp-who">
              <Face person={people.find((p) => p.id === ME)} people={people} faces={faces} size="md" />
              <b>{personName(t, people.find((p) => p.id === ME), people)}</b>
              <span className="sr-only">{` ${t('cst.onPhone')} ${t('cst.is')} `}</span>
            </span>
            <span className="cst-mp-as">{meMember?.name || ''}<span className="sr-only">{` ${t('cst.inGroup')}`}</span></span>
            <span className="cst-cf is-ok" role="img" aria-label={t('cst.confirmed')}><CheckGlyph size={18} /></span>
          </div>
          {needs.map((p) => {
            const name = personName(t, p, people);
            const uid = picked(p);
            return (
              <div key={p.id} className="cst-mp" data-person={p.id}>
                <span className="cst-mp-who">
                  <Face person={p} people={people} faces={faces} size="md" />
                  <b>{name}</b>
                  <span className="sr-only">{` ${t('cst.onPhone')} ${t('cst.is')} `}</span>
                </span>
                {members.length ? (
                  <label className={`cst-mp-pick${uid ? '' : ' is-none'}`}>
                    <span className="sr-only">{t('cst.pickWho', { name })}</span>
                    <select value={uid} onChange={(e) => { setPick((m) => ({ ...m, [p.id]: e.target.value })); setOk((m) => ({ ...m, [p.id]: false })); haptic('tick'); }}>
                      <option value="">{t('cst.pickOne')}</option>
                      {members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                    </select>
                    <DownGlyph size={16} />
                  </label>
                ) : (
                  <span className="cst-mp-none">{t('cst.notMember', { name })}</span>
                )}
                {members.length ? (
                  <Pressable type="button" className={`cst-cf${ok[p.id] ? ' is-ok' : ''}`} haptic="tick" disabled={!uid}
                    aria-pressed={Boolean(ok[p.id])} aria-label={ok[p.id] ? t('cst.confirmed') : `${t('cst.confirm')}: ${name}`}
                    onClick={() => setOk((m) => ({ ...m, [p.id]: !m[p.id] }))}>
                    <CheckGlyph size={18} />
                  </Pressable>
                ) : (
                  <Pressable type="button" className="cst-cf is-word" haptic="tick" onClick={() => openVrienden('group', g.id)}>{t('cst.invite')}</Pressable>
                )}
              </div>
            );
          })}
          {kept > 0 && <p className="cst-share-note">{t(kept === 1 ? 'cst.keptOne' : 'cst.keptN', { n: kept })}</p>}
          {movePlan.settledKept > 0 && <p className="cst-share-note">{t('cst.paidStay')}</p>}
          {failed && <p className="cst-share-note" role="alert">{t('cst.moveFailed')}</p>}
          <Button variant="primary" block go className="cst-share-go" disabled={!allOk || Boolean(moving) || !movePlan.send.length}
            onClick={go} data-testid="cst-share-go">
            {moving ? t('cst.moving', { done: moving.done, n: moving.n }) : failed ? t('cst.tryAgain') : t('cst.shareWith', { group: g.title })}
          </Button>
        </>
      )}
      {!groups.length && <p className="cst-share-note">{t('cst.noGroup')}</p>}
    </div>
  );
}

export default ShareCostsSheet;

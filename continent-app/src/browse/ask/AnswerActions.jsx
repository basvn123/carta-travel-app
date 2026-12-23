import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { togetherActions, useTogether } from '../../together/useTogether.js';
import { openVrienden } from '../../together/openVrienden.js';
import { Mark } from './marks.jsx';

/**
 * What to do with an answer's cards (K1, the comp's three discs): show them
 * all in Explore's list, see them on the map, keep them, or put one before
 * the group. Keeping takes the shortlist every star in the app writes to;
 * the group is a circle's own vote (together/useTogether.js propose).
 */
const FAV = { places: 'dest', trails: 'trail', beaches: 'beach', lakes: 'lake', mountains: 'mountain', cycling: 'cycle' };

function GroupPick({ t, cards }) {
  const s = useTogether();
  const circles = (s.circles || []).filter((c) => c.myStatus === 'joined');
  const [place, setPlace] = React.useState(cards.length === 1 ? cards[0].vm.id : '');
  const [state, setState] = React.useState('');
  const [into, setInto] = React.useState(null);
  const send = async (circle, id) => {
    setState('busy');
    try {
      await togetherActions.propose(circle.id, id);
      setInto(circle);
      setState('done');
    } catch { setState('failed'); }
  };
  const pick = (id) => { setPlace(id); if (circles.length === 1) send(circles[0], id); };
  if (state === 'done') {
    return (
      <div className="xc-grp" role="status">
        <Pressable className="xc-b xc-link" haptic="tick" onClick={() => openVrienden('circlevote', into.id)}>
          <Mark d="check" size={18} w={2.6} />{t('vr.proposed', { name: into.name })}
        </Pressable>
      </div>
    );
  }
  const row = (label, items) => (
    <div className="xc-grp">
      <p>{label}</p>
      <ul className="xc-f">
        {items.map((x) => (
          <li key={x.id}><Pressable className="xc-b xc-fu" haptic="tick" disabled={state === 'busy'} onClick={x.run}>{x.name}</Pressable></li>
        ))}
      </ul>
      {state === 'failed' && <p role="alert">{t('fr.failLine')}</p>}
    </div>
  );
  if (!place) return row(t('askv.g.pick'), cards.slice(0, 6).map(({ vm }) => ({ id: vm.id, name: vm.name, run: () => pick(vm.id) })));
  return row(t('askv.g.which'), circles.map((c) => ({ id: c.id, name: c.name, run: () => send(c, place) })));
}

export function AnswerActions({ view, ctx }) {
  const { t } = useI18n();
  const s = useTogether();
  const [group, setGroup] = React.useState(false);
  const cards = view.cards || [];
  if (!cards.length) return null;
  const { list } = view;
  const kept = cards.every(({ vm }) => ctx.isFav(FAV[vm.kind], vm));
  const keep = () => cards.forEach(({ vm }) => { if (ctx.isFav(FAV[vm.kind], vm) === kept) ctx.onFav(FAV[vm.kind], vm); });
  const towns = cards.every(({ vm }) => vm.kind === 'places');
  const inCircle = s.signedIn && !s.circlesMissing && (s.circles || []).some((c) => c.myStatus === 'joined');
  return (
    <>
      <div className="xc-ac xc-late" style={{ '--j': 1 }}>
        {list && (
          <Pressable className="xc-b xc-go" haptic="confirm" onClick={() => ctx.onList(list)}>
            {list.n ? t('askv.showAll', { n: list.n.toLocaleString(ctx.lang) }) : t('askv.showList')}
          </Pressable>
        )}
        {list && <Pressable className="xc-b xc-o" haptic="tick" aria-label={t('askv.map')} onClick={() => ctx.onList(list, true)}><Mark d="map" size={20} w={2.2} /></Pressable>}
        <Pressable className="xc-b xc-o" haptic={kept ? 'tick' : 'confirm'} aria-label={t('askv.save')} aria-pressed={kept} onClick={keep}><Mark d="mark" size={20} w={2.2} /></Pressable>
        {towns && (
          <Pressable className="xc-b xc-o" haptic="tick" aria-label={t('askv.group')} aria-expanded={inCircle ? group : undefined}
            onClick={() => (inCircle ? setGroup((v) => !v) : openVrienden('home'))}><Mark d="people" size={20} w={2.2} /></Pressable>
        )}
      </div>
      {group && inCircle && <GroupPick t={t} cards={cards} />}
    </>
  );
}

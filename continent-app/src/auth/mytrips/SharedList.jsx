import React, { useState } from 'react';
import { localTownName } from '../../lib/townNames.js';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Chip, Field } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { inUnit } from '../../lib/price/priceView.js';
import { bedIsGuess } from '../../lib/price/display.js';
import { PencilIcon, HeartIcon, CheckIcon } from '../../components/Icons.jsx';
import { MAX_NOTE } from '../../lib/savedLists.js';
import { voteState, memberOf, canRemoveItem } from '../../lib/sharedListModel.js';
import { Faces } from './parts.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { countryName } from '../../lib/countryName.js';
import { NAME_OF } from './atlas/plateData.js';
import { unitShort } from './TripParts.jsx';
import {
  ListCard, PricePill, KmNotch, PhotoButton, PriceRank, PriceMeter, DaySplit, TrailGrade, TrailStats, NotesSheet,
} from './ListCard.jsx';
import { useAreaName } from './useAreaName.js';
import { openFriend } from '../../together/openVrienden.js';

/** Two letters for a face: the first of the first two words. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function initialsOf(name = '') {
  const w = String(name).replace(/^@/, '').trim().split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '').slice(0, 2)).toUpperCase();
}

/** People in the one shape Faces draws. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export const facesOf = (people = []) => people.map((p) => ({ id: p.userId, name: p.name, initials: p.emoji || initialsOf(p.name) }));

/** The name a member goes by on a row: "You" for the viewer. */
const whoName = (t, p, me) => (p?.userId === me ? t('mt2.you') : (p?.name || ''));

/**
 * One thing in a shared list (T941; K1, owner 2026-12-09, comp round 5b): the
 * same card as every list. On the photo: the face of whoever added it (the
 * tick in Select), the day figure as a pill, the name, flag and country. Beside
 * it: where the figure stands in the list, bed and food, then the heart vote
 * with the voters' faces and the notes button. The note opens in its sheet.
 */
export function SharedItem({
  list, item, row, cost, choices = null, me, choosing = false, selected, onSelect, onOpen, onRemove, act, rank = null,
}) {
  const { t } = useI18n();
  const [notesOpen, setNotesOpen] = useState(false);
  const vote = voteState(item, me);
  const by = memberOf(list, item.addedBy);
  const english = row.name || item.name || '';
  const name = (row.kind === 'dest' ? localTownName(row.id, english, t.lang) : english) || row.id;
  const k = item.key;
  const cc = row.cc || item.cc;
  const votedBy = list.members.filter((m) => item.votes.includes(m.userId));
  const voters = votedBy.map((m) => whoName(t, m, me));
  const fig = cost ? inUnit(cost.dayEur, choices) : null;
  const bed = cost && Number.isFinite(cost.stayEur) ? inUnit(cost.stayEur, choices) : null;
  const byText = by ? (by.userId === me ? t('mt.byYou') : t('mt.byName', { name: String(by.name || '').split(/\s+/)[0] })) : '';
  const country = cc ? countryName(cc, NAME_OF[cc] || cc) : '';
  const stats = row.stats || null;
  const walk = row.kind !== 'dest' && !cost && !!stats;
  const area = useAreaName(walk ? row.area : '');
  const pill = row.kind === 'dest' || cost ? <PricePill value={fig} unit={unitShort(t, choices)} /> : stats ? <KmNotch km={stats.km} /> : null;
  const open = row.missing ? undefined : () => (choosing ? onSelect(k) : onOpen(row));
  return (
    <ListCard
      id={`sh-${item.id.replace(/[^\w-]/g, '_')}`}
      img={row.img || item.img}
      title={name}
      iso2={cc}
      sub={walk && !area ? '' : country}
      photoTitle={walk ? (area || country) : ''}
      onOpen={open}
      pill={pill}
      on={selected}
      corner={choosing ? (
        <PhotoButton kind="tick" on={selected} disabled={row.missing} label={t('mt.selectItem', { name })} onClick={() => onSelect(k)} />
      ) : by ? (
        // Who added it, as their face on the photo; the words for a screen reader.
        <span className="mte-lc-by mt-shared-by"><Faces people={facesOf([by])} max={1} me={me} /><span className="sr-only">{byText}</span></span>
      ) : null}
      // Round 9 C, as on the saved cards: figure and unit on top, the facts in one tinted block.
      head={row.kind === 'dest' || cost ? <PriceRank rank={rank} unit={Number.isFinite(fig) ? unitShort(t, choices) : ''} part="unit" /> : null}
      mid={(
        <>
          {row.kind === 'dest' || cost ? <PriceRank rank={rank} part="rank" /> : stats?.level ? <TrailGrade level={stats.level} /> : null}
          <PriceMeter rank={rank} />
          {cost ? <DaySplit day={fig} bed={bed} guess={bedIsGuess(cost)} /> : <TrailStats stats={stats} />}
        </>
      )}
      acts={(
        <>
          <Pressable
            className={`mt-vote${vote.mine ? ' is-on' : ''}`}
            haptic="tick"
            aria-pressed={vote.mine}
            onClick={() => act.vote(list.id, item.id, !vote.mine)}
            aria-label={t(vote.mine ? 'mt2.unvote' : 'mt2.vote', { name, n: vote.n })}
          >
            <HeartIcon size={16} />{vote.n}
          </Pressable>
          {votedBy.length > 0 && (
            <span className="mt-vfaces" role="img" aria-label={t('mt.votedBy', { names: voters.join(', ') })}>
              <Faces people={facesOf(votedBy)} max={3} me={me} />
            </span>
          )}
        </>
      )}
      notes={{ n: item.note ? 1 : 0, onOpen: () => setNotesOpen(true), label: item.note ? `${t('mt.notes')}: ${item.note}` : t('mt.addNote') }}
      menuActions={[
        { key: 'note', label: t(item.note ? 'mt.editNote' : 'mt.addNote'), icon: <PencilIcon size={16} />, onClick: () => setNotesOpen(true) },
      ]}
      onRemove={canRemoveItem(list, item, me) ? () => onRemove(item, name) : undefined}
      removeLabel={t('saved.removeItem', { name })}
      after={notesOpen ? (
        // One note per place, shared by the list; who wrote it is not kept (a thread per person is ROADMAP K1's follow-up).
        <NotesSheet title={name} iso2={cc} img={row.img || item.img} listName={list.name} note={item.note || ''} mine={false} max={MAX_NOTE}
          onSave={(v) => act.note(list.id, item.id, v)} onClose={() => setNotesOpen(false)} />
      ) : null}
    />
  );
}

/**
 * The friend picker (T941): accepted friends as chips with a tick, and one
 * button. Sharing a private list and adding people to a shared one both use
 * it; for a shared list the members stand above it, each removable by the
 * owner, and a member who is not the owner sees the members only.
 */
export function PeoplePicker({
  friends = [], members = null, me, owner = false, submitLabel, onSubmit, onRemoveMember, onClose,
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState([]);
  const toggle = (id) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  return (
    <div className="mt-people" role="group" aria-label={t('mt2.people')}>
      {members && (
        <ul className="mt-people-list">
          {members.map((m) => (
            <li key={m.userId} className="mt-people-row">
              {/* G16: a member's face and name open them in Vrienden. */}
              {m.userId !== me ? (
                <Pressable type="button" className="mt-people-who" onClick={() => openFriend(m.userId)}>
                  <Faces people={facesOf([m])} max={1} />
                  <span className="mt-people-name">{whoName(t, m, me)}</span>
                </Pressable>
              ) : (
                <>
                  <Faces people={facesOf([m])} max={1} />
                  <span className="mt-people-name">{whoName(t, m, me)}</span>
                </>
              )}
              {owner && m.userId !== me && (
                <Button variant="quiet" size="sm" onClick={() => onRemoveMember(m)}>{t('mt2.removePerson')}</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(owner || !members) && friends.length > 0 && (
        <div className="mt-pick-lists">
          {friends.map((f) => (
            <Chip key={f.userId} kind="filter" selected={picked.includes(f.userId)} onClick={() => toggle(f.userId)}>
              {f.displayName || `@${f.handle}`}
            </Chip>
          ))}
        </div>
      )}
      {(owner || !members) && !friends.length && <p className="mt-muted">{t('mt2.noFriendsLeft')}</p>}
      <div className="mt-people-foot">
        {(owner || !members) && friends.length > 0 && (
          <Button iconStart={<CheckIcon size={16} />} disabled={!picked.length} onClick={() => { onSubmit(picked); setPicked([]); }}>
            {submitLabel(picked.length)}
          </Button>
        )}
        <Button variant="quiet" onClick={onClose}>{t('saved.done')}</Button>
      </div>
    </div>
  );
}

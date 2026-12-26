import React, { useEffect, useMemo, useRef, useState } from 'react';
import { localTownName } from '../../lib/townNames.js';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Chip, ChipGroup, Field, Segmented } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { UnitButton, UnitSheet, ExampleBar, unitShort } from './TripParts.jsx';
import { useWatched } from './Watch.jsx';
import { FollowCarousel } from './FollowCarousel.jsx';
import { FollowSheet } from './FollowSheet.jsx';
import { NAME_OF } from './atlas/plateData.js';
import { countryName } from '../../lib/countryName.js';
import { inUnit, moveInUnit, basisOf, sameBasis } from '../../lib/price/priceView.js';
import { bedIsGuess } from '../../lib/price/display.js';
import {
  PlusIcon, ArrowDownIcon, ArrowUpIcon, RouteIcon, PencilIcon, BookmarkIcon, CheckIcon, FriendsIcon, ShareIcon,
  ArrowLeftIcon, ChevronDownIcon,
} from '../../components/Icons.jsx';
import { FAV_KIND_LABEL } from '../../lib/favorites.js';
import { formatMoney } from '../../lib/money.js';
import { activeLocale } from '../../lib/localeState.js';
import { cheapestStayMonths } from '../../lib/costIndex.js';
import {
  priceChange, createList, renameList, deleteList, restoreList, moveList, toggleInList, setNote, MAX_NOTE,
} from '../../lib/savedLists.js';
import { byVotes, canRemoveItem, friendsToAdd } from '../../lib/sharedListModel.js';
import { planFromSaves } from '../../lib/savedPlan.js';
import { CardMenu, Faces } from './parts.jsx';
import { scrollBehavior } from '../../lib/motion.js';
import { SharedItem, PeoplePicker, facesOf } from './SharedList.jsx';
import { takeSavedList } from './openList.js';
import {
  ListCard, PricePill, KmNotch, PhotoButton, PriceRank, PriceMeter, PriceMove, DaySplit, TrailGrade, TrailStats, NotesSheet, KindHead, priceRanks,
} from './ListCard.jsx';
import { useAreaName } from './useAreaName.js';
import { SavedMore, rowKinds } from './SavedMore.jsx';

import { SavedPlate } from './atlas/SavedPlate.jsx';

// How many country chips show under the map before More (`mytrips-saved-map.png` draws four in two rows).
const CC_FIRST = 5;
const WIDE = '(min-width: 1024px)';

/** Whether the map stands beside the list (1024 px and up). */
/** One or two place names joined the way the reader's language does ("Hallstatt en Bled"). */
function listNames(names) {
  try { return new Intl.ListFormat(activeLocale(), { style: 'long', type: 'conjunction' }).format(names); } catch { return names.join(', '); }
}

function useWide() {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(WIDE).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(WIDE);
    if (!mq) return undefined;
    const on = () => setWide(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return !!wide;
}

/** A row's name as shown; row.name stays the English key a shared list stores. */
const rowName = (row, lang) => (row.kind === 'dest' ? localTownName(row.id, row.name, lang) : row.name);

/** The record key a saved row's list membership and save price live under. */
const metaKey = (row) => (row.kind === 'dest' ? `dest:${row.id}` : row.key);

/** A shared list's item as a saved row: the row resolved from its key where
 *  the app has one, else what the adder's app stored with it (T941). */
function sharedRow(it, resolved) {
  const r = resolved?.get?.(it.key);
  const [kind, ...rest] = it.key.split(':');
  const tail = rest.join(':');
  const base = r || { kind, id: kind === 'dest' ? tail : tail.split('/').pop(), cc: it.cc, name: it.name, img: it.img, missing: false };
  return { ...base, key: it.key, shared: it };
}

const sinceDay = (ms) => {
  try { return new Date(ms).toLocaleDateString(activeLocale(), { day: 'numeric', month: 'short' }); } catch { return ''; }
};

const monthName = (m, style = 'long') => {
  try { return new Date(Date.UTC(2026, m - 1, 15)).toLocaleDateString(activeLocale(), { month: style, timeZone: 'UTC' }); } catch { return ''; }
};

/** A row's kind in the singular ("Plek"); the filter chips keep the plural. */
const KIND_ONE = new Set(['dest', 'trip', 'journey', 'region', 'trail', 'beach', 'lake', 'mountain', 'cycle']);
const kindOne = (t, kind) => (KIND_ONE.has(kind) ? t(`mt.kindOne.${kind}`) : FAV_KIND_LABEL[kind] ? t(FAV_KIND_LABEL[kind]) : '');

/** A list as a photo tile (commit 6): its first save's photo, the name and
 *  the count under it; the chosen list ringed. */
function ListTile({ rows, name, count, on, onClick, faces = null, people = '', isNew = false, expanded }) {
  const { t } = useI18n();
  const first = rows[0];
  return (
    <Pressable className={`mte-tile${on ? ' is-on' : ''}${isNew ? ' is-new' : ''}`} aria-pressed={isNew ? undefined : on}
      aria-expanded={expanded} haptic="tick" onClick={onClick}>
      <span className="mte-tile-im" aria-hidden="true">
        {isNew ? <PlusIcon size={24} /> : first
          ? <HeroImage url={first.img} city={first.name || first.id} iso2={first.cc} className="mte-tile-img" maxWidth={240} ratio={[1, 1]} sizes="88px" />
          : <BookmarkIcon size={22} />}
        {faces}
      </span>
      <span className="mte-tile-name">{name}</span>
      {count && <small className="mte-tile-n">{count}</small>}
      {/* Who it is shared with, read after the visible name: an aria-label would hide the count the tile shows
          (axe label-content-name-mismatch). Every language's key starts with "{name}, ". */}
      {people && <span className="sr-only">{t('mt2.sharedListLabel', { name: '', people })}</span>}
    </Pressable>
  );
}

/** One saved thing as a list card (K1, owner 2026-12-09, comp round 5b): the
 *  photo with the name, flag and country at its foot and today's figure as a
 *  pill (a trail: its walking time); beside it where the figure stands in the
 *  list, the day split into bed and food, or a trail's own figures; the heart
 *  (remove, with Undo) and the notes button under them. The tick sits on the
 *  photo in Select. The cheapest month, the lists, the note and Remove stay
 *  in "..."; a list or the notes open their own sheet. */
function SavedCard({
  row, meta, cost, choices, basis, dest, lists, shared = [], me = null, onShared = null, choosing = false, selected, onSelect, onOpen, onRemove, active, itemRef,
  onHot = null, chosen = false, rank = null, listName = '',
}) {
  const { t } = useI18n();
  const [notesOpen, setNotesOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const change = priceChange(meta, cost?.dayEur);
  // The move in the chosen unit; hidden when the saved price stood on another month or stay style.
  const move = change ? moveInUnit(meta.eur, cost.dayEur, choices, { sameBasis: sameBasis(meta, basis) }) : null;
  const fig = cost ? inUnit(cost.dayEur, choices) : null;
  const bed = cost && Number.isFinite(cost.stayEur) ? inUnit(cost.stayEur, choices) : null;
  const months = row.kind === 'dest' && dest ? cheapestStayMonths(dest) : null;
  // The When month, as the basis reads it ('YYYY-MM|...'); none in the any-time view.
  const whenMonth = Number(String(basis || '').slice(5, 7)) || null;
  const cheapMonth = months?.length > 0 && months[0] !== whenMonth ? months[0] : null;
  const k = metaKey(row);
  const name = row.missing ? t('fav.missing') : (rowName(row, t.lang) || row.id);
  const inShared = (l) => l.items.find((it) => it.key === k) || null;
  const inLists = [...lists.filter((l) => l.keys.includes(k)), ...shared.filter(inShared)];
  // The line under the name: a place's country; another kind says its word.
  const country = row.cc ? countryName(row.cc, NAME_OF[row.cc] || row.cc) : '';
  // The kind heads the column beside the photo when the thing has no figure; then the photo says the country only.
  const bare = row.kind !== 'dest' && !row.stats;
  // A walk shows its area and country on the photo, like a place; its own name heads the column (owner 2026-12-09).
  const walk = row.kind !== 'dest' && !!row.stats;
  const area = useAreaName(walk ? row.area : '');
  const place = row.kind === 'dest' || bare || walk ? (country || row.sub || '') : [kindOne(t, row.kind), country || row.sub].filter(Boolean).join(', ');
  // The card a pin picked says so under its name (N11); the country is then the list's head.
  // A walk with no known area shows its country as the photo's name, so not again under it.
  const sub = chosen ? t('mte.chosenOnMap') : walk && !area ? '' : place;
  // In Select a tap on the card picks it, as the tick does (owner 2026-12-08).
  const open = row.missing ? undefined : choosing ? () => onSelect(k) : () => onOpen(row);
  const hot = onHot ? {
    // G12 atlas: pointing at a card raises its pin on the map as a small plate.
    onMouseEnter: () => onHot(k),
    onMouseLeave: () => onHot(''),
    onFocus: () => onHot(k),
    onBlur: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) onHot(''); },
  } : {};
  const stats = row.stats || null;
  const pill = row.kind === 'dest' ? <PricePill value={fig} unit={unitShort(t, choices)} /> : stats ? <KmNotch km={stats.km} /> : null;
  const noteN = meta?.note ? 1 : 0;
  return (
    <ListCard
      id={`sv-${k.replace(/[^\w-]/g, '_')}`}
      img={row.img}
      title={name}
      iso2={row.cc}
      sub={sub}
      photoTitle={walk && !row.missing ? (area || country) : ''}
      short={bare}
      onOpen={open}
      pill={pill}
      on={selected || active}
      wrap={{ ref: itemRef, ...hot }}
      // The heart on the photo (owner 2026-12-09); in Select (P36) the tick takes its place.
      corner={choosing ? (
        <PhotoButton kind="tick" on={selected} disabled={row.missing} label={t('mt.selectItem', { name })} onClick={() => onSelect(k)} />
      ) : (
        <PhotoButton kind="heart" label={t('saved.removeItem', { name })} onClick={() => onRemove(row)} />
      )}
      // Round 9 C (owner 2026-12-09): the figure and its unit head the column; the rank and its track, a walk's
      // grade, and the split or the walk's figures stand together in the facts block under them.
      head={row.kind === 'dest' ? <PriceRank rank={rank} unit={Number.isFinite(fig) ? unitShort(t, choices) : ''} part="unit" />
        : bare ? <KindHead kind={row.kind} label={kindOne(t, row.kind)} /> : null}
      mid={(
        <>
          {/* The move leads the facts: it is the news (owner 2026-12-22, note 86 (15)). */}
          <PriceMove move={move} date={change ? sinceDay(change.at) : ''} />
          {row.kind === 'dest' ? <PriceRank rank={rank} listName={listName} part="rank" /> : stats?.level ? <TrailGrade level={stats.level} /> : null}
          <PriceMeter rank={rank} />
          {cost ? <DaySplit day={fig} bed={bed} guess={bedIsGuess(cost)} /> : <TrailStats stats={stats} />}
        </>
      )}
      notes={{ n: noteN, onOpen: () => setNotesOpen(true), label: noteN ? `${t('mt.notes')}: ${meta.note}` : t('mt.addNote') }}
      menuActions={choosing ? [] : [
        // The lists this place is in: the picker shows them chosen, the menu line counts them.
        ...(lists.length || shared.length ? [{ key: 'lists', label: inLists.length ? `${t('mt.addToList')} (${inLists.length})` : t('mt.addToList'), icon: <PlusIcon size={18} />, onClick: () => setPicking(true) }] : []),
        // The cheapest month is news only when it is not the month the figures use.
        ...(cheapMonth ? [{ key: 'cheap', label: t('mt.cheapestTag', { month: monthName(cheapMonth, 'long') }), icon: <HouseIcon.whenDates size={20} />, onClick: () => onOpen(row) }] : []),
        { key: 'note', label: t(meta?.note ? 'mt.editNote' : 'mt.addNote'), icon: <PencilIcon size={18} />, onClick: () => setNotesOpen(true) },
      ]}
      onRemove={choosing ? undefined : () => onRemove(row)}
      removeLabel={t('saved.removeItem', { name })}
      after={(
        <>
          {notesOpen && (
            <NotesSheet title={name} iso2={row.cc} img={row.img} listName={listName} note={meta?.note || ''} mine max={MAX_NOTE}
              onSave={(v) => setNote(k, v)} onClose={() => setNotesOpen(false)} />
          )}
          {picking && (
            <SheetShell title={t('mt.addToList')} onClose={() => setPicking(false)} labelId="mte-lists-title" width={420} className="mte-menu-sheet">
              <div className="mt-pick-lists" role="group" aria-label={t('mt.inLists')}>
                {lists.map((l) => (
                  <Chip key={l.id} kind="filter" selected={l.keys.includes(k)} onClick={() => toggleInList(l.id, k)}>{l.name}</Chip>
                ))}
                {shared.map((l) => {
                  const it = inShared(l);
                  return (
                    <Chip key={`sh:${l.id}`} kind="filter" selected={!!it} icon={<FriendsIcon size={16} />}
                      disabled={!!it && !canRemoveItem(l, it, me)}
                      onClick={() => onShared?.(l, it, { key: k, name: row.name, cc: row.cc, img: row.img })}>
                      {l.name}
                    </Chip>
                  );
                })}
              </div>
              <Button variant="primary" onClick={() => setPicking(false)}>{t('saved.done')}</Button>
            </SheetShell>
          )}
        </>
      )}
    />
  );
}

/**
 * Saved (T925; K1, reel tabs v2, checkpoint E, commit 6): the lists as photo
 * tiles, the prices followed, the filters as one chip row with "More", one
 * head with List or Map and one "Select", the saved things as photo cards;
 * with picks, one dark line to plan with them. A map beside the list from
 * 1024 px, List or Map below that.
 *
 *   rows        every saved thing, resolved (useFavoriteItems + account saves)
 *   saved       lib/savedLists state { lists, meta }
 *   onPlan(stops) the picks as the planner's stops (lib/savedPlan.js, T942)
 *   onUndo      the panel's undo slot: ({ key, label, commit, restore })
 */
export function SavedTab({
  rows: ownRows, saved, costs, destinations = {}, loading, onOpen, onRemove, onPlan, onBrowse, onUndo, top = null, geo = null, europe = null,
  shared = null, friends = [], sharedRows = null, heldKey = '',
  choices = null, setChoices = null, example = false, onExample = null, onExampleClose = null, exampleRows = [], initialCc = '', onCcUsed = null, onSignIn = null,
}) {
  const { t } = useI18n();
  // The rows' figures follow the traveller's price view, so their unit must too.
  const basis = basisOf(choices);
  const watched = useWatched({ sync: !example });
  const [watchOpen, setWatchOpen] = useState(null);
  const [cc, setCc] = useState(initialCc || '');
  // A country handed in once (the country sheet's Show saved) is taken, then let go.
  useEffect(() => { if (initialCc) { setCc(initialCc); onCcUsed?.(); } }, [initialCc]); // eslint-disable-line react-hooks/exhaustive-deps -- runs per hand-off
  // A door that names a shared list (Vrienden, Gedeeld) opens on it (G16).
  const [list, setList] = useState(() => takeSavedList() || 'all');
  const [kind, setKind] = useState('all');
  const [fell, setFell] = useState(false);
  const [view, setView] = useState('list');
  const [sel, setSel] = useState([]);
  // Select (P36): one switch shows the tick discs; Done hides them and lets the picks go.
  const [choosing, setChoosing] = useState(false);
  const [naming, setNaming] = useState(null); // null, 'new' or a list id
  const [name, setName] = useState('');
  const [active, setActive] = useState('');
  // The card a pin picked (rings it, "Chosen on the map"); a filter change lets it go.
  const [chosen, setChosen] = useState('');
  // The country chips under the map: the first few, or all of them after More.
  const [ccAll, setCcAll] = useState(false);
  const [people, setPeople] = useState(null); // null, or the list id whose people are open
  const [shareFailed, setShareFailed] = useState(false);
  // How prices show (P33) and the other filters live in More.
  const [unitOpen, setUnitOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const itemRefs = useRef(new Map());
  // The map is drawn only where it shows: beside the list, or when asked for.
  const wide = useWide();

  // Example mode: real catalogue places, never saved or counted.
  const rows = example ? exampleRows : ownRows;
  const lists = example ? [] : saved.lists;
  const current = lists.find((l) => l.id === list) || null;
  // T941: the lists shared with friends, from the server (none before 059).
  const me = shared?.me || null;
  const act = shared?.act || null;
  const sharedLists = useMemo(
    () => (shared && !shared.missing ? shared.lists.filter((l) => heldKey !== `sharedlist:${l.id}`) : []),
    [shared, heldKey],
  );
  const currentShared = sharedLists.find((l) => `sh:${l.id}` === list) || null;
  const canShare = !!act && !!shared && !shared.missing && friends.length > 0;
  const sharedRowsOf = (l) => (l ? l.items.filter((it) => heldKey !== `shared:${it.id}`).map((it) => sharedRow(it, sharedRows)) : []);
  const inList = useMemo(
    () => (currentShared
      ? byVotes(currentShared.items.filter((it) => heldKey !== `shared:${it.id}`)).map((it) => sharedRow(it, sharedRows))
      : current ? rows.filter((r) => current.keys.includes(metaKey(r))) : rows),
    [rows, current, currentShared, sharedRows, heldKey],
  );
  const costOf = (r) => (r.kind === 'dest' ? costs?.get?.(r.id) || null : null);
  const fellOf = (r) => { const c = priceChange(saved.meta[metaKey(r)], costOf(r)?.dayEur); return c && c.diff < 0; };
  const kinds = useMemo(() => {
    const by = new Map();
    inList.forEach((r) => by.set(r.kind, (by.get(r.kind) || 0) + 1));
    return [...by.entries()];
  }, [inList]);
  const kindNow = kinds.some(([k]) => k === kind) ? kind : 'all';
  const fellN = inList.filter(fellOf).length;
  const shown = inList.filter((r) => (kindNow === 'all' || r.kind === kindNow) && (!fell || fellOf(r)) && (!cc || r.cc === cc));
  // The chip row holds All and two kinds; the rest, Country, Price fell and the price view are in More.
  const inRow = kinds.length > 1 ? rowKinds(kinds) : [];
  const moreKinds = kinds.length > 1 ? kinds.filter(([k]) => !inRow.includes(k)) : [];
  const countries = useMemo(() => {
    const by = new Map();
    inList.forEach((r) => { if (r.cc) by.set(r.cc, (by.get(r.cc) || 0) + 1); });
    return [...by.entries()].map(([c, n]) => [c, countryName(c, NAME_OF[c] || c), n])
      .sort((a, b) => a[1].localeCompare(b[1], activeLocale()));
  }, [inList]);
  const exWatch = useMemo(() => (example ? exampleRows.slice(0, 2).map((r) => {
    const eur = costs?.get?.(r.id)?.dayEur;
    return Number.isFinite(eur) ? { id: `day:${r.id}`, kind: 'day', ref: r.id, label: r.name, placeKey: `dest:${r.id}`, unitNote: 'day, each', source: t('watch.srcDay'), alert: false, pts: [{ at: new Date().toISOString(), eur: Math.round(eur) }] } : null;
  }).filter(Boolean) : []), [example, exampleRows, costs, t]);
  // A price whose Stop following is still on the dark line is hidden, not gone.
  const watchItems = example ? exWatch : watched.filter((w) => heldKey !== `watch:${w.id}`);
  // A followed price's place: its saved row (following saves it), for the photo and Open.
  const placeRowOf = (w) => { const id = String(w?.placeKey || '').replace(/^dest:/, ''); return id ? rows.find((x) => x.kind === 'dest' && x.id === id) || null : null; };
  const followImg = (w) => { const r = placeRowOf(w); return r?.img ? { url: r.img, city: r.name || r.id, cc: r.cc } : null; };

  const toggleSel = (k) => setSel((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
  const allRows = [...rows, ...(currentShared ? inList.filter((r) => !rows.some((x) => metaKey(x) === metaKey(r))) : [])];
  const picked = allRows.filter((r) => sel.includes(metaKey(r)));
  // T942: every kind goes to the planner, a place as a stop and a trail,
  // beach, lake, mountain or route as a day at its nearest town. The price
  // is only for what the planner prices: the stops.
  const plan = useMemo(() => planFromSaves(picked, destinations), [picked.map(metaKey).join('|'), destinations]); // eslint-disable-line react-hooks/exhaustive-deps -- keyed by the picks

  const coverRows = (l) => rows.filter((r) => l.keys.includes(metaKey(r)));
  const startName = (id) => { setNaming(id); setName(id === 'new' ? '' : (lists.find((l) => l.id === id)?.name || '')); };
  const submitName = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (String(naming).startsWith('sh:')) act?.rename(naming.slice(3), name.trim()).catch(() => {});
    else if (naming === 'new') {
      const { id } = createList(name, sel);
      if (id) setList(id);
    } else renameList(naming, name);
    setNaming(null);
  };
  // Sharing a private list moves it to the server with its saves and notes;
  // the device copy goes once the server has it.
  const shareList = (l, friendIds) => {
    setShareFailed(false);
    const items = coverRows(l).map((r) => ({ key: metaKey(r), name: r.name, cc: r.cc, img: r.img, note: saved.meta[metaKey(r)]?.note }));
    act.create(l.name, friendIds, items).then((id) => {
      if (!id) { setShareFailed(true); return; }
      deleteList(l.id);
      setPeople(null);
      setList(`sh:${id}`);
    }).catch(() => setShareFailed(true));
  };
  const onShared = (l, it, item) => {
    if (it) act?.removeItem(l.id, it.id).catch(() => {});
    else act?.addItem(l.id, item).catch(() => {});
  };
  const removeShared = (it, label) => {
    const listId = currentShared?.id;
    onUndo({ key: `shared:${it.id}`, label, commit: () => act?.removeItem(listId, it.id).catch(() => {}) });
  };
  const removeSharedList = (l) => {
    setList('all');
    onUndo({ key: `sharedlist:${l.id}`, label: l.name, commit: () => act?.remove(l.id).catch(() => {}), restore: () => setList(`sh:${l.id}`) });
  };
  const leaveShared = (l) => { setList('all'); act?.removeMember(l.id, me).catch(() => {}); };
  const removeList = (l) => {
    const { removed, at } = deleteList(l.id);
    setList('all');
    if (removed) onUndo({ key: `list:${l.id}`, label: l.name, restore: () => { restoreList(removed, at); setList(l.id); } });
  };

  // The map: every shown thing with a point.
  const points = useMemo(() => shown.map((r) => {
    const d = r.kind === 'dest' ? destinations[r.id] : null;
    const lat = d ? (d.city_lat ?? d.lat) : r.lat;
    const lon = d ? (d.city_lon ?? d.lon) : r.lon;
    const c = costOf(r);
    const fig = c ? inUnit(c.dayEur, choices) : null;
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon, name: rowName(r, t.lang) || '', img: r.img, key: metaKey(r), cc: r.cc, fig } : null;
  }).filter(Boolean), [shown, destinations, costs, choices, t]); // eslint-disable-line react-hooks/exhaustive-deps -- costOf reads costs
  const [hot, setHot] = useState('');
  const ccName = cc ? countryName(cc, NAME_OF[cc] || cc) : '';
  // A pin rings its card: the list filters to the pin's country (a removable
  // chip) and scrolls the card into view under the map (K1 commit 8: the
  // list stays under the map, so the view no longer switches to List).
  const pickPin = (pin) => {
    setActive(pin.key);
    setChosen(pin.key);
    if (pin.cc) setCc(pin.cc);
    requestAnimationFrame(() => itemRefs.current.get(pin.key)?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() }));
  };
  // One country filter for the plate, the chips under it, More and the head's chip.
  const pickCc = (c) => { setCc(c); setChosen(''); };
  const toggleChoosing = () => { if (choosing) setSel([]); setChoosing((v) => !v); };

  if (!rows.length && !loading) {
    return (
      <>
        {top}
        {/* K1 commit 6: Saved empty is the house state screen, one line and Discover places. */}
        <StateScreen
          className="mte-state mte-saved-empty"
          picture={{ main: HouseIcon.heartSolid, small: HouseIcon.plus }}
          line={t('mt.savedEmptyTitle')}
          action={{ label: t('mt.discoverPlaces'), onClick: onBrowse, haptic: 'tick' }}
          quiet={onExample ? { label: t('mt.seeExample'), onClick: onExample, example: true } : null}
        />
      </>
    );
  }
  // G12 round 4: the Your Europe plate with the saved places, not a street map.
  const liveMap = points.length > 0 && geo ? (
    <SavedPlate geo={geo} europe={europe} points={points} cc={cc} hot={hot} chosen={chosen} sweepKey={list} onCountry={pickCc} onPin={pickPin} />
  ) : null;
  // K1 commit 8 (`mytrips-saved-map.png`, decision 6b): the light plate in
  // the tab, the countries as chips under it; the cards follow below. Beside
  // the list from 1024 px, else by the List or Map track.
  const mapOn = wide || view === 'map';
  const n = (k) => t(k === 1 ? 'mt.saves1' : 'mt.savesN', { n: k });
  const mapBlock = mapOn ? (
    <div className="mte-smap-wrap" data-mte="saved-map">
      <div className="atlas-map mte-smap">
        {liveMap || <p className="mt-muted mte-smap-none">{t('mt.noMapPoints')}</p>}
      </div>
      {countries.length > 1 && (
        <div className="mte-smap-cc" role="group" aria-label={t('mte.country')}>
          {/* As the picture: the chosen country first, then the ones with the most saves; the row wraps.
              Five show (two rows on a phone, as drawn); More opens the rest in place. */}
          {[...countries].sort((a, b) => (b[0] === cc) - (a[0] === cc) || b[2] - a[2]).slice(0, ccAll ? countries.length : CC_FIRST).map(([c, nm, k]) => (
            <Chip key={c} kind="filter" selected={cc === c} onClick={() => pickCc(cc === c ? '' : c)}>
              {/* No count after the name (owner 2026-12-08); the map's stamps say how many. */}
              {nm}<span className="sr-only">, {n(k)}</span>
            </Chip>
          ))}
          {countries.length > CC_FIRST && (
            <Pressable className="mte-chip-more" data-mte="cc-more" haptic="tick" aria-expanded={ccAll} onClick={() => setCcAll((v) => !v)}>
              {t('mte.more')}<ChevronDownIcon size={14} />
            </Pressable>
          )}
        </div>
      )}
    </div>
  ) : null;
  // The head keeps the list's name; a chosen country is its own line over the
  // cards, with Show all as underlined text (K1, `mytrips-saved-map.png`).
  const title = current?.name || currentShared?.name || t('mt.allSaved');
  const moreKind = kindNow !== 'all' && !inRow.includes(kindNow) ? kindNow : '';
  // Where each shown place's day figure stands among the shown ones (owner
  // 2026-12-09: "make the price insightful"); in the traveller's own unit.
  const ranks = priceRanks(shown.map((r) => {
    const c = costOf(r);
    return { key: metaKey(r), fig: c ? inUnit(c.dayEur, choices) : null };
  }));
  // The card a pin picked leads the list, ringed (K1, `mytrips-saved-map.png`).
  const ordered = chosen ? [...shown].sort((a, b) => (metaKey(b) === chosen) - (metaKey(a) === chosen)) : shown;
  const pickedNames = picked.map((r) => rowName(r, t.lang)).filter(Boolean);
  const pickedLine = pickedNames.length === sel.length && pickedNames.length > 0
    ? (pickedNames.length <= 2 ? listNames(pickedNames) : `${pickedNames.slice(0, 2).join(', ')} +${pickedNames.length - 2}`)
    : '';
  const selLine = choosing && sel.length > 0 ? (
    <div className="dark-line mte-selline" role="region" aria-label={t('mt.selection')}>
      <span className="dark-line-text">
        {/* What you picked, by name (owner 2026-12-10: the city or the country,
            not a count and a price per day): one or two
            names in the reader's language, more as the first two and +n. */}
        {pickedLine || t('mt.selectedN', { n: sel.length })}
        {plan.unplaced.length > 0 && plan.stops.length > 0 && (
          <small className="mt-selbar-note">{t('mt2.notPlanned', { n: plan.unplaced.length })}</small>
        )}
      </span>
      <Pressable className="dark-line-undo mte-selline-go" haptic="confirm" disabled={!plan.stops.length} onClick={() => onPlan(plan.stops)}>
        <span>{t('mt.planWithThese')}</span><RouteIcon size={16} />
      </Pressable>
    </div>
  ) : null;
  const slot = typeof document !== 'undefined' ? document.querySelector('.bottom-slot') : null;

  // List or Map changes only what is under the list's head (owner 2026-12-08,
  // replacing item 5's map-first order): the lists, the filters and the head
  // stand in the same place in both, so the switch is clean.
  const lead = (
    <>
      {/* The lead (the lists, then the followed prices) spans the width above
          the rows and the map from 1100 px (72-atlas.css "flow"). */}
      <div className="atlas-lead mt-saved-lead">
        <div className="mt-saved-lists">
          <div className="mte-tiles" role="group" aria-label={t('mt.lists')}>
            {/* Owner 2026-12-09: no count under a list's name; the cards say it. */}
            <ListTile rows={rows} name={t('mt.allSaved')} on={list === 'all'} onClick={() => setList('all')} />
            {lists.map((l) => (
              <ListTile key={l.id} rows={coverRows(l)} name={l.name} on={list === l.id} onClick={() => setList(l.id)} />
            ))}
            {sharedLists.map((l) => {
              const cover = sharedRowsOf(l);
              return (
                <ListTile key={`sh:${l.id}`} rows={cover} name={l.name} on={list === `sh:${l.id}`}
                  onClick={() => setList(`sh:${l.id}`)} faces={<Faces people={facesOf(l.members)} max={2} />}
                  people={l.members.map((m) => m.name).join(', ')} />
              );
            })}
            <ListTile rows={[]} isNew name={t('mt.newList')} count={sel.length ? t('mt.newListWith', { n: sel.length }) : ''}
              expanded={naming === 'new'} onClick={() => startName('new')} />
          </div>
          {/* Owner 2026-12-08: naming a list is a sheet of its own, as the
              note is, no longer a bare field under the tiles. The cross,
              Escape and a tap outside cancel, as Cancel did. */}
          {naming && (
            <SheetShell title={t(naming === 'new' ? 'mt.newList' : 'mt.renameList')} onClose={() => setNaming(null)}
              labelId="mte-name-title" width={420} className="mte-menu-sheet mte-name-sheet">
              <form className="mt-name-form" onSubmit={submitName}>
                <Field label={t('mt.listName')} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoFocus />
                <Button variant="primary" block type="submit" haptic="confirm" disabled={!name.trim()}>{t(naming === 'new' ? 'mt.createList' : 'saved.done')}</Button>
              </form>
            </SheetShell>
          )}
        </div>
        {watchItems.length > 0 && <div className="mt-saved-watch"><FollowCarousel items={watchItems} imgOf={followImg} onOpen={setWatchOpen} /></div>}
        {watchOpen && (
          <FollowSheet item={watchOpen} example={example} img={followImg(watchOpen)} placeName={rowName(placeRowOf(watchOpen) || {}, t.lang) || ''}
            dest={destinations[String(watchOpen.placeKey || '').replace(/^dest:/, '')] || null}
            onOpenPlace={(w) => { const row = placeRowOf(w); if (row) onOpen(row); }}
            onSignIn={onSignIn}
            // Owner's answer 9 (2026-12-04, replaces N6's no Undo): the store
            // write waits for the dark line to end, so Undo keeps every point.
            onStopped={({ text, commit }) => onUndo({ key: `watch:${watchOpen.id}`, label: '', text, commit, restore: () => {} })}
            onClose={() => setWatchOpen(null)} />
        )}
      </div>
    </>
  );
  // The kinds as one row of chips (All and two kinds); a filter chosen in
  // Filter shows here as a chip that clears it. Filter itself stands in the
  // list's head (owner 2026-12-08), so with no chip to show there is no row.
  const chipRow = inRow.length > 0 || moreKind || (cc && !mapOn) || fell;
  const filters = (
    <>
        {chipRow && (
        <div className="mte-filters" data-mte="filters">
          {inRow.length > 0 && (
            <ChipGroup label={t('saved.kindLabel')} className="mte-chips">
              {/* All is on only when nothing narrows the list: with a country picked it is off, and a tap on it lets the country go. */}
              <Chip kind="choice" selected={kindNow === 'all' && !cc} onClick={() => { setKind('all'); if (cc) pickCc(''); }}>{t('mt.kindAll')}</Chip>
              {inRow.map((k) => (
                <Chip key={k} kind="choice" selected={kindNow === k} onClick={() => setKind(k)}>{t(FAV_KIND_LABEL[k])}</Chip>
              ))}
            </ChipGroup>
          )}
          {moreKind && <Chip kind="filter" selected onClick={() => setKind('all')}>{t(FAV_KIND_LABEL[moreKind])}</Chip>}
          {/* With the map on, the chips under it show the country: no second filled chip here. */}
          {cc && !mapOn && <Chip kind="filter" selected data-mte="cc-chip" onClick={() => pickCc('')}>{ccName}</Chip>}
          {fell && <Chip kind="filter" selected onClick={() => setFell(false)}>{t('mt.priceFell')}</Chip>}
        </div>
        )}
        {moreOpen && (
          <SavedMore kinds={moreKinds} kind={kindNow} countries={countries} cc={cc}
            fell={{ on: fell, n: fellN, show: fellN > 0 || fell }} unit={unitShort(t, choices)}
            onKind={setKind} onCc={pickCc} onFell={() => setFell((v) => !v)} onUnit={() => setUnitOpen(true)}
            onClose={() => setMoreOpen(false)} />
        )}
        {unitOpen && <UnitSheet choices={choices} setChoices={setChoices} onClose={() => setUnitOpen(false)} />}
    </>
  );

  return (
    <div className="mt-saved mte-saved">
      {example && <ExampleBar onClose={onExampleClose} />}
      {lead}
      <div className="atlas-main mt-saved-main">
        {list === 'all' && top}

        {/* One head for the list (P36): Filter, List or Map below 1024 px, one
            Select, the list's own controls. The list's name is the ringed tile
            above, so it is read to a screen reader only (owner 2026-12-08). */}
        <div className="mte-lhead">
          <h2 id="mt-saved-h" className="sr-only">{title}</h2>
          <Pressable className="mte-chip-more mte-filter-btn" data-mte="more" haptic="tick" aria-haspopup="menu" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
            {t('mte.filter')}<ChevronDownIcon size={14} />
          </Pressable>
          <span className="mte-sp" />
          {/* Owner 2026-12-09: the track is wider and the chosen half says its word. */}
          {!wide && (
            <Segmented className="mte-lview" size="sm" label={t('mte.view')} value={view} onChange={setView}
              options={[
                { value: 'list', label: t('mt.viewList'), icon: <HouseIcon.list size={15} /> },
                { value: 'map', label: t('mt.viewMap'), icon: <HouseIcon.map size={15} /> },
              ]} />
          )}
          {shown.length > 0 && (
            <Pressable className="mte-mini is-quiet" data-mte="select" haptic="tick" aria-pressed={choosing} onClick={toggleChoosing}>
              {t(choosing ? 'saved.done' : 'mte.select')}
            </Pressable>
          )}
          {current && (
            <span className="mte-lhead-menu">
              <CardMenu
                label={t('mt.listMenu', { name: current.name })}
                title={current.name}
                actions={[
                  { key: 'rename', label: t('mt.renameList'), icon: <PencilIcon size={18} />, onClick: () => startName(current.id) },
                  ...(canShare ? [{ key: 'share', label: t('mt2.share'), icon: <ShareIcon size={18} />, onClick: () => { setShareFailed(false); setPeople(current.id); } }] : []),
                  ...(lists[0]?.id !== current.id ? [{ key: 'up', label: t('mt.moveEarlier'), icon: <ArrowUpIcon size={18} />, onClick: () => moveList(current.id, -1) }] : []),
                  ...(lists[lists.length - 1]?.id !== current.id ? [{ key: 'down', label: t('mt.moveLater'), icon: <ArrowDownIcon size={18} />, onClick: () => moveList(current.id, 1) }] : []),
                ]}
                onRemove={() => removeList(current)}
                removeLabel={t('mt.deleteList', { name: current.name })}
              />
            </span>
          )}
          {currentShared && (
            <span className="mte-lhead-menu">
              <CardMenu
                label={t('mt.listMenu', { name: currentShared.name })}
                title={currentShared.name}
                // The faces button left the head (owner 2026-12-09, "ugly"): the people
                // open from here, first in the menu, for every member as before.
                actions={currentShared.mine ? [
                  { key: 'people', label: t('mt2.people'), icon: <FriendsIcon size={18} />, onClick: () => setPeople(currentShared.id) },
                  { key: 'rename', label: t('mt.renameList'), icon: <PencilIcon size={18} />, onClick: () => { setNaming(`sh:${currentShared.id}`); setName(currentShared.name); } },
                ] : [
                  { key: 'people', label: t('mt2.people'), icon: <FriendsIcon size={18} />, onClick: () => setPeople(currentShared.id) },
                  { key: 'leave', label: t('mt2.leaveList'), icon: <ArrowLeftIcon size={18} />, onClick: () => leaveShared(currentShared) },
                ]}
                onRemove={currentShared.mine ? () => removeSharedList(currentShared) : undefined}
                removeLabel={t('mt.deleteList', { name: currentShared.name })}
              />
            </span>
          )}
        </div>
        {filters}
        {current && people === current.id && (
          <PeoplePicker
            friends={friends}
            me={me}
            submitLabel={(k) => (k ? t('mt2.shareWithN', { n: k }) : t('mt2.share'))}
            onSubmit={(ids) => shareList(current, ids)}
            onClose={() => setPeople(null)}
          />
        )}
        {currentShared && people === currentShared.id && (
          <PeoplePicker
            friends={friendsToAdd(friends, currentShared)}
            members={currentShared.members}
            me={me}
            owner={currentShared.mine}
            submitLabel={(k) => (k ? t('mt2.addN', { n: k }) : t('mt2.addPeople'))}
            onSubmit={(ids) => ids.forEach((u) => act.addMember(currentShared.id, u).catch(() => {}))}
            onRemoveMember={(m) => act.removeMember(currentShared.id, m.userId).catch(() => {})}
            onClose={() => setPeople(null)}
          />
        )}
        {shareFailed && <p className="mt-muted" role="alert">{t('mt2.shareFailed')}</p>}
        {/* The two settings every figure below stands on (owner 2026-12-22, comp phone 05). */}
        {shown.some((r) => costOf(r)) && <UnitButton choices={choices} onOpen={() => setUnitOpen(true)} />}
        {!wide && mapBlock}
        <div className={`mt-split${wide ? ' is-wide' : ''}`}>
          <div className="mt-split-list">
            {cc && (
              <div className="mte-cchead" data-mte="cc-head">
                <h3 id="mte-cc-h" className="mte-cchead-t">{ccName}<small>{n(shown.length)}</small></h3>
                <Pressable className="mte-link" data-mte="show-all" haptic="tick" onClick={() => pickCc('')}>{t('mt.showAll')}</Pressable>
              </div>
            )}
            {/* One card for every list, shared or not (owner 2026-12-09, comp round 5b). */}
            {shown.length ? (currentShared ? (
              <div className="mte-lcards is-shared" aria-labelledby="mt-saved-h" role="list">
                {shown.map((r) => {
                  const k = metaKey(r);
                  return (
                    <div role="listitem" className="mte-lcards-li" key={r.shared.id}>
                      <SharedItem
                        list={currentShared}
                        item={r.shared}
                        row={r}
                        cost={costOf(r)}
                        choices={choices}
                        choosing={choosing}
                        me={me}
                        act={act}
                        rank={ranks.get(k) || null}
                        selected={sel.includes(k)}
                        onSelect={toggleSel}
                        onOpen={onOpen}
                        onRemove={removeShared}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mte-lcards mte-saved-cards" aria-labelledby={cc ? 'mt-saved-h mte-cc-h' : 'mt-saved-h'} role="list">
                {ordered.map((r) => {
                  const k = metaKey(r);
                  return (
                    <div role="listitem" className="mte-lcards-li mte-saved-li" key={r.key}>
                      <SavedCard
                        row={r}
                        rank={ranks.get(k) || null}
                        listName={current?.name || ''}
                        meta={saved.meta[k]}
                        cost={costOf(r)}
                        choices={choices}
                        basis={basis}
                        dest={r.kind === 'dest' ? destinations[r.id] : null}
                        lists={lists}
                        shared={act ? sharedLists : []}
                        me={me}
                        onShared={onShared}
                        choosing={choosing}
                        selected={sel.includes(k)}
                        active={active === k}
                        chosen={chosen === k}
                        onHot={setHot}
                        onSelect={toggleSel}
                        onOpen={onOpen}
                        onRemove={onRemove}
                        itemRef={(el) => { if (el) itemRefs.current.set(k, el); else itemRefs.current.delete(k); }}
                      />
                    </div>
                  );
                })}
              </div>
            )) : (
              // Owner 2026-12-09: the house state, not a bare line. A list is
              // empty when none of its keys is still saved (as its tile shows);
              // otherwise the filters hide everything, and Clear filters frees them.
              !inList.length ? (
                <StateScreen
                  className="mte-state mte-list-empty"
                  picture={{ main: HouseIcon.bookmark, small: HouseIcon.plus, size: 'sm' }}
                  line={t('mt.listEmptyTitle')}
                  sub={t('mt.listEmptySub')}
                  action={list !== 'all' ? { label: t('mt.listEmptyGo'), onClick: () => setList('all'), haptic: 'tick' } : null}
                />
              ) : (
                <StateScreen
                  className="mte-state mte-list-empty"
                  picture={{ main: HouseIcon.filter, size: 'sm' }}
                  line={t('mt.nothingMatches')}
                  action={{ label: t('mt.clearFilters'), onClick: () => { setKind('all'); setFell(false); setCc(''); }, haptic: 'tick' }}
                />
              )
            )}
          </div>
          {wide && <div className="mt-split-map">{mapBlock}</div>}
        </div>
        {/* With picks, one dark line over the dock: what they cost from, and Plan with these. Done clears them. */}
        {selLine && (slot ? createPortal(selLine, slot) : selLine)}
      </div>
    </div>
  );
}

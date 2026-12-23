import React, { useMemo, useRef, useState } from 'react';
import { PoiThumb } from './DayActivityRows.jsx';
import { stopMarkFor } from './stopMarks.js';
import { poiKind, poiMapCat, poiCategory, poiRating, orderByLikes } from './dayDraft.js';
import { useTaste } from '../browse/WhyItMatches.jsx';
import { useI18n } from '../i18n/index.jsx';
import { safeUrl } from '../lib/format.js';
import {
  SearchIcon, PlusIcon, CheckIcon, StarIcon, RouteIcon, MapPinIcon, MountainIcon, InfoIcon, CloseIcon, ClockIcon,
} from '../components/Icons.jsx';
import { Button, Chip } from '../components/ui/index.js';
import { nearbyRows, rowFacts } from './addStopFilters.js';
import { formatMoney } from '../lib/money.js';

// K1 owner's answer 10 (2026-12-04): the picture's three filters, Saved,
// Nearby and Ideas (what "All" showed); the kinds, with Top rated, behind More.
const PICKS = [
  { key: 'saved', labelKey: 'dayws.pickSaved' },
  { key: 'nearby', labelKey: 'dayws.pickNearby' },
  { key: 'all', labelKey: 'dayws.pickIdeas' },
];
const MORE_PICKS = [
  { key: 'sight', labelKey: 'dayws.pickSights' },
  { key: 'nature', labelKey: 'dayws.pickNature' },
  { key: 'active', labelKey: 'dayws.pickActive' },
  { key: 'top', labelKey: 'dayws.pickTop' },
];

const PAGE = 12;

/** Judgement plan B3 (the approved "Add a stop"): a place added while the
 *  list is open keeps its row, with the filled tick, instead of leaving the
 *  list under the finger. The parent's lists drop a planned place; this
 *  keeps the rows first seen in their order and adds new ones after. */
function useKeptRows(list, assignedIdx) {
  const first = useRef(null);
  if (first.current === null && list.length) first.current = list;
  const seen = new Set();
  const out = [];
  const now = new Map(list.map((e) => [e.idx, e]));
  for (const e of first.current || []) {
    const cur = now.get(e.idx);
    if (cur) out.push(cur);
    else if (assignedIdx.includes(e.idx)) out.push(e);
    else continue;
    seen.add(e.idx);
  }
  for (const e of list) if (!seen.has(e.idx)) { out.push(e); seen.add(e.idx); }
  return out;
}

/** One row a place: the same place found by two engines (an open-time
 *  idea and a scenic detour) or in two lists shows once, first list wins. */
// eslint-disable-next-line react-refresh/only-export-components -- a pure helper, tested on its own
export function uniqueRows(lists) {
  const seen = new Set();
  return lists.map((list) => list.filter((e) => {
    if (seen.has(e.idx)) return false;
    seen.add(e.idx);
    return true;
  }));
}

/** The sentence a card gets to say what a place is. The catalogue description
 *  when there is one, trimmed on a word boundary; otherwise the honest short
 *  version, which is its kind and whether it is one of the town's best. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function placeBlurb(item, t) {
  const desc = (item.desc || '').trim();
  if (desc) {
    // "Church in Austria" is technically a description and tells a traveller
    // nothing. When the catalogue line is that thin, say what else is known.
    if (desc.length < 45) {
      const label = poiRating(item).label;
      const extra = label === 'must_see'
        ? t('dayws.blurbAddMust')
        : label === 'recommended' ? t('dayws.blurbAddTop') : '';
      const stopped = /[.!?]$/.test(desc) ? desc : `${desc}.`;
      return extra ? `${stopped} ${extra}` : stopped;
    }
    if (desc.length <= 150) return desc;
    const cut = desc.slice(0, 150);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    if (end > 80) return cut.slice(0, end + 1);
    const space = cut.lastIndexOf(' ');
    return `${cut.slice(0, space > 0 ? space : 150).replace(/[,;:]$/, '')}...`;
  }
  // poiKind is capitalised for a badge ("Castle"); mid-sentence it is not.
  const kind = (poiKind(item) || 'place').toLowerCase();
  // The POI's label (Must-see, Recommended, Worth a look) from the wire,
  // through lib/rating.js; never a number (T763).
  const label = poiRating(item).label;
  if (label === 'must_see') return t('dayws.blurbMust', { kind });
  if (label === 'recommended') return t('dayws.blurbTop', { kind });
  return t('dayws.blurbPlain', { kind });
}

/** A browsable place: photo, what it is, why it is worth the walk, one add.
 *  Judgement plan B3: the picture's row has no info mark, so the place's
 *  page is a link under the row once the row is tapped (the same tap that
 *  shows it on the map), with the blurb it explains. */
function PlaceCard({ item, idx, added, focused, note, facts = null, km = null, onToggle, onFocus, t }) {
  const wiki = safeUrl(item.wiki);
  // The Fable judgement of the days (fix 5): one line as the picture's
  // "Bridge, free, 6 min walk": the kind, the price where the data has one,
  // and the walk from the day's last stop (or the km).
  const line = [poiKind(item), ...(facts ? facts(item, added) : [])].filter(Boolean).join(', ');
  return (
    <div className={`daya-card${added ? ' added' : ''}${focused ? ' focused' : ''}`} data-km={km != null ? km.toFixed(2) : undefined}>
      <button
        className="daya-card-main"
        onClick={() => onFocus(item, idx)}
        title={t('dayws.showOnMap')}
        aria-expanded={wiki ? focused : undefined}
      >
        <span className="daya-shot">
          <PoiThumb img={item.img} cat={poiMapCat(item)} Glyph={stopMarkFor(item)} name={item.name} />
        </span>
        <span className="daya-text">
          <span className="daya-name">
            {item.name}
            {poiRating(item).label === 'must_see' && (
              <span className="daya-must"><StarIcon size={9} /> {t('dayws.mustBadge')}</span>
            )}
          </span>
          <span className="daya-kind">
            {line}
            {item.custom && (
              <span className="day-badge-custom">
                {item.unmapped ? t('dayws.customApprox') : t('dayws.custom')}
              </span>
            )}
          </span>
          <span className="daya-blurb">{placeBlurb(item, t)}</span>
          {note && <span className="daya-note">{note}</span>}
        </span>
      </button>
      {focused && wiki && (
        <a className="daya-more" href={wiki} target="_blank" rel="noreferrer">
          <InfoIcon size={16} aria-hidden="true" />{t('dayws.readMore')}
        </a>
      )}
      <div className="daya-card-foot">
        <button
          className={`daya-add${added ? ' on' : ''}`}
          onClick={() => onToggle(idx)}
          aria-pressed={added}
          title={added ? t('dayws.removeFromDay') : t('dayws.addToDay')}
        >
          {added ? <CheckIcon size={20} /> : <PlusIcon size={20} />}
          <span className="sr-only">{added ? t('dayws.added') : t('dayws.add')}</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Add places: everything you could still add to today.
 *
 * T433: the "Ready-made" half ("Whole days for {city}, already in walking
 * order") is gone, at the owner's call: whole days are what Viantra's questions
 * and the builder make now. What stays is search anything (the catalogue is a
 * head start, not a gate: a place it has never heard of still becomes a stop),
 * then browse by pick. Tapping any card moves the map to it, so how far it sits from
 * today's route is a fact you can see rather than guess.
 */
export function DayAddPanel({
  city, deck, farDeck, assignedIdx, onToggle, onFocus, focusedIdx,
  query, onQuery, searchResults, onAddCustom, customBusy,
  suggestions = [], limited = false,
  pick, onPick,
  // Places from the traveller's own shortlist that are in reach of this
  // city, already resolved into the same {item, idx, km} deck shape as
  // everything else here (see DayPlannerTab's shortlistDeck).
  shortlist = [],
  // Nearby's start (addStopFilters.nearFrom) and the km between two points.
  near = null, distKm = null,
  // Fix 5: whether `near` is a stop on the day (a walk can be timed from it),
  // the day's own walk estimate for a km, and a place's ticket (lib/dayTickets.js).
  nearIsStop = false, walkMin = null, ticketOf = null,
}) {
  const { t, lang } = useI18n();
  const [moreOpen, setMoreOpen] = useState(() => MORE_PICKS.some((p) => p.key === pick));
  // mode (ready / custom) and pick live in the parent: switching to the plan
  // and back must not drop a traveller who was three filters deep in the
  // catalogue back onto the ready-made list.
  const setPick = onPick;
  const [shown, setShown] = useState(PAGE);

  // The suggestions block sits above the deck and is drawn FROM the deck, so
  // without this a place Viantra is actively recommending is also listed twice
  // on the same screen.
  const keptSugg = useKeptRows(suggestions, assignedIdx);
  const keptDeck = useKeptRows(deck, assignedIdx);
  // The shortlist leads, then the ideas; a place already shown above is not
  // shown again below (judgement plan B3: Trevi Fountain twice).
  const [shortRows, suggRows] = uniqueRows([shortlist, keptSugg]);
  const suggShown = pick === 'all' && suggRows.length > 0;
  const suggIdx = useMemo(() => new Set([...shortRows, ...(suggShown ? suggRows : [])].map((x) => x.idx)), [shortRows, suggRows, suggShown]);
  // T766: within each label the traveller's likes come first.
  const likes = useTaste()?.likes;
  const filtered = useMemo(() => orderByLikes(keptDeck.filter(({ item, idx }) => {
    if (suggIdx.has(idx)) return false;
    if (pick === 'all') return true;
    if (pick === 'top') return poiRating(item).tier >= 2;
    return poiCategory(item) === pick;
  }), likes), [keptDeck, pick, suggIdx, likes]);

  const nearRows = useMemo(
    () => (pick === 'nearby' && distKm ? nearbyRows([shortlist, keptDeck], near, distKm) : []),
    [pick, shortlist, keptDeck, near, distKm],
  );
  const kmText = (km) => t('dayws.nearKm', { km: km.toLocaleString(lang, { maximumFractionDigits: 1, minimumFractionDigits: km < 10 ? 1 : 0 }) });
  // What a row says after its kind. The km shows on Nearby (its order), and
  // in place of a walk too long to time; no price word when the data has none.
  // A place already on the day says no distance (it would be measured from itself).
  const factsFor = (withKm) => (item, added) => {
    const f = rowFacts(item, { from: near, fromStop: nearIsStop, distKm, walkMin, ticket: ticketOf ? ticketOf(item) : null });
    const price = f.price?.free ? t('dayws.rowFree')
      : f.price ? formatMoney(f.price.eur, { precision: Math.round(f.price.eur) === f.price.eur ? 'whole' : 'cents', locale: lang }) : null;
    const far = added ? null : f.walkMin != null ? t('day.minWalk', { min: f.walkMin })
      : f.km != null && (withKm || nearIsStop) ? kmText(f.km) : null;
    return [price, far];
  };
  const facts = factsFor(false);
  const nearFacts = factsFor(true);
  const pickChip = ({ key, labelKey }) => (
    <Chip key={key} selected={pick === key} data-pick={key} onClick={() => { setPick(key); setShown(PAGE); }}>{t(labelKey)}</Chip>
  );

  const listed = pick === 'saved' ? shortRows.length > 0
    : pick === 'nearby' ? nearRows.length > 0
      : shortRows.length > 0 || suggShown || filtered.length > 0 || (farDeck.length > 0 && pick !== 'active');
  const searching = query.trim().length >= 2;
  const exactHit = searchResults.some(({ item }) => item.name.trim().toLowerCase() === query.trim().toLowerCase());

  return (
    <div className="daya">
          {limited && <p className="daya-thin">{t('day.limitedData')}</p>}

          <div className="daya-search">
            <SearchIcon size={18} />
            <input
              type="text"
              value={query}
              onChange={(e) => { onQuery(e.target.value); setShown(PAGE); }}
              placeholder={t('dayws.searchPlaceholder', { city: city || '' })}
              aria-label={t('day.poiSearchAria')}
            />
            {query.trim().length > 0 && (
              <button className="daya-search-clear" onClick={() => onQuery('')} aria-label={t('day.clearSearch')}><CloseIcon size={16} /></button>
            )}
          </div>

          {searching ? (
            <>
              {searchResults.map(({ item, idx, note }) => (
                <PlaceCard
                  key={idx}
                  item={item}
                  idx={idx}
                  note={note}
                  facts={facts}
                  added={assignedIdx.includes(idx)}
                  focused={focusedIdx === idx}
                  onToggle={onToggle}
                  onFocus={onFocus}
                  t={t}
                />
              ))}
              {/* The catalogue is a head start, never a gate. */}
              {query.trim().length >= 3 && !exactHit && (
                <button className="daya-custom-add" onClick={() => onAddCustom(query)} disabled={customBusy} aria-busy={customBusy || undefined}>
                  {customBusy
                    ? <span className="state-pulse">{t('day.customAdding')}</span>
                    : <><PlusIcon size={13} /> {t('day.customAdd', { q: query.trim() })}</>}
                </button>
              )}
              {searchResults.length === 0 && (
                <p className="daya-empty">{t('day.poiSearchEmpty', { q: query.trim(), city: city || t('day.thisCity') })}</p>
              )}
            </>
          ) : (
            <>
              <div className="daya-picks" role="group" aria-label={t('dayws.picksAria')}>
                {PICKS.map(pickChip)}
                <Chip selected={moreOpen} aria-expanded={moreOpen} className="daya-pick-more" onClick={() => setMoreOpen((o) => !o)}>{t('dayws.pickMore')}</Chip>
                {moreOpen && MORE_PICKS.map(pickChip)}
              </div>

              {/* Saved: your saved places in reach of this town. */}
              {pick === 'saved' && (
                <div className="daya-sugg daya-shortlist" data-filter="saved">
                  {shortRows.map(({ item, idx, note }) => (
                    <PlaceCard key={`sv${idx}`} item={item} idx={idx} note={note} facts={facts} added={assignedIdx.includes(idx)}
                      focused={focusedIdx === idx} onToggle={onToggle} onFocus={onFocus} t={t} />
                  ))}
                  {shortRows.length === 0 && (
                    <div className="daya-empty empty-act">
                      <p>{t('dayws.savedNone', { city: city || t('day.thisCity') })}</p>
                      {/* Fix 6: the way on is a cream pill like the filters, not a white square. */}
                      <Chip className="daya-empty-go" onClick={() => { setPick('all'); setShown(PAGE); }}>{t('dayws.pickIdeas')}</Chip>
                    </div>
                  )}
                </div>
              )}

              {/* Nearby: closest to the day's last stop (the town centre on an empty day). */}
              {pick === 'nearby' && (
                <div className="daya-sugg" data-filter="nearby">
                  {nearRows.slice(0, shown).map(({ item, idx, km }) => (
                    <PlaceCard key={`nb${idx}`} item={item} idx={idx} km={km} facts={nearFacts} added={assignedIdx.includes(idx)}
                      focused={focusedIdx === idx} onToggle={onToggle} onFocus={onFocus} t={t} />
                  ))}
                  {nearRows.length === 0 && <p className="daya-empty">{t('dayws.pickNone', { city: city || t('day.thisCity') })}</p>}
                  {shown < nearRows.length && (
                    <Button variant="quiet" block className="daya-near-more" onClick={() => setShown((n) => n + PAGE)}>
                      {t('dayws.showMore', { n: Math.min(PAGE, nearRows.length - shown) })}
                    </Button>
                  )}
                </div>
              )}

              {pick !== 'saved' && pick !== 'nearby' && (<>
              {/* ── Your shortlist: the things you already starred that are
                  close enough to walk to from here. Above the app's own
                  suggestions, because your own wishes outrank them. ── */}
              {shortRows.length > 0 && (
                <div className="daya-sugg daya-shortlist">
                  <div className="daya-sugg-title">
                    <StarIcon size={11} /> {t('fav.shortlistTitle')}
                  </div>
                  {shortRows.map(({ item, idx, note }) => (
                    <PlaceCard
                      key={`sl${idx}`}
                      item={item}
                      idx={idx}
                      note={note}
                      facts={facts}
                      added={assignedIdx.includes(idx)}
                      focused={focusedIdx === idx}
                      onToggle={onToggle}
                      onFocus={onFocus}
                      t={t}
                    />
                  ))}
                </div>
              )}

              {suggShown && (
                <div className="daya-sugg">
                  <div className="daya-sugg-title"><ClockIcon size={11} /> {t('dayws.suggTitle')}</div>
                  {suggRows.map(({ item, idx, note }) => {
                    const on = assignedIdx.includes(idx);
                    // The added state rides on a data attribute and words read
                    // out, so the row's class list stays as the route sheets know it.
                    return (
                      <button key={`s${idx}`} className="daya-sugg-row" onClick={() => onToggle(idx)}>
                        <span className="daya-shot" aria-hidden="true"><PoiThumb img={item.img} cat={poiMapCat(item)} Glyph={stopMarkFor(item)} name="" /></span>
                        <span className="daya-sugg-text">
                          <b>{item.name}</b>
                          <small>{note}</small>
                        </span>
                        <span className="daya-sugg-add" data-on={on || undefined}>{on ? <CheckIcon size={20} /> : <PlusIcon size={20} />}</span>
                        <span className="sr-only">{on ? t('dayws.added') : t('dayws.add')}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {filtered.slice(0, shown).map(({ item, idx }) => (
                <PlaceCard
                  key={idx}
                  item={item}
                  idx={idx}
                  facts={facts}
                  added={assignedIdx.includes(idx)}
                  focused={focusedIdx === idx}
                  onToggle={onToggle}
                  onFocus={onFocus}
                  t={t}
                />
              ))}
              {filtered.length === 0 && (
                <div className="daya-empty empty-act">
                  <p>{t('dayws.pickNone', { city: city || t('day.thisCity') })}</p>
                  {pick !== 'all' && (
                    <button type="button" className="cov-empty-btn" onClick={() => { setPick('all'); setShown(PAGE); }}>
                      {t('empty.showAll')}
                    </button>
                  )}
                </div>
              )}
              {shown < filtered.length && (
                <button className="daya-more-btn" onClick={() => setShown((n) => n + PAGE)}>
                  {t('dayws.showMore', { n: Math.min(PAGE, filtered.length - shown) })}
                </button>
              )}

              {/* Too far to walk to, too good to leave unmentioned. */}
              {farDeck.length > 0 && pick !== 'active' && (
                <div className="daya-far">
                  <div className="daya-far-title">
                    <MountainIcon size={11} /> {t('day.worthDetour')}
                  </div>
                  {farDeck.slice(0, 4).map(({ item, idx, km }) => (
                    <PlaceCard
                      key={`f${idx}`}
                      item={item}
                      idx={idx}
                      note={t('day.kmFromDayTrip', { km: Math.round(km), city: city || 'town' })}
                      added={assignedIdx.includes(idx)}
                      focused={focusedIdx === idx}
                      onToggle={onToggle}
                      onFocus={onFocus}
                      t={t}
                    />
                  ))}
                </div>
              )}
              </>)}

              {/* Fix 6: the tip speaks of a card, so it shows only when one is listed. */}
              {listed && (
                <p className="daya-tip">
                  <MapPinIcon size={11} /> {t('dayws.mapTip')}
                </p>
              )}
            </>
          )}
    </div>
  );
}

/**
 * RegionPage: one region's record, full screen. The browsing unit between
 * "beach" and "country": a coastal stretch, a mountain range, or a NUTS2
 * region, composed from /region/{ID}.json exactly as the export wrote it.
 *
 * It opens in the one frame every page has (frame/PlaceFrame.jsx, K1): the
 * photos of its best members, the name, what kind of region it is and where,
 * its facts, the tabs, and at the foot the day in the nearest priced town
 * with "Plan a trip". Overview: the best months, one rail per layer, the
 * weeks through it, the unscored items and the regions next door. Places:
 * the towns here.
 *
 *   editorial   seed picks a person vouched for, pinned first in their rail
 *   rated       published rows, ranked; each carries its own score
 *   listed      rows that exist but are not scored: the same compact row as
 *               every other list, with a "Not scored yet" status chip where
 *               the Score would sit (T498: the dashed border was a second
 *               card style and is gone)
 *   neighbours  "nothing here? try next door", straight from the wire
 *
 * The region file carries no towns, no climate and no price, so those come
 * from the catalogue rows Explore holds (`rows`, usePlaceRows), joined by
 * distance in lib/regions.js. A thin region shows a shorter page: every
 * block below the head is left out when it has nothing, never drawn empty.
 *
 * Opening a card hands over to the layer's own page through the same
 * onOpenFeature callback DestinationPage uses, so a beach opened from the
 * Costa de la Luz page is the same beach page as everywhere else.
 *
 * Escape closes. Bound in the capture phase with stopPropagation, per the
 * escape-stack lesson: this page can sit over other overlays and the
 * topmost layer must eat the key.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { localTownName } from '../lib/townNames.js';
import {
  loadRegion, loadRegionIndex, regionName, regionShareUrl,
  regionCentre, townsNear, nearestPriced, bestMonthsOf,
} from '../lib/regions.js';
import { nearestRegions } from '../lib/coverageEmpty.js';
import { useI18n } from '../i18n/index.jsx';
import { ErrorBlock } from '../components/StateBlocks.jsx';
import { Button, Card, Chip, Money } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { ScoreChip } from '../components/RatingBadge.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { isNational } from '../components/CostSummary.jsx';
import { okPhoto } from '../lib/photoVeto.js';
import { countryName } from '../lib/countryName.js';
import { Strip } from './SectionOpening.jsx';
import { DayPrice, SaveButton } from './ExploreCards.jsx';
import { fmtMonthRanges } from './ClimateStrip.jsx';
import { WeeksRow } from './TripStylesRow.jsx';
import { useDayView } from '../hooks/useDayView.js';
import { toIso2 } from '../lib/iso3.js';
import { topFacts } from '../lib/placeFrameFacts.js';
import { openStyleSheet } from './styles/styleSheetStore.js';
import { FrameCard, PlaceFrame } from './frame/PlaceFrame.jsx';

const KIND_KEY = {
  coast: 'region.kind.coast',
  range: 'region.kind.range',
  nuts2: 'region.kind.nuts2',
};

// Every layer the region wire can put on a card has to appear here, or the
// card renders and does nothing when it is clicked. Cycling is the largest
// contributor of listed rows on these pages and was missing from this table,
// so every one of those cards was inert.
const LAYER_TO_FEATURE = {
  beach: 'beaches',
  cycling: 'cycling',
  lake: 'lakes',
  mountain: 'mountains',
  trail: 'trails',
};

// One rail per layer, in this order, titled with the category's own name.
const LAYER_RAILS = [
  ['beach', 'places.catBeaches'],
  ['trail', 'places.catTrails'],
  ['lake', 'places.catLakes'],
  ['mountain', 'places.catMountains'],
  ['cycling', 'places.catCycling'],
];

const PEAK_NAME = 12;   // a summit's name that fits a fact's tile
const PHOTOS_MAX = 7;
const RAIL_MAX = 12;
const TOWN_KM = 25;
const PRICE_KM = 40;
const WEEKS_KM = 60;

function firstImage(card) {
  // Two shapes reach a card: beaches, lakes and mountains ship `images[]`
  // of objects, trails ship a single `img` that is ALSO an object. Reading
  // `img` as a string dropped every trail photograph on the page while the
  // wire carried it, so both shapes are unwrapped here.
  return (card.images && card.images[0]) || card.img || null;
}

function cardImage(card) {
  const first = firstImage(card);
  const url = typeof first === 'string' ? first : first && first.u;
  return typeof url === 'string' && url.startsWith('https://') ? okPhoto(url) : null;
}

function cardScore(card) {
  return typeof card.score === 'number' ? card.score
    : typeof card.rating === 'number' ? card.rating : null;
}

/** A rated or editorial item as a rail tile: 4:3 photo, name, where, Score. */
function RegionTile({ card, onOpen }) {
  const score = cardScore(card);
  return (
    <Card
      layout="tile"
      className="rgnp-card rgnp-tile"
      media={(
        <HeroImage url={cardImage(card)} city={card.name} iso2={card.cc || card.country}
          className="rgnp-media-img" maxWidth={960} sizes="(max-width: 768px) 78vw, 280px" ratio={[4, 3]} />
      )}
      title={card.name}
      onOpen={() => onOpen(card)}
      meta={card.region || card.range || null}
      rating={score != null ? <ScoreChip rating={{ score }} size="sm" /> : null}
    />
  );
}

/** An unscored item: the compact row every list uses, a status chip for the Score. */
function ListedRow({ card, t, onOpen }) {
  return (
    <Card
      layout="row"
      className="rgnp-card rgnp-row"
      media={(
        <HeroImage url={cardImage(card)} city={card.name} iso2={card.cc || card.country}
          className="rgnp-media-img" maxWidth={160} sizes="72px" ratio={[1, 1]} />
      )}
      title={card.name}
      onOpen={() => onOpen(card)}
      meta={card.region || card.range || null}
      rating={<Chip kind="status" tone="neutral">{t('region.listedChip')}</Chip>}
    />
  );
}

/** A catalogue town as a compact row: photo, name, Score, the day price. */
function TownRow({ p, onSelect, fav, onToggleFav, t }) {
  return (
    <Card
      layout="row"
      className="rgnp-row"
      media={(
        <HeroImage url={p.image} city={p.city} iso2={p.iso2}
          className="rgnp-media-img" maxWidth={160} sizes="72px" ratio={[1, 1]} />
      )}
      title={localTownName(p.id, p.city, t.lang)}
      href={`#dest=${encodeURIComponent(p.id)}`}
      onOpen={(e) => {
        // A real link: a plain click opens the place here, a modifier click
        // lets the browser open it in a new tab.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onSelect(p.id);
      }}
      price={<DayPrice cost={p.cost} t={t} />}
      rating={<ScoreChip rating={p.rating} size="sm" />}
      actions={onToggleFav ? (
        <SaveButton fav={fav} onToggle={() => onToggleFav(p.id)} t={t} name={localTownName(p.id, p.city, t.lang)} />
      ) : null}
    />
  );
}

export function RegionPage({
  id, fav = false, onFav = null, onClose, onOpenFeature, onOpenRegion, backLabel = '',
  rows = [], onSelectDest = null, onPlanTrip = null, onOpenJourney = null,
  onSeeAllLayer = null, favorites = null, onToggleFav = null,
}) {
  const { t, lang } = useI18n();
  const view = useDayView();   // T694: per person or the group's total
  const [data, setData] = useState(undefined);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [copied, setCopied] = useState(false);
  // A stale id (T367, docs/ONBOARDING_AND_EMPTY_STATES.md row 30): the three
  // regions whose ids it shares the most of, read from the index only when
  // the region itself is not found.
  const [nearIds, setNearIds] = useState([]);
  useEffect(() => {
    if (data !== null) { setNearIds([]); return undefined; }
    let on = true;
    loadRegionIndex().then((ix) => { if (on) setNearIds(nearestRegions(ix?.regions, id)); })
      .catch(() => { if (on) setNearIds([]); });
    return () => { on = false; };
  }, [data, id]);

  // One fetch. Neighbours arrive named inside the region file, so opening
  // a page never pulls the whole region index for six button labels.
  //
  // Three outcomes, not two: loadRegion resolves the region, resolves null
  // when the id is not in the catalogue, and rejects when the request itself
  // failed. Folding the third into the second told the traveller their link
  // was stale when the truth was that the network dropped.
  useEffect(() => {
    let on = true;
    setData(undefined);
    setFailed(false);
    loadRegion(id).then(
      (d) => { if (on) setData(d); },
      () => { if (on) setFailed(true); },
    );
    return () => { on = false; };
  }, [id, tries]);

  // Everything the page borrows from the catalogue, derived once per region.
  const region = data?.region || null;
  // The ranges carry a three letter code (CHE); the app speaks two.
  const iso2 = toIso2(region?.country);
  const derived = useMemo(() => {
    if (!data?.region) return null;
    const all = [...(data.editorial || []), ...(data.rated || []), ...(data.listed || [])];
    const centre = regionCentre(all);
    const towns = townsNear(rows, all, iso2, TOWN_KM);
    const priced = nearestPriced(rows, centre, iso2, PRICE_KM);
    const months = bestMonthsOf(towns);
    // One rail per layer: editorial picks pinned first, then the rated
    // best first. A card in both lists appears once.
    const rails = LAYER_RAILS.map(([layer, key]) => {
      const seen = new Set();
      const pinned = (data.editorial || []).filter((c) => c.layer === layer);
      const ranked = (data.rated || []).filter((c) => c.layer === layer)
        .sort((a, b) => (cardScore(b) ?? -1) - (cardScore(a) ?? -1));
      const cards = [...pinned, ...ranked].filter((c) => {
        const k = `${c.layer}:${c.id}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      return { layer, key, cards };
    }).filter((r) => r.cards.length > 0);
    // The page's photographs: its best members' own, with their credit. What
    // the region is comes first (a range its summits, a coast its beaches);
    // a walk's or a ride's picture is of the way, so it follows.
    const own = { range: 'mountain', coast: 'beach' }[data.region.kind];
    const turn = (c) => (c.layer === own ? 0 : c.layer === 'trail' || c.layer === 'cycling' ? 2 : 1);
    const cards = rails.flatMap((r) => r.cards)
      .sort((a, b) => turn(a) - turn(b) || (cardScore(b) ?? -1) - (cardScore(a) ?? -1));
    const seenUrl = new Set();
    const photos = [];
    for (const c of [...(data.editorial || []), ...cards]) {
      const url = cardImage(c);
      if (!url || seenUrl.has(url)) continue;
      seenUrl.add(url);
      const meta = firstImage(c);
      photos.push({
        url, caption: c.name, author: meta.by || '', licence: meta.lic || '',
        page: String(meta.page || '').startsWith('https://') ? meta.page : '',
      });
      if (photos.length === PHOTOS_MAX) break;
    }
    return { centre, towns, priced, months, rails, photos };
  }, [data, rows, iso2]);

  const open = (card) => {
    const feature = LAYER_TO_FEATURE[card.layer];
    if (feature && onOpenFeature) {
      // The region's name rides along, so the page it opens names this
      // region in its back control (T504, row T498-c).
      onOpenFeature(feature, { id: card.id, cc: card.cc || card.country }, regionName(region?.name) || null);
    }
  };

  // writeText REJECTS rather than throws, so a synchronous try/catch around it
  // never fires: the button said "Link copied" on a permission denial and the
  // rejection went unhandled. Await it, and only then claim the copy happened.
  const share = async () => {
    try {
      await navigator.clipboard.writeText(regionShareUrl(id));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard refused; the button just stays */ }
  };


  const frame = {
    className: 'rgnp',
    subject: { kind: 'region', id, name: regionName(region?.name), photo: '', cc: iso2 || '' },
    claimKey: `region:${id}`,
    onBack: onClose,
    backLabel: backLabel || t('glyph.back'),
  };

  if (data === null || failed || data === undefined || !region || !derived) {
    // Three states without a record. Still fetching holds the tabs' place; a
    // dropped request offers another try; an id that resolves to no file at
    // all (a stale link, or a region that left the spine) says so and shows
    // the nearest ones.
    const wait = data === undefined && !failed;
    const missing = !wait && !failed;
    const body = failed
      ? <ErrorBlock message={t('layer.loadFailed')} onRetry={() => setTries((n) => n + 1)} retryLabel={t('layer.retry')} />
      : missing && nearIds.length > 0 && (
        <div className="cov-empty" data-testid="region-nearest">
          <p className="cov-empty-head">{t('region.nearestHead')}</p>
          <ul className="cov-near">
            {nearIds.map((r) => (
              <li key={r.id}>
                <Pressable className="cov-near-row" onClick={() => onOpenRegion?.(r.id)}>
                  <span className="cov-near-name">{regionName(r.name)}</span>
                  <span className="cov-near-meta"><span className="mono">{r.id}</span></span>
                </Pressable>
              </li>
            ))}
          </ul>
        </div>
      );
    return (
      <PlaceFrame
        {...frame}
        className="rgnp is-bare"
        resetKey={`${id}:${wait ? 'wait' : missing ? 'missing' : 'failed'}`}
        name={wait ? t('region.loading') : missing ? t('region.notFound') : t('region.kind.nuts2')}
        line={missing ? t('region.notFoundHint') : ''}
        loading={wait}
        tabs={[{ key: 'overview', label: t('xp.tab.overview'), node: body }]}
      />
    );
  }

  const { centre, towns, priced, months, rails, photos } = derived;
  const name = regionName(region.name);

  // The highest scored summit here, under its own name: a figure that stays
  // true whatever else the range holds.
  const top = (data.rated || []).filter((c) => c.layer === 'mountain')
    .map((c) => ({ name: c.name, m: (c.why || []).find((w) => w.k === 'height')?.m }))
    .filter((c) => c.m > 0 && c.name?.length <= PEAK_NAME)
    .sort((a, b) => b.m - a.m)[0];
  const facts = topFacts([
    top && { key: 'top', icon: 'mountain', value: `${Math.round(top.m).toLocaleString(lang)} m`, label: top.name },
    months.length > 0 && { key: 'best', icon: 'calendar', value: fmtMonthRanges(months, t), label: t('xp.f.best') },
  ]);

  const town = priced ? localTownName(priced.id, priced.city, lang) : '';
  const price = priced ? {
    value: <Money value={view.day(priced.cost.dayEur)} est={isNational(priced.cost)} />,
    unit: view.total ? `${view.unit}, ${town}` : t('xp.perDayIn', { city: town }),
    label: t('item.dayIn', { city: town }).replace(/:$/, ''),
    onClick: () => openStyleSheet({ dest: priced.id }),
  } : null;
  const plan = onPlanTrip && iso2 ? { label: t('xp.plan'), onClick: () => onPlanTrip(iso2, priced?.id || null) } : null;

  const tabs = [
    {
      key: 'overview',
      label: t('xp.tab.overview'),
      node: (
        <div className="xp-stack">
          {rails.map(({ layer, key, cards }) => {
            const feature = LAYER_TO_FEATURE[layer];
            const more = onSeeAllLayer && iso2 && feature ? () => onSeeAllLayer(feature, iso2) : null;
            return (
              <Strip key={layer} id={`rgnp-rail-${layer}`} title={t(key)} onSeeAll={more} t={t} className="rgnp-rail">
                {cards.slice(0, RAIL_MAX).map((card) => (
                  <li key={`${card.layer}-${card.id}`} className="dtab-item">
                    <RegionTile card={card} onOpen={open} />
                  </li>
                ))}
              </Strip>
            );
          })}

          {onOpenJourney && centre && (
            <WeeksRow t={t} lang={lang} id="rgnp-weeks" title={t('region.weeksHead')}
              country={iso2} near={{ lat: centre.lat, lon: centre.lon, km: WEEKS_KM }}
              onOpen={(card) => onOpenJourney(card, name)} />
          )}

          {data.listed?.length > 0 && (
            <section className="rgnp-sect" aria-labelledby="rgnp-listed">
              <h2 className="rgnp-sect-head" id="rgnp-listed">{t('region.listedHead')}</h2>
              <ul className="rgnp-list">
                {data.listed.map((card) => (
                  <li key={`l-${card.layer}-${card.id}`}>
                    <ListedRow card={card} t={t} onOpen={open} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.neighbours?.length > 0 && (
            <section className="rgnp-sect" aria-labelledby="rgnp-neigh">
              <h2 className="rgnp-sect-head" id="rgnp-neigh">{t('region.neighboursHead')}</h2>
              <div className="rgnp-neigh">
                {data.neighbours.map((n) => (
                  <Button key={n.id} variant="secondary" size="sm" onClick={() => onOpenRegion?.(n.id)}>
                    {regionName(n.name)}
                  </Button>
                ))}
              </div>
            </section>
          )}
        </div>
      ),
    },
    {
      key: 'towns',
      label: t('xp.tab.towns'),
      node: towns.length > 0 && onSelectDest && (
        <section className="rgnp-sect" aria-labelledby="rgnp-towns">
          <h2 className="sr-only" id="rgnp-towns">{t('region.townsHead')}</h2>
          <ul className="rgnp-list">
            {towns.map((p) => (
              <li key={p.id}>
                <TownRow p={p} onSelect={onSelectDest} t={t}
                  fav={favorites ? favorites.has(p.id) : false}
                  onToggleFav={onToggleFav} />
              </li>
            ))}
          </ul>
        </section>
      ),
    },
  ];

  return (
    <PlaceFrame
      {...frame}
      subject={{ ...frame.subject, photo: photos[0]?.url || '' }}
      photos={photos}
      photoFallback={{ city: name, iso2 }}
      resetKey={id}
      name={name}
      iso2={iso2}
      where={[t(KIND_KEY[region.kind] || 'region.kind.nuts2'), iso2 ? countryName(iso2, iso2) : ''].filter(Boolean).join(', ')}
      facts={facts}
      tabs={tabs}
      foot={{ price, go: plan }}
      aside={(price || plan) && <FrameCard price={price} go={plan} />}
      fav={fav}
      onFav={onFav}
      onShare={share}
      shareLabel={t('region.share')}
      copied={copied}
      copiedLabel={t('region.shareDone')}
    />
  );
}

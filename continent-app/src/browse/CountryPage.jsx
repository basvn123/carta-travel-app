import React from 'react';
import { byRating } from '../lib/rating.js';
import { CountryFlag } from '../components/CountryFlag.jsx';
import { ChevronRightIcon } from '../components/Icons.jsx';
import { kindOf } from '../lib/taxonomy.js';
import { fmtMonthRanges } from './ClimateStrip.jsx';
import { useI18n } from '../i18n/index.jsx';
import { Button, Money } from '../components/ui/index.js';
import { PlaceTile } from './ExploreCards.jsx';
import { Strip } from './SectionOpening.jsx';
import { countryPhotos, countryKnownKey } from '../lib/countryGallery.js';
import { countryName as localCountryName } from '../lib/countryName.js';
import { isNational } from '../components/CostSummary.jsx';
import { MonthStrip } from '../components/MonthStrip.jsx';
import { DayPriceDot } from '../components/DayPriceDot.jsx';
import { WeeksRow } from './TripStylesRow.jsx';
import { EXPLORE_TILES } from './ExploreCategories.jsx';
import { loadRegionIndex, regionName, regionsForCountry } from '../lib/regions.js';
import { entryRowsFor, loadEntryRules } from '../lib/entryRules.js';
import { topFacts } from '../lib/placeFrameFacts.js';
import { countryHash } from '../lib/urlState.js';
import { countryBest } from '../lib/countryMonths.js';
import { useDayView } from '../hooks/useDayView.js';
import { openStyleSheet } from './styles/styleSheetStore.js';
import { CountryEntry } from './CountryEntry.jsx';
import { FrameCard, PlaceFrame } from './frame/PlaceFrame.jsx';

/**
 * A country as a destination of its own (PLAN.md C9; T450 on the kit; T498
 * a real page, roadmap 1.3b section D).
 *
 * It opens in the one frame every page has (frame/PlaceFrame.jsx, K1): the
 * photographs the country is known for to the top, its name, the one line of
 * what it is known for, what decides a trip in a row of facts, the tabs, and
 * at the foot the typical day a person at the traveller's Lifestyle with the
 * page's one primary. Its own address (#country=IT), hoisted over every view,
 * so Explore, an outdoor layer, the planner's brief and a shared link open
 * the same page.
 *
 * Overview: the best months, how you get around, its best places and its
 * weeks. Places: its cities, and every place it has. Outdoors: the doors to
 * its layers and to its coasts and ranges. Practical: "Check before you go",
 * what each traveller group needs to enter, with the official page and the
 * date checked (T1199).
 *
 * Every section renders only when it has content: a thin country shows a
 * shorter page, never an empty row.
 */

function median(xs) {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
}

function Rail({ id, title, rows, onSelect, favorites, onToggleFav, t }) {
  if (!rows.length) return null;
  return (
    <Strip id={id} title={title} t={t} className="cpg-rail">
      {rows.map((p) => (
        <li key={p.id} className="dtab-item">
          <PlaceTile p={p} onSelect={onSelect} t={t}
            fav={favorites ? favorites.has(p.id) : false}
            onToggleFav={onToggleFav} />
        </li>
      ))}
    </Strip>
  );
}

const OUTDOOR = EXPLORE_TILES.filter((x) => x.key !== 'places');

export function CountryPage({
  iso2, rows = [], backLabel = '', onClose, onSelect, favorites = null, onToggleFav = null,
  onShowAll = null, onOpenLayer = null, onOpenRegion = null, onPlanTrip = null,
  onOpenJourney = null, onSeeAllWeeks = null,
}) {
  const { t, lang } = useI18n();
  const view = useDayView();   // T694: per person or the group's total
  const mine = React.useMemo(
    () => rows.filter((p) => p.iso2 === iso2)
      .sort(byRating),
    [rows, iso2],
  );
  const country = localCountryName(iso2, mine[0]?.country || iso2);
  const knownKey = countryKnownKey(iso2);
  const photos = countryPhotos(iso2);

  // The coasts and ranges this country holds, fullest first (lib/regions.js).
  const [regions, setRegions] = React.useState([]);
  React.useEffect(() => {
    let live = true;
    setRegions([]);
    loadRegionIndex()
      .then((ix) => { if (live) setRegions(regionsForCountry(ix, iso2, { limit: 10 })); })
      .catch(() => { if (live) setRegions([]); });
    return () => { live = false; };
  }, [iso2]);

  // The practical tab only stands when the rules file holds this country.
  const [entry, setEntry] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    setEntry(false);
    loadEntryRules().then((doc) => { if (live) setEntry(Boolean(entryRowsFor(doc, iso2))); }, () => {});
    return () => { live = false; };
  }, [iso2]);

  const [copied, setCopied] = React.useState(false);
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${countryHash(iso2)}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard refused; the button just stays */ }
  };

  const badged = mine.filter((p) => p.country_badge)
    .sort((a, b) => (a.country_rank ?? 99) - (b.country_rank ?? 99));
  // A place shows once on the page (T451): the best-of rail first, the
  // cities after it without the places it already holds.
  const inBest = new Set(badged.map((p) => p.id));
  const cities = mine.filter((p) => !inBest.has(p.id) && ['metro', 'city'].includes(kindOf(p))).slice(0, 12);

  const dayCosts = mine.map((p) => p.cost).filter((c) => c && c.dayEur != null && !c.stayGuess);
  const day = median(dayCosts.map((c) => c.dayEur));
  // The figure is an estimate when most of the places it is drawn from are.
  const dayEst = dayCosts.length > 0 && dayCosts.filter((c) => isNational(c)).length * 2 >= dayCosts.length;
  // E5: the months the compare sheet and Help me choose name; the votes answer without it.
  const scoredMonths = React.useMemo(() => countryBest(mine), [mine]);
  const monthVotes = new Array(13).fill(0);
  for (const p of mine) for (const m of p.climate?.best || []) monthVotes[m]++;
  const peak = Math.max(...monthVotes);
  const goodMonths = scoredMonths || (peak
    ? monthVotes.map((v, m) => (m > 0 && v >= peak * 0.6 ? m : null)).filter(Boolean)
    : []);
  const carShare = mine.length
    ? mine.filter((p) => p.local_transport?.car_needed).length / mine.length
    : 0;
  const carKey = carShare > 0.6 ? 'cpage.carMost'
    : carShare > 0.3 ? 'cpage.carSome' : 'cpage.carFew';

  const facts = topFacts([
    goodMonths.length > 0 && { key: 'best', icon: 'calendar', value: fmtMonthRanges(goodMonths, t), label: t('xp.f.best') },
    mine.length > 0 && { key: 'places', icon: 'pin', value: mine.length.toLocaleString(lang), label: t('xp.f.places') },
    mine.length > 0 && carKey === 'cpage.carFew' && { key: 'nocar', icon: 'bus', value: t('xp.f.noCar'), label: t('xp.f.doable') },
  ]);
  const price = day == null ? null : {
    value: <Money value={view.day(day)} est={dayEst} />,
    label: t('cpage.kDay'),
    onClick: () => openStyleSheet(),
  };
  const plan = onPlanTrip ? { label: t('xp.plan'), onClick: () => onPlanTrip(iso2) } : null;
  const every = onShowAll && mine.length > 0 ? (
    <Button variant="quiet" className="cpg-every" iconEnd={<ChevronRightIcon size={16} />} onClick={() => onShowAll(iso2)}>
      {t('cpage.showAll', { country })}
    </Button>
  ) : null;

  const tabs = [
    {
      key: 'overview',
      node: (
        <div className="xp-stack">
          {mine.length > 0 && (
            <dl className="rgnp-facts">
              {goodMonths.length > 0 && (
                <div className="rgnp-fact">
                  <dt>{t('cpage.kWhen')}</dt>
                  <dd>
                    {fmtMonthRanges(goodMonths, t)}
                    <MonthStrip good={goodMonths} className="cpg-months" />
                  </dd>
                </div>
              )}
              <div className="rgnp-fact">
                <dt>{t('cpage.kCar')}</dt>
                <dd className="cpg-fact-text">{t(carKey)}</dd>
              </div>
              {day != null && (
                <div className="rgnp-fact">
                  <dt>{t('cpage.kDay')}<DayPriceDot /></dt>
                  <dd><Money value={view.day(day)} est={dayEst} /> <span className="rgnp-unit">{view.unit}</span></dd>
                </div>
              )}
            </dl>
          )}
          <Rail id={`cpg-best-${iso2}`} title={t('cpage.best', { country })} rows={badged}
            onSelect={onSelect} favorites={favorites} onToggleFav={onToggleFav} t={t} />
          {onOpenJourney && (
            <WeeksRow t={t} lang={lang} id={`cpg-weeks-${iso2}`} title={t('cpage.weeks', { country })}
              country={iso2} onOpen={onOpenJourney}
              onSeeAll={onSeeAllWeeks ? () => onSeeAllWeeks(iso2) : null} />
          )}
        </div>
      ),
    },
    {
      key: 'towns',
      node: (cities.length > 0 || every) && (
        <div className="xp-stack">
          <Rail id={`cpg-cities-${iso2}`} title={t('cpage.cities')} rows={cities}
            onSelect={onSelect} favorites={favorites} onToggleFav={onToggleFav} t={t} />
          {every}
        </div>
      ),
    },
    {
      key: 'outdoors',
      node: (onOpenLayer || (onOpenRegion && regions.length > 0)) && (
        <div className="xp-stack">
          {onOpenLayer && (
            <section className="rgnp-sect cpg-door-row" aria-labelledby={`cpg-out-${iso2}`}>
              <h2 className="rgnp-sect-head" id={`cpg-out-${iso2}`}>{t('cpage.outdoorsHead', { country })}</h2>
              <div className="rgnp-neigh">
                {OUTDOOR.map(({ key, labelKey, Icon }) => (
                  <Button key={key} variant="secondary" size="sm" iconStart={<Icon size={16} />}
                    onClick={() => onOpenLayer(key, iso2)}>
                    {t(labelKey)}
                  </Button>
                ))}
              </div>
            </section>
          )}
          {onOpenRegion && regions.length > 0 && (
            <section className="rgnp-sect cpg-door-row" aria-labelledby={`cpg-reg-${iso2}`}>
              <h2 className="rgnp-sect-head" id={`cpg-reg-${iso2}`}>{t('cpage.regionsHead')}</h2>
              <div className="rgnp-neigh">
                {regions.map((r) => (
                  <Button key={r.id} variant="secondary" size="sm" onClick={() => onOpenRegion(r.id)}>
                    {regionName(r.name)}
                  </Button>
                ))}
              </div>
            </section>
          )}
        </div>
      ),
    },
    { key: 'practical', node: entry && <CountryEntry iso2={iso2} country={country} t={t} /> },
  ].map((x) => ({ ...x, label: t(`xp.tab.${x.key}`) }));

  return (
    <PlaceFrame
      className="rgnp cpg-page"
      subject={{ kind: 'country', id: iso2, name: country, photo: photos[0]?.u || '', cc: iso2 }}
      photos={photos.map((x) => ({ url: x.u, caption: x.place, author: x.author, licence: x.licence, page: x.page }))}
      photoFallback={{ city: country, iso2 }}
      claimKey={`country:${iso2}`}
      resetKey={iso2}
      title={<>{country} <span className="xp-h1-flag"><CountryFlag country={iso2} size={18} /></span></>}
      name={country}
      line={knownKey ? t(knownKey) : ''}
      facts={facts}
      tabs={tabs}
      foot={{ price: price && { ...price, unit: view.total ? view.unit : t('cost.perDay') }, go: plan }}
      aside={(price || plan) && <FrameCard price={price && { ...price, unit: view.unit }} go={plan} after={every} />}
      onBack={onClose}
      backLabel={backLabel || t('cpage.back')}
      onShare={share}
      shareLabel={t('cpage.share')}
      copied={copied}
      copiedLabel={t('cpage.shareDone')}
    />
  );
}

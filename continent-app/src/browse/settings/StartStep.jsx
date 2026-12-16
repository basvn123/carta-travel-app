import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { geocodeAddress } from '../../lib/geocode.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { countryName } from '../../lib/countryName.js';
import { orderedCountries, townRows, searchStart } from './startModel.js';
import { gazetteerHits, mergeTownHits } from './startLocalNames.js';
import { loadTownsFor } from '../../lib/search/gazetteer.js';
import { useWhereabouts } from '../../lib/useWhereabouts.js';
import { whereDiffers } from '../../lib/whereabouts.js';
import '../../styles/96-plan-r1-flow.css';

/** The reader's own country from the browser's language ("nl-BE" is BE),
 *  for the top of the list before they have picked one. */
function browserCountry() {
  const tags = typeof navigator !== 'undefined' ? [...(navigator.languages || []), navigator.language] : [];
  for (const tag of tags) {
    const m = /-([A-Z]{2})$/i.exec(tag || '');
    if (m) return m[1].toUpperCase();
  }
  return '';
}

/** The ISO2 of the home airport's country, read off the catalogue (airports
 *  carry the country's name only). */
function originIso(data, code) {
  const name = data?.meta?.origins?.[code]?.country;
  if (!name) return '';
  for (const d of Object.values(data?.destinations || {})) if (d?.country === name && d.iso2) return d.iso2;
  return '';
}

// The countries drawn with the step; the rest follow a frame later (a phone
// sheet shows about eleven).
const FIRST_COUNTRIES = 16;

/**
 * Start (G12 Settings, APPROVED): "Use my current location" first, then a
 * search over the countries and the towns in Viantra's data, then every
 * country A to Z with its flag, the traveller's own on top. No airports
 * anywhere: the engine picks the airport that suits a flight, quietly.
 */
export function StartStep({ model, onChange, afterSearch = null, afterHere = null }) {
  const { t, lang } = useI18n();
  const { start, data } = model;
  const [query, setQuery] = React.useState('');
  const [locating, setLocating] = React.useState(false);
  const [locNote, setLocNote] = React.useState('');
  // K1 (reel tabs v2): Plan home's plate may already know where the
  // traveller is. When that is another place than the start, this step
  // offers both: "here" (the located town, picked with the point already
  // known, so the device is not asked twice) and the start as it stands.
  // The start still changes only on a tap, so a price never jumps by itself.
  const where = useWhereabouts();
  const startName = start.kind === 'country' ? countryName(start.country) : (start.place?.name || '');
  const away = start.kind !== 'here' && whereDiffers(where, startName);

  // The start's own country on top (flow-B M3): a country start, a town's
  // country, the home airport's country, and only then the browser's.
  const home = start.country || start.place?.iso2 || originIso(data, model.m?.origin) || browserCountry();
  // The list keeps the order it opened with, so a pick never moves the row
  // under the finger.
  const [homeAtOpen] = React.useState(home);
  const countries = React.useMemo(
    () => orderedCountries((iso) => countryName(iso), homeAtOpen, lang),
    [homeAtOpen, lang],
  );
  const typing = query.trim().length > 0;
  // G12, D10 (round 7): the towns are read only once the traveller types
  // (every place of the catalogue, 0.1 s at 4x CPU in the tap that opened
  // the step), and the country list draws its first rows with the step and
  // the rest a frame later, below the fold.
  const towns = React.useMemo(() => (typing ? townRows(data?.destinations) : []), [typing, data?.destinations]);
  // K1 Plan round 2 (bug 11): the gazetteer knows every town's local names,
  // so "Gent" finds Ghent and a row reads in the reader's language.
  const [gaz, setGaz] = React.useState({ q: '', rows: [] });
  React.useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return undefined;
    let live = true;
    const id = setTimeout(() => {
      loadTownsFor(q).then((all) => { if (live) setGaz({ q, rows: gazetteerHits(all, q, lang) }); }).catch(() => {});
    }, 150);
    return () => { live = false; clearTimeout(id); };
  }, [query, lang]);
  const hits = React.useMemo(() => {
    if (!typing) return null;
    const h = searchStart(query, countries, towns);
    return gaz.q === query.trim() ? { ...h, towns: mergeTownHits(h.towns, gaz.rows) } : h;
  }, [typing, query, countries, towns, gaz]);
  const [allCountries, setAllCountries] = React.useState(false);
  React.useEffect(() => {
    if (allCountries) return undefined;
    let timer = 0;
    const frame = requestAnimationFrame(() => { timer = setTimeout(() => setAllCountries(true), 0); });
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [allCountries]);

  const pickCountry = (iso2) => {
    setLocNote('');
    // A country with no town Viantra can start from says so, and the list stays.
    if (start.setCountry(iso2)) onChange();
    else setLocNote(t('settings.sheet.countryNone', { country: countryName(iso2) }));
  };
  const pickTown = (town) => { start.setPlace(town); setLocNote(''); onChange(); };

  // The words looked up anywhere in Europe (OpenStreetMap), on the press only.
  const [geo, setGeo] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const searchEurope = async () => {
    const words = query.trim();
    if (words.length < 3 || busy) return;
    setBusy(true);
    const found = await geocodeAddress(words, { limit: 6 }).catch(() => []);
    setGeo((found || []).map((r) => ({ name: r.locality || r.name, lat: r.lat, lon: r.lon, iso2: r.iso2 || null, country: r.country || '' })));
    setBusy(false);
  };

  const locate = () => {
    if (away && where.point) {
      setLocNote('');
      if (start.setHere(where.point)) onChange();
      else setLocNote(t('settings.sheet.hereFar'));
      return;
    }
    if (!navigator.geolocation) { setLocNote(t('settings.sheet.hereFailed')); return; }
    setLocating(true);
    setLocNote('');
    navigator.geolocation.getCurrentPosition((pos) => {
      const pt = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      setLocating(false);
      if (start.setHere(pt)) onChange();
      else setLocNote(t('settings.sheet.hereFar'));
    }, () => {
      setLocating(false);
      setLocNote(t('settings.sheet.hereFailed'));
    }, { timeout: 10000, maximumAge: 600000 });
  };

  const isCountryOn = (iso2) => start.kind === 'country' && start.country === iso2;
  const isTownOn = (town) => start.kind !== 'country' && start.place?.name === town.name
    && Math.abs((start.place?.lat ?? 99) - town.lat) < 0.3;

  const countryRow = (c) => {
    const on = isCountryOn(c.iso2);
    return (
      <li key={c.iso2}>
        <Pressable className={`set-pick${on ? ' is-on' : ''}`} aria-current={on ? 'true' : undefined}
          haptic={on ? null : 'tick'} onClick={() => pickCountry(c.iso2)}>
          <span className="set-pick-flag" aria-hidden="true"><CountryFlag country={c.iso2} size={22} /></span>
          <span className="set-pick-name">{c.name}</span>
          {on && <span className="set-pick-tick" aria-hidden="true"><HouseIcon.check size={14} /></span>}
        </Pressable>
      </li>
    );
  };
  const townRow = (town) => {
    const on = isTownOn(town);
    return (
      <li key={town.id || `geo:${town.name}:${town.lat}:${town.lon}`}>
        <Pressable className={`set-pick${on ? ' is-on' : ''}`} aria-current={on ? 'true' : undefined}
          haptic={on ? null : 'tick'} onClick={() => pickTown(town)}>
          <span className="set-pick-pin" aria-hidden="true"><HouseIcon.pin size={18} /></span>
          <span className="set-pick-name">
            {town.name}
            <span className="set-pick-sub">{town.iso2 ? countryName(town.iso2, town.country) : town.country}</span>
          </span>
          {on && <span className="set-pick-tick" aria-hidden="true"><HouseIcon.check size={14} /></span>}
        </Pressable>
      </li>
    );
  };

  const hereOn = start.kind === 'here';
  const words = query.trim();
  return (
    // K1 Plan round 1 (owner note 72 a, comp v2): the search as a sand pill
    // first, "Use my current location" as a tinted row with a pulsing dot,
    // the countries on one sand card with round flags. The same step is the
    // Plan flow's From question (setupScreens FromScreen): one value, one editor.
    <div className="set-step set-start">
      <div className="set-search">
        <HouseIcon.search size={20} className="set-search-ic" />
        <input
          className="set-search-input"
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setGeo(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && hits && !hits.countries.length && !hits.towns.length) { e.preventDefault(); searchEurope(); } }}
          placeholder={t('settings.sheet.searchStart')}
          aria-label={t('settings.sheet.searchStart')}
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>
      {/* K1 Plan round 2 (comp final-05): the flow's From shows the start as it stands right under the search. */}
      {afterSearch}

      <Pressable className={`set-here${hereOn ? ' is-on' : ''}`} aria-busy={locating || undefined}
        aria-current={hereOn ? 'true' : undefined} onClick={locate} disabled={locating}>
        <span className="set-here-ic" aria-hidden="true">
          {locating ? <span className="set-spin" /> : <HouseIcon.pin size={20} />}
        </span>
        <span className="set-here-text">
          {locating ? t('settings.sheet.locating') : t('settings.sheet.here')}
          {hereOn && start.place?.name && <span className="set-pick-sub">{start.place.name}</span>}
          {away && !locating && <span className="set-pick-sub">{where.name}</span>}
        </span>
        {hereOn && <span className="set-pick-tick" aria-hidden="true"><HouseIcon.check size={14} /></span>}
      </Pressable>
      {/* Denied or failed: one plain line, and the list stays. */}
      <p className="set-note" role="status">{locNote}</p>
      {afterHere}

      {away && startName && (
        <p className="set-pick is-on set-your-start" aria-current="true">
          <span className="set-pick-pin" aria-hidden="true"><HouseIcon.pin size={18} /></span>
          <span className="set-pick-name">{t('settings.sheet.yourStart', { name: startName })}</span>
          <span className="set-pick-tick" aria-hidden="true"><HouseIcon.check size={14} /></span>
        </p>
      )}

      {typing ? (
        <div className="set-results" aria-live="polite">
          {hits.countries.length > 0 && <ul className="set-picks">{hits.countries.map(countryRow)}</ul>}
          {hits.towns.length > 0 && <ul className="set-picks">{hits.towns.map(townRow)}</ul>}
          {/* The words looked up anywhere in Europe, on this press only (the
              Plan flow's From had it; T577: a town or an address, never an airport). */}
          {geo && geo.length > 0 && <ul className="set-picks">{geo.map(townRow)}</ul>}
          {geo && geo.length === 0 && <p className="set-note" role="status">{t('from.noMatch', { query: words })}</p>}
          {!geo && words.length >= 3 && (
            <Pressable className="set-pick set-anywhere" haptic="tick" aria-busy={busy || undefined} disabled={busy} onClick={searchEurope}>
              <span className="set-pick-pin" aria-hidden="true"><HouseIcon.search size={18} /></span>
              <span className="set-pick-name">{busy ? t('from.searching') : t('from.anywhere', { query: words })}</span>
            </Pressable>
          )}
          {!hits.countries.length && !hits.towns.length && !geo && words.length < 3 && (
            <p className="set-note">{t('settings.sheet.noMatch', { query: words })}</p>
          )}
        </div>
      ) : (
        <section aria-labelledby="set-countries">
          <h3 className="set-label" id="set-countries">{t('settings.sheet.countries')}</h3>
          <ul className="set-picks">{(allCountries ? countries : countries.slice(0, FIRST_COUNTRIES)).map(countryRow)}</ul>
        </section>
      )}
    </div>
  );
}

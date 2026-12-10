import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DateField } from '../components/DateField.jsx';
import {
  SearchIcon, CloseIcon, MapPinIcon, PlusIcon, TrashIcon, CameraIcon, StarIcon,
  PersonIcon, ReceiptIcon, BedIcon, RouteIcon, CheckIcon, PencilIcon, ArrowLeftIcon,
  TrainIcon, BusIcon, CarIcon, FerryIcon, BikeIcon, BootIcon,
} from '../components/Icons.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { Button } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { PlaneIcon } from '../components/TransportIcons.jsx';
import { CountryFlag } from '../components/CountryFlag.jsx';
import { searchFold } from '../lib/textSearch.js';
import { loadSearchIndex } from '../lib/searchIndex.js';
import { loadAskLexicon } from '../lib/ask/data.js';
import { CURRENCIES, parseAmount } from '../lib/currency.js';
import { eurExact } from '../lib/format.js';
import { lookupPlace } from '../lib/cityResearch.js';
import { useI18n } from '../i18n/index.jsx';
import { nightsBetween, nightsFor, moveNight, defaultPastLabel } from './pastTrip.js';
import { crewLabel, newCrewMember } from './tripCrew.js';
import {
  SPEND_CATS, TRIP_MODES, STAY_KINDS, MAX_PHOTOS, emptyMemory, spendSummary, spendPerPerson,
} from './pastTripMemory.js';

/**
 * PastTripForm, everything a traveller can say about a trip they already took.
 *
 * The first section is the only one that has to be answered, where you went
 * and when, because that is what files the trip into the record. Everything
 * under it is optional and folded away until wanted: who came, how you
 * travelled, where you slept, what it cost, how it was, and the photographs.
 * Each folded section says in one line what is already in it, so the form
 * reads as a summary of the trip once it is filled.
 *
 * Cities come from the catalogue first, which is what gives a logged trip real
 * coordinates, a country and a photograph. A place Viantra has never held is
 * geocoded on request and kept with its own coordinates, so a week in a
 * village still pins on the record's map.
 *
 * The last day cannot be today or later: a trip that has not finished yet is a
 * planned trip, and the Planned tab already owns those.
 */

const MAX_RESULTS = 7;
const MAX_STOPS = 12;

// The transport vocabulary the itinerary already uses, plus the two ways of
// travelling that only a past trip ever reports.
const MODE_ICONS = {
  fly: PlaneIcon, train: TrainIcon, bus: BusIcon, car: CarIcon,
  ferry: FerryIcon, bike: BikeIcon, walk: BootIcon,
};
const MODE_LABEL = {
  fly: 'trip.modeFly', train: 'trip.modeTrain', bus: 'trip.modeBus', car: 'trip.modeCar',
  ferry: 'trip.modeFerry', bike: 'saved.pastModeBike', walk: 'saved.pastModeWalk',
};
const MAX_PHOTO_EDGE = 1000;
const PHOTO_QUALITY = 0.72;
// localStorage holds the memory for guests and the account row carries it for
// everyone else, so the photographs are kept to a sane weight rather than a
// generous one.
const PHOTO_BUDGET_BYTES = 1_600_000;

/* ---------- photographs ---------- */

// Downscale in the browser: a phone photo is 4 MB of pixels nobody needs in a
// 320px card, and the memory has to survive being stored.
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode'));
      img.onload = () => {
        const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', PHOTO_QUALITY));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ---------- the six optional details, as tiles (owner 2026-12-09) ---------- */

const PARTS = [
  { key: 'who', Icon: PersonIcon, label: 'pt.who' },
  { key: 'how', Icon: RouteIcon, label: 'pt.how' },
  { key: 'stay', Icon: BedIcon, label: 'pt.stay' },
  { key: 'cost', Icon: ReceiptIcon, label: 'pt.cost' },
  { key: 'feel', Icon: StarIcon, label: 'pt.feel' },
  { key: 'photos', Icon: CameraIcon, label: 'pt.photos' },
];

/** The one row of transport glyphs, shared by every leg. */
function ModeRow({ value, onPick, t }) {
  return (
    <div className="pasttrip-modes">
      {TRIP_MODES.map((m) => {
        const Icon = MODE_ICONS[m];
        return (
          <button
            key={m}
            className={`pasttrip-mode${value === m ? ' on' : ''}`}
            onClick={() => onPick(value === m ? '' : m)}
            title={t(MODE_LABEL[m])}
            aria-label={t(MODE_LABEL[m])}
            aria-pressed={value === m}
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
}

function Stepper({ value, min = 0, max = 99, onChange, label }) {
  return (
    <span className="pasttrip-stepper" role="group" aria-label={label}>
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`${label} -1`}>-</button>
      <span className="pasttrip-stepper-val">{value}</span>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label} +1`}>+</button>
    </span>
  );
}

export function PastTripForm({ destinations, todayIso, busy, error, initial, friends = [], onSave }) {
  const { t, lang } = useI18n();
  const [places, setPlaces] = useState(() => initial?.places || []);
  const [query, setQuery] = useState('');
  const [startDate, setStartDate] = useState(() => initial?.startDate || '');
  const [endDate, setEndDate] = useState(() => initial?.endDate || '');
  const [label, setLabel] = useState(() => initial?.label || '');
  const [mem, setMem] = useState(() => ({ ...emptyMemory(), ...(initial?.memory || {}) }));
  // Owner 2026-12-09 (comp "Eerdere reis toevoegen"): two questions, one a
  // screen (places, then dates), then the trip as a card that can be saved
  // at once, with six optional details as tiles. Editing a trip opens on
  // its card, since the essentials are already there.
  const [step, setStep] = useState(() => (initial?.id ? 'trip' : 'places'));
  const [part, setPart] = useState('');
  const [naming, setNaming] = useState(false);
  const [geo, setGeo] = useState({ busy: false, hit: null, miss: false });
  const [photoNote, setPhotoNote] = useState('');
  const [highlight, setHighlight] = useState('');
  const searchRef = useRef(null);
  const fileRef = useRef(null);

  const patchMem = (patch) => setMem((m) => ({ ...m, ...patch }));

  // One entry per city name, the best-rated catalogue record winning the name,
  // the same rule the record's map and photo lookups already use.
  const cityIndex = useMemo(() => {
    const byKey = new Map();
    for (const [id, d] of Object.entries(destinations || {})) {
      if (!d?.city) continue;
      const key = `${searchFold(d.city)}|${d.country || ''}`;
      const score = d.rating?.score ?? d.beauty?.score ?? 0;
      const cur = byKey.get(key);
      if (!cur || score > cur.score) {
        const lat = d.city_lat != null ? d.city_lat : d.lat;
        const lon = d.city_lon != null ? d.city_lon : d.lon;
        byKey.set(key, { id, city: d.city, country: d.country || '', lat, lon, score });
      }
    }
    return [...byKey.values()];
  }, [destinations]);

  // Owner 2026-12-09: a place is found by its name in any language ("Gent",
  // "Gand", "Keulen", "Lissabon"), from the search index's own names and the
  // ask lexicon's exonyms; both are small, cached and optional.
  const [aliases, setAliases] = useState(null);
  useEffect(() => {
    let live = true;
    Promise.all([loadSearchIndex(), loadAskLexicon()]).then(([ix, lex]) => {
      if (!live) return;
      const by = new Map();
      const add = (name, id) => {
        const k = searchFold(name);
        if (!k || !id) return;
        if (!by.has(k)) by.set(k, new Set());
        by.get(k).add(id);
      };
      for (const [k, rows] of Object.entries(ix?.entries || {})) {
        for (const row of rows) if (row[0] === 'd') add(k, row[1]);
      }
      for (const row of lex?.phrases || []) if (row[2] === 'place') add(row[0], row[3]);
      setAliases(by);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  const cityOfId = useMemo(() => {
    const byKey = new Map(cityIndex.map((c) => [`${searchFold(c.city)}|${c.country}`, c]));
    return (id) => {
      const d = destinations?.[id];
      return d?.city ? byKey.get(`${searchFold(d.city)}|${d.country || ''}`) || null : null;
    };
  }, [cityIndex, destinations]);

  const results = useMemo(() => {
    const q = searchFold(query);
    if (q.length < 2) return [];
    const taken = new Set(places.map((p) => p.id).filter(Boolean));
    const best = new Map();
    const put = (c, rank) => {
      if (!c || taken.has(c.id)) return;
      const cur = best.get(c.id);
      if (!cur || rank < cur.rank) best.set(c.id, { ...c, rank });
    };
    for (const c of cityIndex) {
      const city = searchFold(c.city);
      if (city === q) put(c, -1);
      else if (city.startsWith(q)) put(c, 0);
      else if (city.includes(q)) put(c, 2);
      else if (searchFold(c.country).startsWith(q)) put(c, 3);
    }
    // Another language's name: exact ranks with the catalogue's own exact
    // name, a beginning with the beginnings.
    if (aliases && q.length >= 3) {
      for (const [k, ids] of aliases) {
        const rank = k === q ? -1 : k.startsWith(q) ? 1 : null;
        if (rank == null) continue;
        for (const id of ids) put(cityOfId(id), rank);
      }
    }
    const hits = [...best.values()];
    hits.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : b.score - a.score));
    return hits.slice(0, MAX_RESULTS);
  }, [query, cityIndex, places, aliases, cityOfId]);

  // A typed name with no catalogue match is not a dead end: it is geocoded on
  // request (never on every keystroke, the geocoder is somebody else's server)
  // and joins the trip with its own coordinates.
  useEffect(() => { setGeo({ busy: false, hit: null, miss: false }); }, [query]);
  const geocode = async () => {
    const name = query.trim();
    if (name.length < 2) return;
    setGeo({ busy: true, hit: null, miss: false });
    try {
      const hit = await lookupPlace(name);
      setGeo({ busy: false, hit, miss: !hit });
    } catch {
      setGeo({ busy: false, hit: null, miss: true });
    }
  };

  const addPlace = (p) => {
    setPlaces((prev) => (prev.length >= MAX_STOPS ? prev : [...prev, {
      id: p.id || null,
      city: p.city || p.name,
      country: p.country || '',
      lat: p.lat ?? null,
      lon: p.lon ?? null,
      nights: null,
      stay: { name: '', kind: '' },
    }]));
    setQuery('');
    setGeo({ busy: false, hit: null, miss: false });
    if (searchRef.current) searchRef.current.focus();
  };
  const dropPlace = (i) => setPlaces((prev) => prev.filter((_, j) => j !== i));
  const patchPlace = (i, patch) => setPlaces((prev) => prev.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  // Yesterday is the latest day a finished trip can end on.
  const lastAllowed = useMemo(() => {
    const [y, m, d] = todayIso.split('-').map(Number);
    const back = new Date(Date.UTC(y, m - 1, d - 1));
    const pad = (n) => String(n).padStart(2, '0');
    return `${back.getUTCFullYear()}-${pad(back.getUTCMonth() + 1)}-${pad(back.getUTCDate())}`;
  }, [todayIso]);

  const datesOk = !!startDate && !!endDate && endDate >= startDate && endDate <= lastAllowed;
  const ready = places.length > 0 && datesOk;
  const nights = datesOk ? nightsBetween(startDate, endDate) : null;
  const perPlaceNights = ready ? nightsFor(places, startDate, endDate) : [];

  const setNights = (i, delta) => {
    const next = moveNight(perPlaceNights, i, delta);
    setPlaces((prev) => prev.map((p, j) => ({ ...p, nights: next[j] })));
  };

  /* ---------- legs: arriving at each place, and the journey home ---------- */
  const legs = mem.legs || [];
  const legAt = (i) => legs[i] || { mode: '', note: '' };
  const patchLeg = (i, patch) => {
    const next = Array.from({ length: places.length + 1 }, (_, j) => ({ ...legAt(j) }));
    next[i] = { ...next[i], ...patch };
    patchMem({ legs: next });
  };

  /* ---------- spend ---------- */
  const spend = mem.spend || { currency: 'EUR' };
  const setSpend = (cat, v) => patchMem({ spend: { ...spend, [cat]: v } });
  const summary = spendSummary({ ...mem, spend });
  const perHead = spendPerPerson({ ...mem, spend });

  /* ---------- photographs ---------- */
  const addPhotos = async (fileList) => {
    const files = [...(fileList || [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    setPhotoNote('');
    let bytes = (mem.photos || []).reduce((n, p) => n + (p.src?.length || 0), 0);
    const added = [];
    for (const file of files) {
      if ((mem.photos?.length || 0) + added.length >= MAX_PHOTOS) {
        setPhotoNote(t('saved.pastPhotoCap', { n: MAX_PHOTOS }));
        break;
      }
      try {
        const src = await readPhoto(file);
        if (bytes + src.length > PHOTO_BUDGET_BYTES) {
          setPhotoNote(t('saved.pastPhotoFull'));
          break;
        }
        bytes += src.length;
        added.push({ id: `ph${Date.now()}${added.length}`, src, caption: '' });
      } catch {
        setPhotoNote(t('saved.pastPhotoFailed'));
      }
    }
    if (added.length) {
      const photos = [...(mem.photos || []), ...added];
      patchMem({ photos, cover: mem.cover || photos[0].id });
    }
    if (fileRef.current) fileRef.current.value = '';
  };
  const dropPhoto = (id) => {
    const photos = (mem.photos || []).filter((p) => p.id !== id);
    patchMem({ photos, cover: mem.cover === id ? (photos[0]?.id || null) : mem.cover });
  };

  /* ---------- summaries for the folded heads ---------- */
  const heads = (Number(mem.travellers?.adults) || 0) + (Number(mem.travellers?.children) || 0);
  const whoSummary = [
    t(heads === 1 ? 'saved.pastTraveller1' : 'saved.pastTravellerN', { n: heads || 1 }),
    crewLabel(mem.crew, lang),
  ].filter(Boolean).join(', ');
  const modeSummary = [...new Set(legs.map((l) => l?.mode).filter(Boolean))]
    .map((m) => t(MODE_LABEL[m])).join(', ');
  const staySummary = places.map((p) => p.stay?.name).filter(Boolean).join(', ');
  const spendSum = summary.any
    ? `${eurExact(summary.total)}${perHead && heads > 1 ? ` (${eurExact(perHead)} ${t('saved.pastEach')})` : ''}`
    : '';
  const feelSummary = [
    mem.rating != null ? `${mem.rating}/10` : '',
    mem.story?.trim() ? t('saved.pastStoryWritten') : '',
    mem.highlights?.filter(Boolean).length
      ? t('saved.pastHighlightsN', { n: mem.highlights.filter(Boolean).length }) : '',
  ].filter(Boolean).join(', ');
  const photoSummary = mem.photos?.length
    ? t(mem.photos.length === 1 ? 'saved.pastPhotos1' : 'saved.pastPhotosN', { n: mem.photos.length })
    : '';

  const submit = () => {
    const cleaned = {
      ...mem,
      crew: (mem.crew || []).map((c) => ({ ...c, name: c.name.trim() })),
      highlights: (mem.highlights || []).map((h) => h.trim()).filter(Boolean),
      friendTip: String(mem.friendTip || '').trim().slice(0, 160),
      legs: legs.slice(0, places.length + 1),
      places: places.map((p, i) => ({
        id: p.id || null,
        city: p.city,
        country: p.country || '',
        lat: p.lat ?? null,
        lon: p.lon ?? null,
        nights: perPlaceNights[i] ?? null,
        stay: p.stay?.name || p.stay?.kind ? p.stay : null,
      })),
      spend: Object.fromEntries(
        Object.entries(spend).map(([k, v]) => [k, k === 'currency' ? v : (parseAmount(v) ?? undefined)]),
      ),
    };
    onSave({
      label: label.trim() || defaultPastLabel(places),
      places: places.map((p, i) => ({ ...p, nights: perPlaceNights[i] ?? null })),
      startDate,
      endDate,
      memory: cleaned,
    });
  };

  /* ---------- what each tile says, and whether it holds anything ---------- */
  const filled = {
    who: (mem.crew || []).length > 0 || heads > 1,
    how: !!modeSummary,
    stay: places.some((p) => p.stay?.name || p.stay?.kind),
    cost: summary.any,
    feel: !!feelSummary || !!String(mem.friendTip || '').trim(),
    photos: !!photoSummary,
  };
  const staySum = staySummary || [...new Set(places.map((p) => p.stay?.kind).filter(Boolean))].map((k) => t(`saved.pastStay_${k}`)).join(', ');
  const tileSum = {
    who: whoSummary, how: modeSummary, stay: staySum, cost: spendSum, feel: feelSummary || t('tg2.friendTip'), photos: photoSummary,
  };
  const doneN = PARTS.filter((p) => filled[p.key]).length;
  const name = label.trim() || defaultPastLabel(places);
  const lead = places.find((p) => p.id && destinations?.[p.id]?.image?.url);
  const cover = (mem.photos || []).find((p) => p.id === mem.cover)?.src || (lead ? destinations[lead.id].image.url : '');
  const second = places.find((p) => p !== lead && p.id && destinations?.[p.id]?.image?.url);
  const when = datesOk ? fmtRange(startDate, endDate, lang, t) : '';
  const nightsWord = nights != null ? t(nights === 1 ? 'saved.pastNights1' : 'saved.pastNightsN', { n: nights }) : '';
  const go = (s) => { setPart(''); setStep(s); };
  const stepIndex = { places: 1, dates: 2, trip: 3 }[step] || 3;

  /* ---------- the screens ---------- */
  const placesScreen = (
    <>
      <h3 className="ptr-q">{t('pt.places')}</h3>
      <div className="pasttrip-search">
        <SearchIcon size={18} className="pasttrip-search-icon" />
        <input
          ref={searchRef}
          className="pasttrip-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (results.length) addPlace(results[0]);
            else geocode();
          }}
          placeholder={places.length ? t('pt.addPlace') : t('pt.searchCity')}
          aria-label={t('pt.places')}
        />
      </div>
      {results.length > 0 && (
        <div className="pasttrip-results">
          {results.map((c) => (
            <Pressable haptic="tick" key={c.id} className="pasttrip-result" onClick={() => addPlace(c)}>
              {c.country ? <CountryFlag country={c.country} size={16} /> : <MapPinIcon size={16} />}
              <span className="pasttrip-result-city">{c.city}</span>
              <span className="pasttrip-result-country">{c.country}</span>
            </Pressable>
          ))}
        </div>
      )}
      {/* Anywhere else on the map, on request. */}
      {query.trim().length >= 2 && results.length === 0 && (
        <div className="pasttrip-geo">
          {geo.hit ? (
            <Pressable haptic="tick" className="pasttrip-result is-found" onClick={() => addPlace(geo.hit)}>
              <MapPinIcon size={16} />
              <span className="pasttrip-result-city">{geo.hit.name}</span>
              <span className="pasttrip-result-country">{geo.hit.country}</span>
            </Pressable>
          ) : (
            <>
              <p className="pasttrip-note">{geo.miss ? t('saved.pastNoPlace') : t('saved.pastNoCity')}</p>
              <Pressable haptic="tick" className="pasttrip-ghost" onClick={geocode} disabled={geo.busy}>
                {geo.busy ? t('saved.pastLooking') : t('saved.pastFindAnywhere', { name: query.trim() })}
              </Pressable>
            </>
          )}
        </div>
      )}
      {places.length > 0 && (
        <ol className="ptr-route">
          {places.map((p, i) => (
            <li className="ptr-stop" key={`${p.id || p.city}${i}`}>
              <span className="ptr-stop-ph">
                {p.id && destinations?.[p.id]?.image?.url
                  ? <HeroImage url={destinations[p.id].image.url} city={p.city} maxWidth={120} ratio={[1, 1]} sizes="44px" />
                  : <MapPinIcon size={18} />}
              </span>
              <span className="ptr-stop-t">
                <b>{p.city}</b>
                <small>
                  {p.country && <CountryFlag country={p.country} size={12} />}
                  {p.country || t('saved.pastOwnPlace')}
                </small>
              </span>
              <Pressable haptic="tick"
                type="button"
                className="ptr-x"
                onClick={() => dropPlace(i)}
                aria-label={t('saved.pastDropCity', { name: p.city })}
              >
                <CloseIcon size={14} />
              </Pressable>
            </li>
          ))}
        </ol>
      )}
    </>
  );

  const datesScreen = (
    <>
      <h3 className="ptr-q">{t('pt.dates')}</h3>
      <div className="ptr-range">
        <div className="ptr-range-c">
          <span className="ptr-range-l">{t('pt.from')}</span>
          <DateField
            value={startDate}
            max={lastAllowed}
            onChange={(v) => { setStartDate(v); if (endDate && endDate < v) setEndDate(v); }}
            placeholder={t('saved.pastPickDate')}
          />
        </div>
        <span className="ptr-range-arr" aria-hidden="true">→</span>
        <div className="ptr-range-c">
          <span className="ptr-range-l">{t('pt.to')}</span>
          <DateField
            value={endDate}
            min={startDate || undefined}
            max={lastAllowed}
            onChange={setEndDate}
            placeholder={t('saved.pastPickDate')}
          />
        </div>
      </div>
      {nights != null && (
        <p className="ptr-nights"><b>{nights}</b><span>{t(nights === 1 ? 'pt.night1' : 'pt.nightN')}</span></p>
      )}
      {ready && places.length > 1 && (
        <div className="ptr-split">
          {places.map((p, i) => (
            <div className="ptr-split-r" key={`n${i}`}>
              <span>{p.city}</span>
              <Stepper
                value={perPlaceNights[i] ?? 0}
                max={nights}
                onChange={(v) => setNights(i, v - (perPlaceNights[i] ?? 0))}
                label={t('saved.pastNightsHere', { city: p.city })}
              />
            </div>
          ))}
        </div>
      )}
    </>
  );

  const tripScreen = (
    <>
      <div className={`ptr-card${cover ? '' : ' is-bare'}`}>
        {cover && <HeroImage url={cover} city={places[0]?.city} className="ptr-card-img" maxWidth={720} ratio={[16, 10]} sizes="(min-width: 768px) 420px, 92vw" />}
        {second && !mem.cover && (
          <span className="ptr-card-duo" aria-hidden="true">
            <HeroImage url={destinations[second.id].image.url} city={second.city} maxWidth={120} ratio={[1, 1]} sizes="40px" />
          </span>
        )}
        <div className="ptr-card-t">
          {naming ? (
            <input
              className="ptr-card-name"
              value={label}
              autoFocus
              maxLength={60}
              placeholder={defaultPastLabel(places)}
              onChange={(e) => setLabel(e.target.value)}
              onBlur={() => setNaming(false)}
              onKeyDown={(e) => { if (e.key === 'Enter') setNaming(false); }}
              aria-label={t('pt.name')}
            />
          ) : (
            <b>
              {name}
              <Pressable haptic="tick" className="ptr-pen" onClick={() => setNaming(true)} aria-label={t('pt.rename')}>
                <PencilIcon size={14} />
              </Pressable>
            </b>
          )}
          <small>{[when, nightsWord].filter(Boolean).join(', ')}</small>
        </div>
      </div>
      <div className="ptr-dh">
        <b>{t('pt.details')}</b>
        <small>{t('pt.detailsN', { n: doneN, total: PARTS.length })}</small>
      </div>
      <div className="ptr-depth" aria-hidden="true">
        {PARTS.map((p) => <i key={p.key} className={filled[p.key] ? 'is-on' : ''} />)}
      </div>
      <div className="ptr-tiles">
        {PARTS.map(({ key, Icon, label: lk }) => (
          <Pressable haptic="tick" key={key} className={`ptr-tile${filled[key] ? ' is-done' : ''}`} onClick={() => setPart(key)}>
            <span className="ptr-tile-ic">{filled[key] ? <CheckIcon size={16} /> : <Icon size={18} />}</span>
            <span className="ptr-tile-t">
              <b>{t(lk)}</b>
              <small>{filled[key] ? tileSum[key] : t('pt.add')}</small>
            </span>
          </Pressable>
        ))}
      </div>
      {error && <p className="pasttrip-error" role="alert">{error}</p>}
    </>
  );

  /* ---------- the six details, each its own screen ---------- */
  const whoPart = (
    <>
      <div className="ptr-split">
        <div className="ptr-split-r">
          <span>{t('saved.pastAdults')}</span>
          <Stepper
            value={Number(mem.travellers?.adults) || 0}
            min={1}
            max={20}
            label={t('saved.pastAdults')}
            onChange={(v) => patchMem({ travellers: { ...mem.travellers, adults: v } })}
          />
        </div>
        <div className="ptr-split-r">
          <span>{t('saved.pastChildren')}</span>
          <Stepper
            value={Number(mem.travellers?.children) || 0}
            max={20}
            label={t('saved.pastChildren')}
            onChange={(v) => patchMem({ travellers: { ...mem.travellers, children: v } })}
          />
        </div>
      </div>
      <span className="ptr-sub">{t('pt.names')}</span>
      {(mem.crew || []).map((member, i) => (
        <div className="pasttrip-listrow" key={member.id}>
          {member.userId && (
            <span className="pasttrip-linked" title={t('saved.pastLinkedFriend')} aria-label={t('saved.pastLinkedFriend')}>
              <PersonIcon size={12} />
            </span>
          )}
          <input
            className="pasttrip-input is-plain"
            value={member.name}
            placeholder={t('saved.pastCompanionPlaceholder')}
            aria-label={t('saved.pastCompanionPlaceholder')}
            onChange={(e) => patchMem({
              crew: (mem.crew || []).map((c, j) => (j === i ? { ...c, name: e.target.value } : c)),
            })}
          />
          <Pressable haptic="tick"
            type="button"
            className="pasttrip-ghost is-icon"
            onClick={() => patchMem({ crew: (mem.crew || []).filter((_, j) => j !== i) })}
            aria-label={t('saved.pastRemoveLine')}
          >
            <TrashIcon size={14} />
          </Pressable>
        </div>
      ))}
      <Pressable haptic="tick"
        type="button"
        className="pasttrip-ghost"
        onClick={() => patchMem({ crew: [...(mem.crew || []), newCrewMember(mem.crew)] })}
      >
        <PlusIcon size={14} /> {t('saved.pastAddCompanion')}
      </Pressable>
      {/* Choosing a friend fills in the same row typing a name would, and
          additionally records who they are. An unlinked person is not a
          lesser entry: this is a shortcut, never a requirement. */}
      {friends.length > 0 && (
        <div className="pasttrip-friends">
          <span className="ptr-sub">{t('saved.pastFromFriends')}</span>
          <div className="pasttrip-friendchips">
            {friends
              .filter((f) => !(mem.crew || []).some((c) => c.userId === f.userId))
              .map((f) => (
                <Pressable haptic="tick"
                  key={f.userId}
                  className="pasttrip-friendchip"
                  onClick={() => patchMem({
                    crew: [...(mem.crew || []), {
                      ...newCrewMember(mem.crew),
                      name: f.displayName || f.handle,
                      userId: f.userId,
                    }],
                  })}
                >
                  <PlusIcon size={11} />
                  {f.displayName || `@${f.handle}`}
                </Pressable>
              ))}
          </div>
        </div>
      )}
    </>
  );

  const howPart = (
    <>
      {places.length === 0 && <p className="pasttrip-note">{t('saved.pastAddPlacesFirst')}</p>}
      {places.map((p, i) => (
        <div className="pasttrip-leg" key={`l${i}`}>
          <span className="ptr-sub">
            {i === 0 ? t('saved.pastLegOut', { city: p.city }) : t('saved.pastLegOn', { city: p.city })}
          </span>
          <ModeRow value={legAt(i).mode} onPick={(mode) => patchLeg(i, { mode })} t={t} />
        </div>
      ))}
      {places.length > 0 && (
        <div className="pasttrip-leg">
          <span className="ptr-sub">{t('saved.pastLegHome')}</span>
          <ModeRow value={legAt(places.length).mode} onPick={(mode) => patchLeg(places.length, { mode })} t={t} />
        </div>
      )}
    </>
  );

  const stayPart = (
    <>
      {places.length === 0 && <p className="pasttrip-note">{t('saved.pastAddPlacesFirst')}</p>}
      {places.map((p, i) => (
        <div className="pasttrip-stay" key={`s${i}`}>
          <span className="ptr-sub">{p.city}</span>
          <input
            className="pasttrip-input is-plain"
            value={p.stay?.name || ''}
            placeholder={t('saved.pastStayPlaceholder')}
            onChange={(e) => patchPlace(i, { stay: { ...p.stay, name: e.target.value } })}
            aria-label={t('saved.pastStayWhere', { city: p.city })}
          />
          <select
            className="pasttrip-select"
            value={p.stay?.kind || ''}
            onChange={(e) => patchPlace(i, { stay: { ...p.stay, kind: e.target.value } })}
            aria-label={t('saved.pastStayKind', { city: p.city })}
          >
            <option value="">{t('saved.pastStayKindAny')}</option>
            {STAY_KINDS.map((k) => <option key={k} value={k}>{t(`saved.pastStay_${k}`)}</option>)}
          </select>
        </div>
      ))}
    </>
  );

  const costPart = (
    <>
      <div className="ptr-cur" role="group" aria-label={t('saved.pastCurrency')}>
        {CURRENCIES.slice(0, 3).map((c) => (
          <Pressable haptic="tick" key={c} className={(spend.currency || 'EUR') === c ? 'is-on' : ''} aria-pressed={(spend.currency || 'EUR') === c} onClick={() => setSpend('currency', c)}>{c}</Pressable>
        ))}
        <select
          className={`ptr-cur-more${CURRENCIES.slice(0, 3).includes(spend.currency || 'EUR') ? '' : ' is-on'}`}
          value={CURRENCIES.slice(0, 3).includes(spend.currency || 'EUR') ? '' : spend.currency}
          onChange={(e) => e.target.value && setSpend('currency', e.target.value)}
          aria-label={t('saved.pastCurrency')}
        >
          <option value="">{t('pt.otherCurrency')}</option>
          {CURRENCIES.slice(3).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="ptr-lines">
        {SPEND_CATS.map((cat) => (
          <label className="ptr-line" key={cat}>
            <span>{t(`saved.pastSpend_${cat}`)}</span>
            <input
              className="ptr-amt"
              inputMode="decimal"
              value={spend[cat] ?? ''}
              onChange={(e) => setSpend(cat, e.target.value)}
              placeholder="0"
            />
          </label>
        ))}
      </div>
      {summary.any && (
        <div className="ptr-tot">
          <div><b>{eurExact(summary.total)}</b><small>{t('saved.pastTotal')}</small></div>
          {heads > 1 && perHead != null && (
            <div className="ptr-tot-pp"><b>{eurExact(perHead)}</b><small>{t('saved.pastEach')}</small></div>
          )}
        </div>
      )}
      {summary.foreign && <p className="pasttrip-note">{t('saved.pastRateNote')}</p>}
    </>
  );

  const feelPart = (
    <>
      <span className="ptr-sub">{t('saved.pastRating')}</span>
      <div className="pasttrip-rating">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <Pressable haptic="tick"
            key={n}
            type="button"
            className={`pasttrip-rate${mem.rating === n ? ' on' : ''}`}
            onClick={() => patchMem({ rating: mem.rating === n ? null : n })}
            aria-pressed={mem.rating === n}
            aria-label={t('saved.pastRatingN', { n })}
          >
            {n}
          </Pressable>
        ))}
      </div>
      <span className="ptr-sub">{t('saved.pastStory')}</span>
      <textarea
        className="pasttrip-textarea"
        value={mem.story || ''}
        rows={4}
        maxLength={4000}
        placeholder={t('saved.pastStoryPlaceholder')}
        onChange={(e) => patchMem({ story: e.target.value })}
        aria-label={t('saved.pastStory')}
      />
      <label className="ptr-sub" htmlFor="pasttrip-friendtip">{t('tg2.friendTip')}</label>
      <input
        id="pasttrip-friendtip"
        className="pasttrip-input is-plain"
        value={mem.friendTip || ''}
        maxLength={160}
        onChange={(e) => patchMem({ friendTip: e.target.value })}
      />
      <span className="ptr-sub">{t('saved.pastHighlights')}</span>
      {(mem.highlights || []).map((h, i) => (
        <div className="pasttrip-listrow" key={`h${i}`}>
          <input
            className="pasttrip-input is-plain"
            value={h}
            onChange={(e) => patchMem({
              highlights: (mem.highlights || []).map((x, j) => (j === i ? e.target.value : x)),
            })}
          />
          <Pressable haptic="tick"
            type="button"
            className="pasttrip-ghost is-icon"
            onClick={() => patchMem({ highlights: (mem.highlights || []).filter((_, j) => j !== i) })}
            aria-label={t('saved.pastRemoveLine')}
          >
            <TrashIcon size={14} />
          </Pressable>
        </div>
      ))}
      <div className="pasttrip-listrow">
        <input
          className="pasttrip-input is-plain"
          value={highlight}
          placeholder={t('saved.pastHighlightPlaceholder')}
          onChange={(e) => setHighlight(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && highlight.trim()) {
              e.preventDefault();
              patchMem({ highlights: [...(mem.highlights || []), highlight.trim()] });
              setHighlight('');
            }
          }}
          aria-label={t('saved.pastHighlights')}
        />
        <Pressable haptic="tick"
          type="button"
          className="pasttrip-ghost is-icon"
          disabled={!highlight.trim()}
          onClick={() => {
            patchMem({ highlights: [...(mem.highlights || []), highlight.trim()] });
            setHighlight('');
          }}
          aria-label={t('saved.pastAddHighlight')}
        >
          <PlusIcon size={14} />
        </Pressable>
      </div>
    </>
  );

  const photosPart = (
    <>
      {(mem.photos || []).length > 0 && (
        <div className="pasttrip-photos">
          {mem.photos.map((p) => (
            <div className={`pasttrip-photo${mem.cover === p.id ? ' is-cover' : ''}`} key={p.id}>
              <img src={p.src} alt={p.caption || ''} />
              <div className="pasttrip-photo-acts">
                <Pressable haptic="tick"
                  className="pasttrip-photo-btn"
                  onClick={() => patchMem({ cover: p.id })}
                  title={t('saved.pastMakeCover')}
                  aria-label={t('saved.pastMakeCover')}
                  aria-pressed={mem.cover === p.id}
                >
                  <StarIcon size={12} />
                </Pressable>
                <Pressable haptic="tick"
                  className="pasttrip-photo-btn"
                  onClick={() => dropPhoto(p.id)}
                  title={t('saved.pastDropPhoto')}
                  aria-label={t('saved.pastDropPhoto')}
                >
                  <CloseIcon size={11} />
                </Pressable>
              </div>
              <input
                className="pasttrip-photo-cap"
                value={p.caption || ''}
                placeholder={t('saved.pastCaption')}
                onChange={(e) => patchMem({
                  photos: mem.photos.map((x) => (x.id === p.id ? { ...x, caption: e.target.value } : x)),
                })}
                aria-label={t('saved.pastCaption')}
              />
            </div>
          ))}
        </div>
      )}
      <input
        ref={fileRef}
        className="pasttrip-file"
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => addPhotos(e.target.files)}
      />
      <Pressable haptic="tick" className="ptr-photo-add" onClick={() => fileRef.current?.click()}>
        <CameraIcon size={18} /> {t('saved.pastAddPhotos')}
      </Pressable>
      <p className="pasttrip-note">{photoNote || t('saved.pastPhotoNote', { n: MAX_PHOTOS })}</p>
    </>
  );

  const partBody = { who: whoPart, how: howPart, stay: stayPart, cost: costPart, feel: feelPart, photos: photosPart }[part];
  const partMeta = PARTS.find((p) => p.key === part);

  /* ---------- the foot: one button, always in reach ---------- */
  let foot;
  if (part) {
    foot = <Button variant="primary" block haptic="tick" onClick={() => setPart('')}>{t('pt.done')}</Button>;
  } else if (step === 'places') {
    foot = <Button variant="primary" go block haptic="tick" disabled={!places.length} onClick={() => go('dates')}>{t('pt.next')}</Button>;
  } else if (step === 'dates') {
    foot = <Button variant="primary" go block haptic="tick" disabled={!ready} onClick={() => go('trip')}>{t('pt.next')}</Button>;
  } else {
    foot = (
      <Button variant="primary" block haptic="confirm" disabled={!ready || busy} onClick={submit}>
        {busy ? t('saved.pastSaving') : (initial?.id ? t('saved.pastUpdate') : t('pt.save'))}
      </Button>
    );
  }
  const back = part ? () => setPart('') : step === 'dates' ? () => go('places') : step === 'trip' ? () => go('dates') : null;

  return (
    <div className="pasttrip-form ptr" data-step={part ? `part-${part}` : step}>
      <div className="ptr-top">
        {back ? (
          <Pressable haptic="tick" className="ptr-back" onClick={back} aria-label={t('pt.back')}>
            <ArrowLeftIcon size={18} />
          </Pressable>
        ) : <span className="ptr-back is-ph" aria-hidden="true" />}
        {!part && (
          <span className="ptr-steps" role="img" aria-label={t('pt.stepOf', { n: stepIndex, total: 3 })}>
            {[1, 2, 3].map((n) => <i key={n} className={n <= stepIndex ? 'is-on' : ''} />)}
          </span>
        )}
        {part && <span className="ptr-top-name">{name}</span>}
        <span className="ptr-back is-ph" aria-hidden="true" />
      </div>
      <div className="ptr-body" key={part || step}>
        {part ? (
          <>
            <h3 className="ptr-q">{t(partMeta.label)}</h3>
            {partBody}
          </>
        ) : step === 'places' ? placesScreen : step === 'dates' ? datesScreen : tripScreen}
      </div>
      <div className="ptr-foot">
        {(part || step !== 'trip') && error && <p className="pasttrip-error" role="alert">{error}</p>}
        {foot}
      </div>
    </div>
  );
}

/** "12 to 19 May 2025": never Intl's range, which joins with a dash. */
function fmtRange(a, b, lang, t) {
  const d = (iso, opts) => {
    try { return new Intl.DateTimeFormat(lang || undefined, { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)); } catch { return iso; }
  };
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  const from = d(a, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  return t('pt.range', { from, to: d(b, { day: 'numeric', month: 'short', year: 'numeric' }) });
}

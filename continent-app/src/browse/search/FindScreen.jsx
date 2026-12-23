/*
 * Explore's search screen (K1, the final round; the comp's .x-find), one for
 * all six kinds. Empty it offers the kinds, what was opened last, and ideas.
 * Typing finds: Viantra's places, countries, regions, towns to look around,
 * and walks, beaches, lakes, mountains and rides by name. A row opens its
 * page; a country, a region or a town makes the list of the kind on screen.
 * The guide's row stands last, and first when the text is a question or
 * nothing is found.
 *
 *   kind     the kind on screen; query: the name its list is narrowed to
 *   onSearch({ kind, q }), onPickCategory(key, cc), onOpenPlace(id): App's
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { Guide } from '../../components/ui/Guide.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { useI18n } from '../../i18n/index.jsx';
import { countryName } from '../../lib/countryName.js';
import { geocodeAddress, geoLines, reverseGeocode } from '../../lib/geocode.js';
import { countKey } from '../../lib/plural.js';
import { foldName, loadSearchIndex } from '../../lib/searchIndex.js';
import {
  addRecent, addRecentText, cartaPlaces, cartaRegionsFrom, extractTokens, hitsFor, loadAreas, loadTownsFor,
  nearLabel, prefetchFor, readRecent, rememberLocalName, rememberPick, resolveIds, suggest,
} from '../../lib/search/index.js';
import { openAskChat } from '../ask/askChatStore.js';
import { askContextState } from '../ask/askContext.js';
import { loadKindRows } from '../ask/kindRows.js';
import { FrontRow } from '../explore/front/FrontCard.jsx';
import { closeFind, noteLanding, pricedPlaces, setFront } from '../explore/front/frontStore.js';
import { Ic } from '../explore/front/icons.jsx';
import { frontKind } from '../explore/front/kinds.js';
import { readSeen, rememberSeen } from '../explore/front/lastSeen.js';
import { FrontMinis } from '../explore/front/Tiles.jsx';
import { outdoorVm, placeVm } from '../explore/front/viewModels.js';
import { useFilters } from '../filters/filtersStore.js';
import { isQuestion } from '../searchDockStore.js';

const OUTDOOR = ['trails', 'beaches', 'lakes', 'mountains', 'cycling'];
const ASKS = /\?|^(waar|wat|wanneer|hoe|kan|is|welke?|wie|plan|where|what|when|how|can|which|who|wo|wann|wie|kann|où|quand|comment|quel|dónde|cuándo|cómo|dove|quando|come)\s/i;
const SEEN = 3;       // "Last viewed" shows this many, as the comp
const PER_KIND = 2;   // named walks, beaches ... per kind; the kind on screen gets more
const OWN_KIND = 4;
const MARK = 'cartaFind';

/** Back closes the search first: it holds one step of the history. */
function useOwnStep(close) {
  const after = React.useRef(null);
  React.useEffect(() => {
    try {
      if (!window.history.state?.[MARK]) window.history.pushState({ ...(window.history.state || {}), [MARK]: true }, '');
    } catch { /* sandboxed: the back arrow still closes it */ }
    const onPop = () => {
      const go = after.current;
      after.current = null;
      close();
      // After the app's own handling of this step, so it reads the address first.
      if (go) setTimeout(go, 0);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [close]);
  return React.useCallback((go = null) => {
    if (window.history.state?.[MARK]) { after.current = go; window.history.back(); return; }
    close();
    go?.();
  }, [close]);
}

/** Where the traveller is, as a point with a name. */
function locate(t) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const { latitude: lat, longitude: lon } = coords || {};
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) { reject(new Error('places.locateFailed')); return; }
      const hit = await reverseGeocode(lat, lon);
      resolve({ name: (hit && geoLines(hit).title) || t('places.myLocation'), lat, lon, cc: hit?.iso2 || '' });
    }, (e) => reject(new Error(e?.code === 1 ? 'places.locateDenied' : 'places.locateFailed')),
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
  });
}

/** The best of each outdoor kind, asked for at the first letter. */
function useOutdoorTops(on) {
  const [tops, setTops] = React.useState({});
  React.useEffect(() => {
    if (!on) return undefined;
    let live = true;
    for (const k of OUTDOOR) {
      loadKindRows(k).then((rows) => { if (live) React.startTransition(() => setTops((v) => ({ ...v, [k]: rows }))); }).catch(() => {});
    }
    return () => { live = false; };
  }, [on]);
  return tops;
}

/** A line that is no photo: a country, a region, a town to look around. */
function PlainRow({ icon, cc, title, sub, order, onClick, busy = false }) {
  return (
    <Pressable className="xf-row is-plain" style={{ '--i': order }} onClick={onClick} aria-busy={busy || undefined}>
      <span className="xf-rowhit">
        <span className="xf-rp"><span className="xf-none"><Ic n={icon} size={24} w={1.9} /></span></span>
        <span className="xf-rowtext"><b>{title}</b>{sub && <span className="xf-land">{cc && <CountryFlag country={cc} size={14} />}{sub}</span>}</span>
      </span>
    </Pressable>
  );
}

function AskRow({ text, order, onClick }) {
  const { t } = useI18n();
  return (
    <Pressable className="xf-row is-ask" style={{ '--i': order }} onClick={onClick}>
      <Guide size="sm" /><span className="xf-rowtext"><b>{t('xf.ask')}</b><small>{text}</small></span><Ic n="arrow" size={20} w={2.6} />
    </Pressable>
  );
}

export function FindScreen({ kind, query = '', onSearch, onPickCategory, onOpenPlace }) {
  const { t, lang } = useI18n();
  const settings = useSettings();
  const filters = useFilters();
  const panel = React.useRef(null);
  const input = React.useRef(null);
  const back = React.useRef(null);
  const leave = useOwnStep(closeFind);
  const [text, setText] = React.useState(query);
  const typed = text.trim();
  // A finger opens the screen, not the keyboard; a mouse goes straight on typing.
  const fine = React.useMemo(() => window.matchMedia('(pointer: fine)').matches, []);
  useFocusTrap(panel, () => leave(), { initialFocusRef: fine ? input : back });

  const places = React.useMemo(() => cartaPlaces(settings?.data), [settings?.data]);
  const priced = React.useMemo(() => new Map(pricedPlaces().map((p) => [p.id, p])), []);
  const placeOf = React.useCallback((id, name) => {
    const row = priced.get(id);
    const rec = row || (settings?.data?.destinations?.[id] ? { ...settings.data.destinations[id], id } : null);
    if (!rec) return null;
    const m = placeVm({ ...rec, image: row ? row.image : rec.image?.url || null, photo: row ? row.photo : rec.image || null }, { lang });
    // Without Explore's own priced row no price is shown, rather than a guess.
    return { ...m, name: name || m.name, place: row || null };
  }, [priced, settings?.data, lang]);

  // What the typed text is matched against (lib/search): towns by letter,
  // countries and regions once, the outdoor kinds' best by name.
  const [towns, setTowns] = React.useState([]);
  const [areas, setAreas] = React.useState(null);
  const [regions, setRegions] = React.useState([]);
  React.useEffect(() => {
    let live = true;
    prefetchFor('');
    loadAreas().then((a) => { if (live) setAreas(a); });
    loadSearchIndex().then((ix) => { if (live) setRegions(cartaRegionsFrom(ix)); });
    return () => { live = false; };
  }, []);
  const question = isQuestion(typed) || ASKS.test(typed);
  const { rest } = extractTokens(typed);
  React.useEffect(() => { if (typed.length === 1) prefetchFor(typed); }, [typed]);
  // Towns for the text without feature words and for the whole text, so a
  // name holding a feature word ("Lake District") is still found.
  React.useEffect(() => {
    let live = true;
    Promise.all([loadTownsFor(rest), rest === typed ? [] : loadTownsFor(typed)]).then(([a, b]) => {
      if (!live) return;
      const seen = new Set(a.map((x) => x.gid));
      setTowns(b.length ? [...a, ...b.filter((x) => !seen.has(x.gid))] : a);
    });
    return () => { live = false; };
  }, [rest, typed]);
  const tops = useOutdoorTops(typed.length > 0);
  const found = React.useMemo(
    () => suggest(typed, { places, towns, areas, cartaRegions: regions, lang, noTokens: question }).items,
    [typed, places, towns, areas, regions, lang, question]);

  // Every door out of here closes the screen first, then goes.
  const openPlace = (m) => { rememberLocalName(m.id, lang, m.name); rememberSeen(m); leave(() => onOpenPlace?.(m.id)); };
  const openOutdoor = (m) => {
    rememberSeen(m);
    leave(() => askContextState().doors.feature?.(frontKind(m.kind).layer, { id: m.id, cc: m.cc }));
  };
  const open = (m) => (m.kind === 'places' ? openPlace(m) : openOutdoor(m));
  const ask = () => leave(() => openAskChat(null, { text: typed }));
  /** The list of the kind on screen, measured from a point. */
  const around = ({ name, lat, lon, cc = '', tokens = [] }) => {
    if (kind !== 'places') { leave(() => { setFront({ near: { name, lat, lon, cc } }); onSearch({ kind, q: '' }); }); return; }
    const it = { type: 'near', name, lat, lon, cc, tokens };
    const label = nearLabel(t, lang, name, tokens.map((k) => t(`search.feature.${k}`)).join(', '));
    rememberPick(label, hitsFor({ ...it, name: label }, resolveIds(it, places)));
    leave(() => onSearch({ kind, q: label }));
  };
  const toCountry = (cc) => { noteLanding(); leave(() => onPickCategory?.(kind, cc)); };
  const featureWords = (it) => (it.tokens || []).map((k) => t(`search.feature.${k}`)).join(', ');
  // A region carries its country, so the region Porto and the place Porto
  // never share a label (picked.js keys on it).
  const areaName = (it) => {
    const base = it.type === 'region' && it.cc ? `${it.name}, ${countryName(it.cc, '', lang)}` : it.name;
    const fx = featureWords(it);
    return fx && base ? t('search.featuresIn', { features: fx, place: base }) : fx || base;
  };
  const pick = (it) => {
    if (it.type === 'text') { setText(it.name); input.current?.focus(); return; }
    addRecent(it);
    if (it.type === 'place') { const m = placeOf(it.id, it.name); if (m) openPlace(m); return; }
    if (it.type === 'near') { around(it); return; }
    if (it.type === 'country' && !it.tokens?.length) { toCountry(it.cc); return; }
    if (kind !== 'places') {
      if (it.type === 'country') toCountry(it.cc);
      else if (it.bbox) around({ name: it.name, lat: (it.bbox[1] + it.bbox[3]) / 2, lon: (it.bbox[0] + it.bbox[2]) / 2, cc: it.cc || '' });
      return;
    }
    const label = areaName(it);
    rememberPick(label, hitsFor({ ...it, name: label }, resolveIds(it, places)));
    leave(() => onSearch({ kind, q: label }));
  };

  // Rows, in reading order.
  const rows = React.useMemo(() => {
    if (!typed) return [];
    const q = foldName(typed);
    const out = [];
    const taken = new Set();
    const put = (key, row) => { if (!taken.has(key)) { taken.add(key); out.push({ key, ...row }); } };
    const land = found.find((it) => it.type === 'country' && !it.tokens?.length);
    for (const it of found) {
      if (it.type === 'place') {
        const m = placeOf(it.id, it.name);
        if (m) put(`places:${it.id}`, { vm: m });
      } else if (kind === 'places' || it.type !== 'feature') put(it.key, { it });
      if (it === land) {
        [...priced.values()].filter((p) => p.iso2 === land.cc && p.rating).sort((a, b) => b.rating.score - a.rating.score).slice(0, 2)
          .forEach((p) => { const m = placeOf(p.id); if (m) put(`places:${p.id}`, { vm: m }); });
      }
    }
    // Another kind's list can also start from the place typed.
    const first = kind !== 'places' && found.find((it) => it.type === 'place');
    if (first) out.splice(1, 0, { key: `n:${first.id}`, it: { ...first, type: 'near', key: `n:${first.id}` } });
    const names = [];
    for (const k of [kind, ...OUTDOOR.filter((x) => x !== kind)]) {
      if (!tops[k]) continue;
      const hits = [];
      for (const r of tops[k]) {
        const cc = String(r.cc || r.country || '').toUpperCase();
        const n = foldName(r.name);
        const at = n.startsWith(q) ? 0 : n.includes(` ${q}`) ? 1 : land && cc === land.cc ? 2 : 9;
        if (at < 9) hits.push([at, r]);
      }
      hits.sort((a, b) => a[0] - b[0]);
      const max = k === kind ? OWN_KIND : PER_KIND;
      const m = hits.slice(0, hits[0]?.[0] === 2 && k !== kind ? 1 : max).map(([, r]) => ({ key: `${k}:${r.id}`, vm: outdoorVm(k, r, { t, lang }) }));
      if (k === kind) names.unshift(...m); else names.push(...m);
    }
    const own = names.filter((x) => x.vm.kind === kind);
    const others = names.filter((x) => x.vm.kind !== kind);
    return kind === 'places' ? [...out, ...names] : [...own, ...out, ...others];
  }, [typed, found, tops, kind, placeOf, priced, t, lang]);

  // A name Viantra does not hold can be anywhere: the open map is asked, on request.
  const [geo, setGeo] = React.useState(null);
  React.useEffect(() => { setGeo(null); }, [typed]);
  const anywhere = async () => {
    setGeo({ busy: true });
    const hits = await geocodeAddress(typed, { limit: 6 });
    if (input.current?.value.trim() === typed) setGeo({ hits });
  };
  const canAnywhere = typed.length >= 3 && !question && !geo && !rows.some((r) => r.vm?.kind === 'places' || r.it);

  const submit = (e) => {
    e.preventDefault();
    if (!typed) { if (query) leave(() => onSearch({ kind, q: '' })); return; }
    if (question || !rows.length) { ask(); return; }
    addRecentText(typed);
    const spot = kind !== 'places' && !rows.some((r) => r.vm?.kind === kind) && found.find((it) => it.type === 'place' || it.type === 'near');
    if (spot) { around(spot); return; }
    const land = found[0]?.type === 'country' && foldName(found[0].name) === foldName(typed) ? found[0] : null;
    if (land) { toCountry(land.cc); return; }
    leave(() => onSearch({ kind, q: typed }));
  };

  // The arrows walk the rows from the field and back into it.
  const walk = (e) => {
    // The field's ring is for the keyboard: a tap shows its caret alone.
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) panel.current?.classList.add('is-keyed');
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = [input.current, ...panel.current.querySelectorAll('.xf-hits .xf-rowhit[href], .xf-hits .is-plain, .xf-hits .is-ask, .xf-last .xf-rowhit')];
    const i = all.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  };

  const [locating, setLocating] = React.useState('');
  const here = () => {
    setLocating('busy');
    locate(t).then((p) => around(p), (err) => setLocating(err.message));
  };
  const seen = React.useMemo(() => readSeen().slice(0, SEEN).map((x) => ({
    ...x, country: countryName(x.cc, '', lang), rating: x.score == null ? null : { score: x.score },
    photo: null, line: null, ...(x.kind === 'places' ? placeOf(x.id, x.name) : { place: null }),
  })), [lang, placeOf]);
  const recent = React.useMemo(() => readRecent(), []);
  const recentName = (it) => (it.type === 'near' ? nearLabel(t, lang, it.name, featureWords(it)) : areaName(it));

  const askRow = typed && <AskRow key="ask" text={typed} order={question || !rows.length ? 0 : rows.length} onClick={ask} />;
  const askFirst = question || !rows.length;
  const shift = askFirst ? 1 : 0;

  return createPortal(
    <div className="xf-find" role="dialog" aria-modal="true" aria-label={t('xf.search')} ref={panel} onKeyDown={walk}
      onClick={(e) => { if (e.target === e.currentTarget) leave(); }}>
      <form className="xf-findbar" role="search" onSubmit={submit}>
        <Pressable type="button" ref={back} className="xf-back" aria-label={t('pt.back')} onClick={() => leave()}><Ic n="back" size={21} w={2.5} /></Pressable>
        <label className="xf-ask">
          <input ref={input} type="search" value={text} placeholder={t('xf.search')} aria-label={t('xf.search')} enterKeyHint="search"
            autoComplete="off" spellCheck={false} onChange={(e) => setText(e.target.value)} />
          <Pressable type="submit" className="xf-go" aria-label={t('dock.title')}><Ic n="search" size={21} w={2.6} /></Pressable>
        </label>
      </form>
      <div className="xf-found">
        <p className="sr-only" role="status">{typed ? t(countKey(lang, rows.length, 'search.oneSuggestion', 'search.nSuggestions'), { n: rows.length }) : ''}</p>
        {typed ? (
          <div className="xf-hits">
            {askFirst && askRow}
            {rows.map((r, i) => (r.vm
              ? <div key={r.key} style={{ '--i': i + shift }}><FrontRow vm={r.vm} prefix={t(frontKind(r.vm.kind).labelKey)} onOpen={open} /></div>
              : (
                <PlainRow key={r.key} order={i + shift} icon={r.it.type === 'near' ? 'aim' : r.it.type === 'feature' ? 'search' : 'pin'} cc={r.it.cc}
                  title={r.it.type === 'near' ? nearLabel(t, lang, r.it.name, featureWords(r.it))
                    : r.it.type === 'country' && !r.it.tokens?.length ? t('xf.kindOnly', { country: r.it.name }) : areaName(r.it)}
                  sub={r.it.type === 'country' ? t(frontKind(kind).labelKey) : r.it.type === 'region' ? (r.it.cc ? countryName(r.it.cc, '', lang) : t('search.subRegionAny'))
                    : r.it.type === 'feature' ? t('search.subFeature') : countryName(r.it.cc, '', lang)}
                  onClick={() => pick(r.it)} />
              )))}
            {canAnywhere && <PlainRow order={rows.length + shift} icon="pin" title={t('places.searchAny', { q: typed })} onClick={anywhere} />}
            {geo?.busy && <PlainRow order={0} icon="pin" title={t('places.searchingAny')} busy />}
            {(geo?.hits || []).map((h, i) => {
              const { title, rest: more } = geoLines(h);
              return <PlainRow key={`${h.lat},${h.lon}`} order={i} icon="aim" title={nearLabel(t, lang, title)} sub={more} cc={h.iso2} onClick={() => around({ name: title, lat: h.lat, lon: h.lon, cc: h.iso2 || '' })} />;
            })}
            {geo?.hits && !geo.hits.length && <p className="xf-note" role="status">{t('places.anywhereNone')}</p>}
            {!askFirst && askRow}
          </div>
        ) : (
          <>
            <h2>{t('xf.in')}</h2>
            <FrontMinis label={t('xf.in')} onPick={(key) => { noteLanding(); leave(() => onPickCategory?.(key, undefined)); }} />
            {seen.length > 0 && <h2>{t('xf.last')}</h2>}
            {seen.length > 0 && (
              <div className="xf-last">
                {seen.map((m) => <FrontRow key={`${m.kind}:${m.id}`} vm={m} prefix={t(frontKind(m.kind).labelKey)} onOpen={open} />)}
              </div>
            )}
            <h2>{t('xf.ideas')}</h2>
            <div className="xf-doors">
              {typeof navigator !== 'undefined' && navigator.geolocation && (
                <Pressable className="xf-door" aria-busy={locating === 'busy' || undefined} onClick={here}><Ic n="aim" size={18} w={2.2} />{t('places.useMyLocation')}</Pressable>
              )}
              {recent.map((it) => <Pressable key={it.key} className="xf-door" onClick={() => pick(it)}><Ic n="search" size={18} w={2.2} />{recentName(it)}</Pressable>)}
              {kind === 'places' && filters.shortcuts.map((s) => (
                <Pressable key={s.id} className="xf-door" aria-pressed={s.on} onClick={() => leave(() => filters.applyShortcut(s.id, !s.on))}>{s.label}</Pressable>
              ))}
            </div>
            {locating && locating !== 'busy' && <p className="xf-note" role="status">{t(locating)}</p>}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

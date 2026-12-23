/*
 * Explore's bar (K1, the final round): the search field, the Filter button
 * and, on a computer, the Map button. It lives in the app's top bar, so it
 * stands over both browse tabs, never scrolls away and floats over the map.
 *
 *   under it   the six kinds as a small row, once the tiles have scrolled
 *              away, and always over the map
 *   at the foot of a phone or tablet: the dark Map button, at the same moment
 *   the field  opens the search screen (search/FindScreen.jsx); it shows the
 *              name the list is narrowed to
 *
 * The small row and the Map button hang outside the bar's own box, so the bar
 * keeps one height (--filter-h) and the list under it never moves.
 *
 *   head                     the app header, from 1024 px
 *   places                   the tab on screen is Explore's places
 *   onSearch({ kind, q })    App's search for a kind (dockSearch)
 *   onPickCategory(key, cc)  App's door to a kind, the country travelling
 *   onOpenPlace(id)          App's door to a place's page
 */
import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useHasHeader } from '../../hooks/useIsDesktop.js';
import { useI18n } from '../../i18n/index.jsx';
import { setAskScene } from '../ask/askContext.js';
import { closeMap, noteLanding, openFind, openMap, useFront } from '../explore/front/frontStore.js';
import { Ic } from '../explore/front/icons.jsx';
import { FRONT_KINDS } from '../explore/front/kinds.js';
import { prefetchFrontMap } from '../explore/front/mapLazy.js';
import { FrontMinis } from '../explore/front/Tiles.jsx';
import { openFilters } from '../filters/filtersStore.js';
import '../../styles/99-explore-f.css';

const loadFind = () => import('../search/FindScreen.jsx');
const FindScreen = React.lazy(() => loadFind().then((m) => ({ default: m.FindScreen })));

/** The one country the list is narrowed to, read from the address the tab
 *  keeps (places `xc`, another kind `fc`), so a kind change keeps it. */
function oneCountry(places) {
  try {
    const v = new URLSearchParams(window.location.search).get(places ? 'xc' : 'fc') || '';
    const not = places && new URLSearchParams(window.location.search).get('xo') === '1';
    return /^[A-Z]{2}$/.test(v) && !not ? v : '';
  } catch { return ''; }
}

export function ExploreBand({ head = null, places, onSearch, onPickCategory, onOpenPlace }) {
  const { t } = useI18n();
  const wide = useHasHeader();
  const front = useFront();
  const { past, map, lifted, find, count, query } = front;
  // Composed trips (cat=trips) are none of the six: no kind is on, no filter.
  const kind = places ? 'places' : front.kind;
  const listed = FRONT_KINDS.some((k) => k.key === kind);
  const ref = React.useRef(null);

  // Every page under the top bar stands at its height. App keeps that with a
  // ResizeObserver, which lands a frame late; written here before paint, the
  // bar and the tab land together.
  const hasHead = Boolean(head);
  React.useLayoutEffect(() => {
    const bar = ref.current?.closest('.top-bar');
    if (bar) document.documentElement.style.setProperty('--filter-h', `${bar.offsetHeight}px`);
  }, [hasHead, wide]);
  React.useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('has-front');
    return () => root.classList.remove('has-front');
  }, []);
  React.useEffect(() => { setAskScene({ kind, map, lifted }); }, [kind, map, lifted]);

  const pickKind = (key) => {
    if (key === kind) return;
    noteLanding();
    onPickCategory?.(key, oneCountry(places));
  };
  const toggleMap = () => (map ? closeMap() : openMap());
  const mapDoor = { onClick: toggleMap, onPointerEnter: prefetchFrontMap, onFocus: prefetchFrontMap };

  return (
    <>
      {head}
      <div ref={ref} className={`xf-band${past ? ' is-past' : ''}${map ? ' is-map' : ''}`}>
        <div className="xf-bar">
          <Pressable className={`xf-ask${query ? ' has-words' : ''}`} aria-haspopup="dialog" aria-expanded={find}
            aria-label={query ? `${t('xf.search')}: ${query}` : undefined}
            onPointerEnter={() => { loadFind(); }} onClick={openFind}>
            <span>{query || t('xf.search')}</span><i aria-hidden="true"><Ic n="search" size={21} w={2.6} /></i>
          </Pressable>
          {listed && (
            <Pressable className={`xf-filter${count ? ' is-on' : ''}`} data-filters-door aria-haspopup="dialog"
              aria-label={count ? t('xf.filterOn', { n: count }) : undefined} onClick={(e) => openFilters({ opener: e.currentTarget })}>
              {count ? null : <Ic n="sliders" size={20} w={2.3} />}{t('xf.filter')}{count ? <b>{count}</b> : null}
            </Pressable>
          )}
          {wide && listed && (
            <Pressable className="xf-pill is-bar" {...mapDoor}>
              <Ic n={map ? 'list' : 'map'} size={19} w={2.2} />{t(map ? 'explore.viewList' : 'explore.viewMap')}
            </Pressable>
          )}
        </div>
        <FrontMinis className="is-folded" current={kind} onPick={pickKind} hidden={!past && !map} />
        {!wide && listed && (
          <Pressable className="xf-pill is-float" inert={!past || map ? '' : undefined} {...mapDoor}>
            <Ic n="map" size={19} w={2.2} />{t('explore.viewMap')}
          </Pressable>
        )}
      </div>
      {find && (
        <React.Suspense fallback={null}>
          <FindScreen kind={listed ? kind : 'places'} query={query} onSearch={onSearch} onPickCategory={onPickCategory} onOpenPlace={onOpenPlace} />
        </React.Suspense>
      )}
    </>
  );
}

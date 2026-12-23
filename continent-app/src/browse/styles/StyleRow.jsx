import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSettings } from '../../components/SettingsLine.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { MAX_STYLES } from '../../lib/travelStyles.js';
import { styleName } from './styleBits.jsx';
import { openStyleSheet } from './styleSheetStore.js';
import { Ico } from './sheet/SheetIcons.jsx';
import { loadPane } from './sheet/loadPane.js';
import { baseOf, draftOf, isAdapted, isDefault } from './sheet/sheetDraft.js';
import { useHasGroups } from './sheet/useHasGroups.js';
import { StyleLines, StyleThumb, bedLine, eatWord, faceOf } from './sheet/styleWords.jsx';
import '../../styles/99-explore-styles.css';

const GroupStyleRow = lazy(() => import('./sheet/GroupStyles.jsx').then((m) => ({ default: m.GroupStyleRow })));

/**
 * The styles above Explore's list (K1, final round, owner notes 97 to 100).
 * The card in use stands first, ringed, with the figure of who comes, the
 * bed and the table, so the prices under it say what they mean. Another card
 * is one tap: it takes the first place at once and the prices follow through
 * the store every screen shares (ts.switchTo). The card in use opens the
 * style sheet; the plus starts a new style.
 *
 *   <StyleRow />        the bleeding row; --xs2-gutter is the page's gutter
 *   <StyleRow wide />   without the bleed, beside a heading on a computer
 *
 * With no style yet the first card says what the prices are based on
 * ("Standaard", or "Eigen keuze" once something was changed), in the same
 * dress, and the plus carries its words.
 */
export function StyleRow({ wide = false }) {
  const { t } = useI18n();
  const ts = useSettings()?.travelStyles;
  const choices = useFirstRun()?.choices;
  const withGroups = useHasGroups();
  const rowRef = useRef(null);
  // Explore keeps its last whole answer while a re-price runs, so the store
  // reaches this row late: the tapped card moves now, the prices follow.
  const [picked, setPicked] = useState('');
  const [moves, setMoves] = useState(0);
  const base = baseOf(ts);
  const settled = picked && base?.id === picked && !ts?.held;
  useEffect(() => { if (settled) setPicked(''); }, [settled]);
  useEffect(() => {
    const id = setTimeout(() => { loadPane().catch(() => {}); }, 1500);
    return () => clearTimeout(id);
  }, []);
  useLayoutEffect(() => {
    if (moves) rowRef.current?.scrollTo?.({ left: 0 });
  }, [moves]);

  if (!ts || !choices) return null;
  const list = ts.list;
  const chosen = picked ? list.find((s) => s.id === picked) : null;
  const on = chosen || base;
  const live = chosen || draftOf(base, choices);
  const name = !on ? t(isDefault(choices) ? 'xst.default' : 'xst.own')
    : !chosen && isAdapted(base, choices) ? t('xst.adapted', { name: styleName(t, on) }) : styleName(t, on);
  const words = (style, n) => ({ name: n, bed: bedLine(t, style.stay), eat: eatWord(t, style.lifestyle) });
  const use = (id) => { setPicked(id); setMoves((n) => n + 1); ts.switchTo(id); };

  return (
    <div ref={rowRef} className={`xs2-row${wide ? ' is-wide' : ''}${moves ? ' is-switched' : ''}`} role="group" aria-label={t('xst.yours')}>
      <Pressable key={`on-${on?.id || ''}`} className="xs2-card is-on" haptic="tick" aria-haspopup="dialog"
        aria-label={t('xst.openAria', words(live, name))} onPointerDown={loadPane} onClick={() => openStyleSheet()}>
        <StyleThumb kind={faceOf(live)} />
        <StyleLines t={t} name={name} style={live} />
        <Ico k="chev" size={17} w={2.8} className="xs2-card-go" />
      </Pressable>
      {list.filter((s) => s.id !== on?.id).map((s) => (
        <Pressable key={s.id} className="xs2-card" haptic="confirm" aria-label={t('xst.useAria', words(s, styleName(t, s)))} onClick={() => use(s.id)}>
          <StyleThumb kind={faceOf(s)} />
          <StyleLines t={t} name={styleName(t, s)} style={s} />
        </Pressable>
      ))}
      {withGroups && <Suspense fallback={null}><GroupStyleRow /></Suspense>}
      {list.length < MAX_STYLES && (
        <Pressable className={`xs2-card is-new${list.length ? '' : ' has-word'}`} haptic="tick" aria-haspopup="dialog"
          aria-label={list.length ? t('xst.new') : undefined} onPointerDown={loadPane} onClick={() => openStyleSheet({ make: true })}>
          <Ico k="plus" size={24} w={2.6} />
          {!list.length && <span>{t('studio.makeYours')}</span>}
        </Pressable>
      )}
    </div>
  );
}

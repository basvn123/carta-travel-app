import React from 'react';
import { useI18n } from '../i18n/index.jsx';
import { useSettings } from './SettingsLine.jsx';
import { Pressable } from './ui/Pressable.jsx';
import { HouseIcon } from './HouseIcons.jsx';
import { openStudio } from '../browse/styles/studioDoors.js';
import { styleGlyph, styleName } from '../browse/styles/styleBits.jsx';

/**
 * The Style button (K1, reel tabs v2; owner 2026-12-01 after checkpoint D1,
 * and his note 15 on checkpoint F, which replaced the half circle at the
 * screen's edge): one floating capsule that holds the icon and the word,
 * at the right of a page; the one door to the Style Studio there. With a
 * style chosen the capsule is terracotta and shows that style's own glyph
 * in cream; with none it is cream with an ink icon. Never white, no
 * tick badge. Always the same size and place, whatever the style is called:
 * the name is in the accessible name and one tap away in the Studio.
 *
 * The page that mounts it is positioned, and sets --style-tab-top so the tab
 * sits as high as it goes without touching what stands above it.
 *
 *   styleId   on a Plan question: the trip's own style ('' for none), which
 *             may differ from the app's while it is held for this trip.
 *             Left out, the tab shows the app's active style.
 */
export function StyleTab({ className = '', styleId = undefined }) {
  const { t } = useI18n();
  const ts = useSettings()?.travelStyles || null;
  if (!ts) return null;
  const st = styleId === undefined ? ts.active || null : (ts.list || []).find((x) => x.id === styleId) || null;
  const Glyph = st ? styleGlyph(st) : HouseIcon.style;
  return (
    <Pressable className={`style-tab${st ? ' is-set' : ''}${className ? ` ${className}` : ''}`} haptic="tick"
      aria-label={t('styles.tabAria', { name: st ? styleName(t, st) : t('pf.style.none') })}
      onClick={() => openStudio(ts)}>
      <span className="style-tab-icon" aria-hidden="true"><Glyph size={24} /></span>
      <span className="style-tab-word">{t('styles.tab')}</span>
    </Pressable>
  );
}

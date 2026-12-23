/*
 * ScoreArch (K1, Explore's final round, owner note 95): the Score as the
 * logo's arch in honey. It stands top left on a place's picture, at the same
 * spot on every card, row, pin and page. Three honeys by the figure (from 9,
 * from 8, below), one decimal in the reader's own notation, "10" bare.
 *
 *   <ScoreArch rating={place.rating} />            on a card's photo
 *   <ScoreArch rating={r} size="sm" />             on a row's photo or a pin
 *   <ScoreArch rating={r} size="xl" onClick={...} />  on a page's pane, opens why
 *
 * What the old plate said in words is in its name: "about 8.1" for an
 * estimated score and the band word. No score draws nothing.
 * Styles: src/styles/99-explore-base.css.
 */
import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { ratingWords } from '../../lib/rating.js';
import { archFigure, archTone } from '../../lib/scoreArch.js';

export function ScoreArch({ rating, value, size = 'md', onClick, className = '' }) {
  const { t, lang } = useI18n();
  const r = rating !== undefined ? rating : (Number.isFinite(value) ? { score: value } : null);
  if (!r || r.unscored) return null;
  const w = ratingWords(r, t);
  if (!w) return null;
  const n = Number(w.figure);
  const name = w.word ? `${t('score.aria', { n: w.shown })}, ${w.word}` : t('score.aria', { n: w.shown });
  const cls = ['xs-arch', size !== 'md' && `is-${size}`, archTone(n), className].filter(Boolean).join(' ');
  const fig = <span aria-hidden="true">{archFigure(n, lang)}</span>;
  if (onClick) return <button type="button" className={cls} aria-label={name} data-score={w.figure} onClick={onClick}>{fig}</button>;
  return <span className={cls} role="img" aria-label={name} data-score={w.figure}>{fig}</span>;
}

/*
 * Guide (K1, Explore's final round, owner notes 94 to 98): the little clay
 * guide who answers questions, standing in a lit doorway. A figure, never a
 * sparkle or an "AI" mark. Decorative: the button around it says "Ask Viantra".
 *
 *   <Guide />                 68 px button's figure (62 px disc)
 *   <Guide size="sm" />       beside a name, 38 px
 *   <Guide size="xl" />       the chat's welcome, no disc
 *   <Guide size="sm" thinking />   swings its lamp while an answer is made
 *
 * Styles: src/styles/99-explore-base.css. Picture: assets/clay2/guide.webp.
 */
import React from 'react';
import figure from '../../assets/clay2/guide.webp';

export function Guide({ size = 'md', thinking = false, className = '' }) {
  const cls = ['xs-guide', size !== 'md' && `is-${size}`, thinking && 'is-thinking', className].filter(Boolean).join(' ');
  return (
    <span className={cls} aria-hidden="true">
      <i className="xs-guide-door" />
      <span className="xs-guide-fig">
        <img src={figure} alt="" width="517" height="620" decoding="async" draggable="false" />
        <u /><u />
      </span>
    </span>
  );
}

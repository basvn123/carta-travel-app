import React from 'react';
import solo from '../../assets/styles/solo.webp';
import couple from '../../assets/styles/couple.webp';
import family from '../../assets/styles/family.webp';
import friends from '../../assets/styles/friends.webp';
import group from '../../assets/styles/group.webp';
import { coverKind } from './studioSteps.js';

/**
 * The covers of the travel styles (K1 round 4, comp v9, owner note 65):
 * five clay still lifes of travel objects, one by the style's party (solo,
 * couple, family, friends, a group's style; studioSteps.js coverKind). The
 * objects stand on the right, so a card's words sit on the empty left and
 * never cross them. Sources: src/assets/styles/README.md (generated
 * objects, no places, no people). Decorative: the empty alt and
 * aria-hidden, the card around it says what the style is.
 *
 *   <StyleCover style={style} />     fills its positioned parent
 *   <StyleCover kind="group" />      a named cover
 *   <StyleCover tone="mist" />       no style at hand: the tone's template
 *
 * `mark` is kept for the callers of the drawn covers (comp v8) and has no
 * effect now.
 */
const COVERS = { solo, couple, family, friends, group };
/** A tone's template (lib/travelStyles.js TEMPLATES), for callers that
 *  pass only the tone. */
const KIND_OF_TONE = { sun: 'solo', umber: 'couple', sea: 'family', lagoon: 'friends', mist: 'group' };

// eslint-disable-next-line no-unused-vars -- `mark` stays in the props for its callers
export function StyleCover({ style = null, kind = '', tone = 'umber', mark = true, className = '' }) {
  const k = (COVERS[kind] && kind) || coverKind(style) || KIND_OF_TONE[tone] || 'couple';
  return (
    <span className={`scv is-${k}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <img className="scv-img" src={COVERS[k]} alt="" width="960" height="640" decoding="async" draggable="false" />
    </span>
  );
}

/**
 * The empty page's picture: three covers fanned out, the front one with a
 * luggage tag that holds a euro. Still; it settles in once.
 */
export function StyleFan() {
  return (
    <span className="sst-fan" aria-hidden="true">
      <span className="sst-fan-card is-back"><StyleCover kind="friends" /></span>
      <span className="sst-fan-card is-mid"><StyleCover kind="couple" /></span>
      <span className="sst-fan-card is-front">
        <StyleCover kind="solo" />
        <svg className="sst-fan-tag" viewBox="0 0 58 84" focusable="false">
          <path className="sst-tag-string" d="M29 2 C 18 2, 16 14, 26 18" />
          <path className="sst-tag-body" d="M8 18h42v58a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" />
          <circle className="sst-tag-hole" cx="29" cy="28" r="4" />
          <circle className="sst-tag-coin" cx="29" cy="50" r="9" />
          <path className="sst-tag-euro" d="M33 46.5a4.6 4.6 0 1 0 0 7M24.6 49h6M24.6 51.6h6" />
          <path className="sst-tag-lines" d="M16 66h26M16 73h16" />
        </svg>
      </span>
    </span>
  );
}

/** The Extra's screen's picture (comp v8 F8): a postcard, a shopping bag
 *  with a euro and a jar of coins on a shadow, drawn. */
export function ExtrasArt() {
  return (
    <svg className="sst-bag" viewBox="0 0 250 132" aria-hidden="true" focusable="false">
      <ellipse className="sst-bag-shadow" cx="125" cy="122" rx="104" ry="9" />
      <g className="sst-bag-lift">
        <g transform="rotate(-10 78 60)">
          <rect className="sst-bag-card" x="40" y="20" width="76" height="52" rx="6" />
          <rect className="sst-bag-sky" x="46" y="26" width="34" height="40" rx="3" />
          <circle className="sst-bag-sun" cx="68" cy="38" r="6" />
          <path className="sst-bag-hill" d="M46 56c8-6 16-2 22-6s8-2 12 0v10H46z" />
          <path className="sst-bag-lines" d="M86 32h22M86 40h18M86 48h20" />
          <rect className="sst-bag-stamp" x="96" y="54" width="12" height="12" rx="2" />
        </g>
        <path className="sst-bag-body" d="M88 52h74l-6 70H94z" />
        <path className="sst-bag-rim" d="M88 52h74l-2 12H90z" />
        <path className="sst-bag-handle" d="M106 52v-8a19 19 0 0 1 38 0v8" />
        <circle className="sst-bag-disc" cx="125" cy="90" r="13" />
        <path className="sst-bag-euro" d="M130 85a6.5 6.5 0 1 0 0 10M118.5 88.5h8M118.5 91.5h8" />
        <rect className="sst-bag-jar" x="172" y="62" width="44" height="60" rx="10" />
        <rect className="sst-bag-lid" x="168" y="54" width="52" height="12" rx="4" />
        <circle className="sst-bag-coin" cx="186" cy="104" r="7" />
        <circle className="sst-bag-coin is-2" cx="200" cy="110" r="7" />
        <circle className="sst-bag-coin is-3" cx="194" cy="94" r="7" />
      </g>
    </svg>
  );
}

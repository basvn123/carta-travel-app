/*
 * The house icon set (G1, house style 2026-11, DESIGN.md "Icons"): drawn on a
 * 24 px grid with a 1.75 stroke, square caps and mitred joins, to sit beside
 * Overpass. Generated once from the chosen prototype's drawings; edit a path
 * here by hand from now on. Every glyph inherits currentColor and is
 * decorative (aria-hidden): the control around it carries the name. Use them
 * through the kit's Icon wrapper:
 *
 *   <Icon as={HouseIcon.signpost} size="md" />
 *
 * No sparkle and no "AI" tag (Ask Viantra says in words what it does), no globe for countries
 * (borders), no compass rose, no plane with a dashed trail.
 */
import React from 'react';

function glyph(name, body) {
  function G({ size = 20, className = '' }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="miter"
        className={`hs-icon hs-icon-${name}${className ? ` ${className}` : ''}`}
        aria-hidden="true" focusable="false">
        {body}
      </svg>
    );
  }
  G.displayName = `HouseIcon(${name})`;
  return G;
}

/*
 * The cut-paper glyphs of the dock (K1, reel tabs v2, checkpoint B): solid
 * shapes, not strokes, so a place reads at 24 px under a thumb. Their parts:
 * .hs-fill is the shape, .hs-fill-2 the thing behind it at a third of the
 * ink, .hs-cut a line cut through the shape in the colour of the ground it
 * sits on. That ground changes (paper, the capsule's tint), so the cut reads
 * --icon-cut from whatever holds the icon.
 */
const CUT = { stroke: 'var(--icon-cut, var(--surface))' };
const fill = { className: 'hs-fill', fill: 'currentColor' };
const fill2 = { className: 'hs-fill-2', fill: 'currentColor', fillOpacity: 0.32 };
const cut = { className: 'hs-cut', style: CUT, strokeWidth: 1.6, strokeLinecap: 'round' };

const line = { className: 'hs-stroke', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' };

function solid(name, body) {
  function S({ size = 24, className = '' }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="none"
        className={`hs-icon hs-icon-solid hs-icon-${name}${className ? ` ${className}` : ''}`}
        aria-hidden="true" focusable="false">
        {body}
      </svg>
    );
  }
  S.displayName = `HouseIcon(${name})`;
  return S;
}

export const HouseIcon = {
  dockHome: solid('dockHome', <><path {...fill} fillRule="evenodd" d="M10.9 3.1a1.8 1.8 0 0 1 2.2 0l7.2 5.8c.45.36.7.9.7 1.47V19a2.3 2.3 0 0 1-2.3 2.3H5.3A2.3 2.3 0 0 1 3 19v-8.63c0-.57.26-1.1.7-1.47zM9.5 21.3h5v-5.2a2.5 2.5 0 0 0-5 0z" /></>),
  // Explore is a folded map: a signpost read as swap arrows at dock size.
  dockExplore: solid('dockExplore', <><path {...fill} d="M3 7.1c0-.5.3-.9.8-1.1l4.4-1.6c.5-.2 1-.2 1.5 0l4.6 1.7c.3.1.6.1.9 0l3.9-1.5A1.4 1.4 0 0 1 21 5.9v10.9c0 .5-.3.9-.8 1.1l-4.4 1.7c-.5.2-1 .2-1.5 0l-4.6-1.7a1.3 1.3 0 0 0-.9 0l-3.9 1.5A1.4 1.4 0 0 1 3 18.1z" /><path {...cut} d="M9 5.4v12M15 6.8v12" /></>),
  dockFriends: solid('dockFriends', <><circle {...fill2} cx="16.6" cy="7.9" r="3" /><path {...fill2} d="M15.2 12.4c3.5-.3 6.3 1.9 6.3 5.3v.7a1.4 1.4 0 0 1-1.4 1.4h-3.6z" /><circle {...fill} cx="8.9" cy="7.3" r="3.8" /><path {...fill} d="M2.5 18.4c0-3.5 2.8-5.9 6.4-5.9s6.4 2.4 6.4 5.9v.3a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5z" /></>),
  dockTrips: solid('dockTrips', <><path {...fill} d="M4.6 5h14.8A1.6 1.6 0 0 1 21 6.6v2.5a.6.6 0 0 1-.4.56 2.5 2.5 0 0 0 0 4.68.6.6 0 0 1 .4.56v2.5a1.6 1.6 0 0 1-1.6 1.6H4.6A1.6 1.6 0 0 1 3 17.4v-2.5a.6.6 0 0 1 .4-.56 2.5 2.5 0 0 0 0-4.68.6.6 0 0 1-.4-.56V6.6A1.6 1.6 0 0 1 4.6 5z" /><path {...cut} d="M14.8 7.7v1.1M14.8 11.45v1.1M14.8 15.2v1.1" /><path {...cut} d="M6.9 10.2h4.4M6.9 13.8h2.6" /></>),
  dockPlus: solid('dockPlus', <><path className="hs-stroke" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" d="M12 5.2v13.6M5.2 12h13.6" /></>),
  profile: solid('profile', <><circle {...fill} cx="12" cy="7.6" r="4.4" /><path {...fill} d="M3.8 19.2c0-3.8 3.7-6.2 8.2-6.2s8.2 2.4 8.2 6.2a1.9 1.9 0 0 1-1.9 1.9H5.7a1.9 1.9 0 0 1-1.9-1.9z" /></>),
  // Plan home (K1, reel tabs v2, checkpoint C): the Style tab, the quick
  // starts and the typed sheet's chips, in the dock's cut-paper hand.
  style: solid('style', <><rect {...fill2} x="3" y="5.1" width="18" height="2.4" rx="1.2" /><rect {...fill2} x="3" y="10.8" width="18" height="2.4" rx="1.2" /><rect {...fill2} x="3" y="16.5" width="18" height="2.4" rx="1.2" /><circle {...fill} cx="15.6" cy="6.3" r="3" /><circle {...fill} cx="8.2" cy="12" r="3" /><circle {...fill} cx="13.4" cy="17.7" r="3" /></>),
  surprise: solid('surprise', <><path {...fill} fillRule="evenodd" transform="rotate(-12 12 12)" d="M7.2 3.6h9.6a3.6 3.6 0 0 1 3.6 3.6v9.6a3.6 3.6 0 0 1-3.6 3.6H7.2a3.6 3.6 0 0 1-3.6-3.6V7.2a3.6 3.6 0 0 1 3.6-3.6zM6.4 7.9a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM14.6 7.9a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM10.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM6.4 16.1a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM14.6 16.1a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z" /></>),
  like: solid('like', <><rect {...fill} x="6.9" y="2.6" width="2.4" height="5" rx="1.2" /><rect {...fill} x="14.7" y="2.6" width="2.4" height="5" rx="1.2" /><path {...fill} d="M5.6 5h12.8A2.6 2.6 0 0 1 21 7.6v10.8a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 18.4V7.6A2.6 2.6 0 0 1 5.6 5z" /><path {...cut} d="M12 10.3v6.4M8.8 13.5h6.4" /></>),
  whenDates: solid('whenDates', <><rect {...fill} x="6.9" y="2.6" width="2.4" height="5" rx="1.2" /><rect {...fill} x="14.7" y="2.6" width="2.4" height="5" rx="1.2" /><path {...fill} d="M5.6 5h12.8A2.6 2.6 0 0 1 21 7.6v10.8a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 18.4V7.6A2.6 2.6 0 0 1 5.6 5z" /><path {...cut} strokeLinejoin="round" d="M8.2 13.9l2.6 2.6 5-5.2" /></>),
  arrow: solid('arrow', <><path className="hs-stroke" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="M4.5 12h14M13 6.2l5.8 5.8-5.8 5.8" /></>),
  pinSolid: solid('pinSolid', <><path {...fill} fillRule="evenodd" d="M12 2.2a7.4 7.4 0 0 1 7.4 7.4c0 4.6-4.3 9.2-6.3 11.5a1.5 1.5 0 0 1-2.2 0C8.9 18.8 4.6 14.2 4.6 9.6A7.4 7.4 0 0 1 12 2.2zm0 4.5a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z" /></>),
  moreSolid: solid('moreSolid', <><circle {...fill} cx="5" cy="12" r="2.2" /><circle {...fill} cx="12" cy="12" r="2.2" /><circle {...fill} cx="19" cy="12" r="2.2" /></>),
  // A chosen style on the Style tab, by who comes (styleBits styleGlyph):
  // one person is `profile`, friends and a group are `dockFriends`.
  heartSolid: solid('heartSolid', <><path {...fill} d="M12 20.6c-.4 0-.8-.15-1.1-.42C7.2 16.9 3 13.3 3 9.2a5 5 0 0 1 5-5c1.6 0 3 .76 4 1.95A5.2 5.2 0 0 1 16 4.2a5 5 0 0 1 5 5c0 4.1-4.2 7.7-7.9 10.98-.3.27-.7.42-1.1.42z" /></>),
  family: solid('family', <><circle {...fill2} cx="16.8" cy="6.6" r="3" /><path {...fill2} d="M11.6 17.4c0-3 2.3-5 5.2-5s5.2 2 5.2 5v1a1.4 1.4 0 0 1-1.4 1.4H13a1.4 1.4 0 0 1-1.4-1.4z" /><circle {...fill} cx="7.4" cy="6.4" r="3.4" /><path {...fill} d="M2 17.6c0-3.2 2.4-5.4 5.4-5.4s5.4 2.2 5.4 5.4v.8a1.4 1.4 0 0 1-1.4 1.4H3.4A1.4 1.4 0 0 1 2 18.4z" /><circle {...fill} cx="15.4" cy="15.6" r="2.3" /><path {...fill} d="M11.9 21.4c0-2 1.6-3.3 3.5-3.3s3.5 1.3 3.5 3.3z" /></>),
  // The Plan question flow (K1, reel tabs v2, checkpoint D1): one glyph an
  // answer, ported from the approved comp sheets (comp/icons, icons-z wins).
  bookedTravel: solid('bookedTravel', <><path {...fill} transform="rotate(45 12 12)" d="M12 1.8c1 0 1.7.9 1.7 2.1v4.7l7.3 4.5a1 1 0 0 1 .5.86v.84a.6.6 0 0 1-.78.57L13.7 13.3v4.2l1.9 1.5a1 1 0 0 1 .4.8v.7a.6.6 0 0 1-.76.58L12 20.2l-3.24.88A.6.6 0 0 1 8 20.5v-.7a1 1 0 0 1 .4-.8l1.9-1.5v-4.2l-7.02 2.07a.6.6 0 0 1-.78-.57v-.84a1 1 0 0 1 .5-.86l7.3-4.5V3.9c0-1.2.7-2.1 1.7-2.1z" /></>),
  bookedSleep: solid('bookedSleep', <><rect {...fill2} x="5.4" y="7" width="13.2" height="6" rx="1.6" /><rect {...fill} x="7" y="9.2" width="4.4" height="3.2" rx="1.2" /><rect {...fill} x="12.6" y="9.2" width="4.4" height="3.2" rx="1.2" /><path {...fill} d="M4.4 12.2h15.2A2.4 2.4 0 0 1 22 14.6v3.2a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-3.2a2.4 2.4 0 0 1 2.4-2.4z" /><rect {...fill} x="3.2" y="18" width="2.2" height="2.6" rx="1" /><rect {...fill} x="18.6" y="18" width="2.2" height="2.6" rx="1" /></>),
  bookedCar: solid('bookedCar', <><path {...fill2} d="M7.2 5.6h9.6c.7 0 1.33.44 1.57 1.1l1.5 4.1H4.13l1.5-4.1c.24-.66.87-1.1 1.57-1.1z" /><path {...fill} d="M4.6 10.2h14.8a2.6 2.6 0 0 1 2.6 2.6v4a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 16.8v-4a2.6 2.6 0 0 1 2.6-2.6z" /><rect {...fill} x="3.4" y="17" width="3.4" height="3.6" rx="1.2" /><rect {...fill} x="17.2" y="17" width="3.4" height="3.6" rx="1.2" /><path {...cut} d="M5.6 14h2.2M16.2 14h2.2" /></>),
  bookedTickets: solid('bookedTickets', <><path {...fill2} transform="translate(1.2 -2.4) rotate(-18 11 13.5)" d="M4.4 7h13.2A1.4 1.4 0 0 1 19 8.4v2a.5.5 0 0 1-.36.48 2.2 2.2 0 0 0 0 4.24.5.5 0 0 1 .36.48v2a1.4 1.4 0 0 1-1.4 1.4H4.4A1.4 1.4 0 0 1 3 17.6v-2a.5.5 0 0 1 .36-.48 2.2 2.2 0 0 0 0-4.24A.5.5 0 0 1 3 10.4v-2A1.4 1.4 0 0 1 4.4 7z" /><g transform="translate(0 1.4)"><path {...fill} d="M4.4 7h13.2A1.4 1.4 0 0 1 19 8.4v2a.5.5 0 0 1-.36.48 2.2 2.2 0 0 0 0 4.24.5.5 0 0 1 .36.48v2a1.4 1.4 0 0 1-1.4 1.4H4.4A1.4 1.4 0 0 1 3 17.6v-2a.5.5 0 0 1 .36-.48 2.2 2.2 0 0 0 0-4.24A.5.5 0 0 1 3 10.4v-2A1.4 1.4 0 0 1 4.4 7z" /><path {...cut} strokeLinejoin="round" d="M11 9.8l.95 1.95 2.15.3-1.55 1.5.37 2.15L11 14.7l-1.92 1 .37-2.15-1.55-1.5 2.15-.3z" /></g></>),
  whoSolo: solid('whoSolo', <><circle {...fill} cx="8.4" cy="5.8" r="3.4" /><path {...fill} d="M3.2 15.2a5.2 5.2 0 0 1 10.4 0v4.4a1.8 1.8 0 0 1-1.8 1.8H5a1.8 1.8 0 0 1-1.8-1.8z" /><path {...line} d="M18.4 13.2V9.4M16.8 9.4H20" /><rect {...fill} x="15.4" y="12.8" width="6" height="7.6" rx="1.6" /><rect {...fill} x="16" y="19.6" width="1.8" height="2" rx=".9" /><rect {...fill} x="19" y="19.6" width="1.8" height="2" rx=".9" /></>),
  whoCouple: solid('whoCouple', <><path {...fill} d="M12 7.6c-.2 0-.4-.07-.55-.2C10.3 6.4 9 5.4 9 4.1c0-1 .8-1.7 1.7-1.7.5 0 1 .25 1.3.65.3-.4.8-.65 1.3-.65.9 0 1.7.7 1.7 1.7 0 1.3-1.3 2.3-2.45 3.3-.15.13-.35.2-.55.2z" /><circle {...fill} cx="7" cy="10.8" r="2.9" /><circle {...fill} cx="17" cy="10.8" r="2.9" /><path {...fill} d="M2.6 19.3c0-3 2-4.9 4.4-4.9s4.4 1.9 4.4 4.9a1.5 1.5 0 0 1-1.5 1.5H4.1a1.5 1.5 0 0 1-1.5-1.5z" /><path {...fill} d="M12.6 19.3c0-3 2-4.9 4.4-4.9s4.4 1.9 4.4 4.9a1.5 1.5 0 0 1-1.5 1.5h-5.8a1.5 1.5 0 0 1-1.5-1.5z" /></>),
  whoFriends: solid('whoFriends', <><circle {...fill2} cx="5.7" cy="8.2" r="2.6" /><circle {...fill2} cx="18.3" cy="8.2" r="2.6" /><path {...fill2} d="M2 17.6c0-3 1.6-4.9 3.7-4.9s3.7 1.9 3.7 4.9v1.9H3.4A1.4 1.4 0 0 1 2 18.1z" /><path {...fill2} d="M22 17.6c0-3-1.6-4.9-3.7-4.9s-3.7 1.9-3.7 4.9v1.9h6a1.4 1.4 0 0 0 1.4-1.4z" /><circle {...fill} cx="12" cy="8.6" r="3.5" /><path {...fill} d="M5.6 19.4c0-3.4 2.8-5.6 6.4-5.6s6.4 2.2 6.4 5.6a1.5 1.5 0 0 1-1.5 1.5H7.1a1.5 1.5 0 0 1-1.5-1.5z" /></>),
  whoFamily: solid('whoFamily', <><circle {...fill} cx="7" cy="6.2" r="3" /><circle {...fill} cx="17" cy="6.2" r="3" /><path {...fill} d="M2.2 19.3v-4.3c0-2.9 2-4.8 4.8-4.8s4.8 1.9 4.8 4.8v4.3a1.5 1.5 0 0 1-1.5 1.5H3.7a1.5 1.5 0 0 1-1.5-1.5z" /><path {...fill} d="M12.2 19.3v-4.3c0-2.9 2-4.8 4.8-4.8s4.8 1.9 4.8 4.8v4.3a1.5 1.5 0 0 1-1.5 1.5h-6.6a1.5 1.5 0 0 1-1.5-1.5z" /><circle {...cut} cx="12" cy="13.2" r="2.7" /><path {...cut} d="M8.7 20.8v-1.3c0-2.3 1.4-3.8 3.3-3.8s3.3 1.5 3.3 3.8v1.3" /><circle {...fill} cx="12" cy="13.2" r="2.2" /><path {...fill} d="M9.2 19.5c0-2 1.2-3.3 2.8-3.3s2.8 1.3 2.8 3.3v.1a1.2 1.2 0 0 1-1.2 1.2h-3.2a1.2 1.2 0 0 1-1.2-1.2z" /></>),
  whoGroup: solid('whoGroup', <><circle {...fill2} cx="5.3" cy="6" r="2.7" /><circle {...fill2} cx="12" cy="5.2" r="2.7" /><circle {...fill2} cx="18.7" cy="6" r="2.7" /><path {...fill2} d="M2 16c0-3 1.4-5 3.3-5s3.3 2 3.3 5v2H2z" /><path {...fill2} d="M8.7 15.2c0-3 1.4-5 3.3-5s3.3 2 3.3 5v2.8H8.7z" /><path {...fill2} d="M15.4 16c0-3 1.4-5 3.3-5s3.3 2 3.3 5v2h-6.6z" /><circle {...cut} cx="6.9" cy="11.6" r="3.8" /><circle {...cut} cx="17.1" cy="11.6" r="3.8" /><path {...cut} d="M2.2 20c0-2.9 2.1-4.6 4.7-4.6s4.7 1.7 4.7 4.6M12.4 20c0-2.9 2.1-4.6 4.7-4.6s4.7 1.7 4.7 4.6" /><circle {...fill} cx="6.9" cy="11.6" r="3" /><circle {...fill} cx="17.1" cy="11.6" r="3" /><path {...fill} d="M2.2 20c0-2.9 2.1-4.6 4.7-4.6s4.7 1.7 4.7 4.6a1.2 1.2 0 0 1-1.2 1.2H3.4A1.2 1.2 0 0 1 2.2 20z" /><path {...fill} d="M12.4 20c0-2.9 2.1-4.6 4.7-4.6s4.7 1.7 4.7 4.6a1.2 1.2 0 0 1-1.2 1.2h-7a1.2 1.2 0 0 1-1.2-1.2z" /></>),
  prioPrice: solid('prioPrice', <><circle {...fill} cx="9.4" cy="9.4" r="7.2" /><path {...cut} d="M12.3 6.9a3.6 3.6 0 1 0 0 5M5.4 8.3h4.2M5.4 10.5h3.4" /><path {...line} d="M18.6 13.4v7.2M16.2 18.2l2.4 2.4 2.4-2.4" /></>),
  prioBalance: solid('prioBalance', <><path {...fill2} d="M6 6.4l3.4 6.8H2.6z" /><path {...fill2} d="M18 6.4l3.4 6.8h-6.8z" /><rect {...fill} x="4.8" y="5.2" width="14.4" height="2.4" rx="1.2" /><rect {...fill} x="10.9" y="3" width="2.2" height="17" rx="1.1" /><rect {...fill} x="7.6" y="18.8" width="8.8" height="2.6" rx="1.3" /><path {...fill} d="M2.9 13.2h6.2a.6.6 0 0 1 .6.7 3.7 3.7 0 0 1-7.4 0 .6.6 0 0 1 .6-.7z" /><path {...fill} d="M14.9 13.2h6.2a.6.6 0 0 1 .6.7 3.7 3.7 0 0 1-7.4 0 .6.6 0 0 1 .6-.7z" /></>),
  prioComfort: solid('prioComfort', <><rect {...fill} x="5" y="3.6" width="14" height="12" rx="3.2" /><rect {...fill} x="2.2" y="9.4" width="5" height="9.6" rx="2.4" /><rect {...fill} x="16.8" y="9.4" width="5" height="9.6" rx="2.4" /><rect {...fill} x="5" y="13.4" width="14" height="5.6" rx=".5" /><rect {...fill} x="4.6" y="18.4" width="2.4" height="2.8" rx="1" /><rect {...fill} x="17" y="18.4" width="2.4" height="2.8" rx="1" /><path {...cut} strokeLinejoin="round" d="M7.9 10.6v3.4h8.2v-3.4" /></>),
  whenAny: solid('whenAny', <><path {...fill} fillRule="evenodd" d="M9.2 4.6h10a2.2 2.2 0 0 1 2.2 2.2v10.4a2.2 2.2 0 0 1-2.2 2.2h-10c-.6 0-1.2-.25-1.6-.7l-4.7-5.2a2.2 2.2 0 0 1 0-3l4.7-5.2c.4-.45 1-.7 1.6-.7zM14.4 7.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM6.6 10.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z" /><path {...fill} d="M13.6 9.9a.8.8 0 0 1 1.6 0v1.3h1.5a.8.8 0 0 1 0 1.6h-2.3a.8.8 0 0 1-.8-.8z" /></>),
  whenUnsure: solid('whenUnsure', <><rect {...fill} x="6.9" y="2.6" width="2.4" height="5" rx="1.2" /><rect {...fill} x="14.7" y="2.6" width="2.4" height="5" rx="1.2" /><path {...fill} d="M5.6 5h12.8A2.6 2.6 0 0 1 21 7.6v10.8a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 18.4V7.6A2.6 2.6 0 0 1 5.6 5z" /><path {...cut} d="M9.6 11.2a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.2 1-1.2 1.9M12 18.1v.01" /></>),
  wayAny: solid('wayAny', <><path {...line} d="M12 20.6V3.8M12 17.2c0-2.6-1.7-4.2-4.3-4.2H3.8M12 17.2c0-2.6 1.7-4.2 4.3-4.2h3.9" /><path {...line} d="M9.3 6.5L12 3.8l2.7 2.7M6.3 10.5L3.8 13l2.5 2.5M17.7 10.5l2.5 2.5-2.5 2.5" /></>),
  wayFly: solid('wayFly', <><path {...fill2} d="M15 10.5l-3.3-5.6a1 1 0 0 0-.86-.5h-.7a.6.6 0 0 0-.56.8l2 5.3z" /><path {...fill} d="M2.9 5.4h1.4c.4 0 .78.2 1 .54l3.1 4.76H3.3L2.2 6.3a.72.72 0 0 1 .7-.9z" /><path {...fill} d="M3.6 10.2h14.2c2.1 0 3.8.9 3.8 2s-1.7 2-3.8 2H6.6a3.4 3.4 0 0 1-3-1.8l-.7-1.3a.6.6 0 0 1 .7-.9z" /><path {...fill} d="M15.4 12.8l-4.3 7a1 1 0 0 1-.85.5H9.2a.6.6 0 0 1-.56-.81l2.5-6.7z" /></>),
  wayTrain: solid('wayTrain', <><path {...fill} fillRule="evenodd" d="M8.4 2.4h7.2A3.4 3.4 0 0 1 19 5.8v8.4a3.4 3.4 0 0 1-3.4 3.4H8.4A3.4 3.4 0 0 1 5 14.2V5.8a3.4 3.4 0 0 1 3.4-3.4zM8.8 5.4h6.4a1.2 1.2 0 0 1 1.2 1.2v2.6a1.2 1.2 0 0 1-1.2 1.2H8.8a1.2 1.2 0 0 1-1.2-1.2V6.6a1.2 1.2 0 0 1 1.2-1.2zM8.6 12.6a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM15.4 12.6a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z" /><path {...line} d="M8.8 17.4l-2.6 3.4M15.2 17.4l2.6 3.4" /></>),
  wayCar: solid('wayCar', <><path {...fill2} d="M5.2 10.6l2-4.4a1.7 1.7 0 0 1 1.55-1h5.2c.5 0 .98.22 1.3.6l3.4 4.8z" /><path {...fill} d="M4.4 10h13.9l2.3.75A2 2 0 0 1 22 12.65v2.95a1.4 1.4 0 0 1-1.4 1.4H3.4A1.4 1.4 0 0 1 2 15.6v-3.2A2.4 2.4 0 0 1 4.4 10z" /><circle {...cut} cx="7" cy="17.2" r="3" /><circle {...cut} cx="17" cy="17.2" r="3" /><circle {...fill} cx="7" cy="17.2" r="2.4" /><circle {...fill} cx="17" cy="17.2" r="2.4" /></>),
  shapeOne: solid('shapeOne', <><rect {...fill2} x="5.4" y="17.4" width="13.2" height="4.4" rx="2.2" /><path {...fill} fillRule="evenodd" d="M12 2.2a6.4 6.4 0 0 1 6.4 6.4c0 4.3-4.2 8-5.6 9.2a1.2 1.2 0 0 1-1.6 0C9.8 16.6 5.6 12.9 5.6 8.6A6.4 6.4 0 0 1 12 2.2zM12 6.2a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z" /></>),
  shapeTowns: solid('shapeTowns', <><path {...fill2} d="M7.2 2.8h7.6c.8 0 1.5.3 2.1.8l3.6 3.3c.7.6 1 1.5.8 2.4l-1.3 7.2c-.1.8-.6 1.5-1.3 1.9l-5.3 3c-.7.4-1.5.5-2.2.2l-6.5-2.1c-.8-.3-1.5-.9-1.7-1.7L2.4 11.2c-.2-.7-.1-1.5.3-2.1l2.4-5c.4-.8 1.2-1.3 2.1-1.3z" /><path {...line} d="M7.6 8.2l8.2 2.4-5.4 6" /><circle {...fill} cx="7.6" cy="8.2" r="2.5" /><circle {...fill} cx="15.8" cy="10.6" r="2.5" /><circle {...fill} cx="10.4" cy="16.6" r="2.5" /></>),
  shapeRoad: solid('shapeRoad', <><circle {...fill2} cx="7.4" cy="7" r="3" /><path {...fill} d="M4.6 21.5c-.6 0-1-.6-.8-1.2C6 13 10.6 7.9 16.4 4.5c.6-.35 1.3-.3 1.8.1.6.5.7 1.3.3 1.9-2.3 3.6-1.6 8.6.3 13.8.2.6-.2 1.2-.9 1.2z" /><path {...cut} d="M11.4 19l.35-2.9M12.6 12.7l.85-2.05" /></>),
  shapeCountries: solid('shapeCountries', <><path {...fill2} d="M12.6 8.6a1.2 1.2 0 0 1 1.2-1.2h7.4a.7.7 0 0 1 .6 1.06L20 11.4l1.8 2.94a.7.7 0 0 1-.6 1.06h-6.4v4.8a1.1 1.1 0 0 1-2.2 0z" /><path {...cut} d="M3 4.4a1.2 1.2 0 0 1 1.2-1.2h8.6a.7.7 0 0 1 .6 1.06L11.6 7.4l1.8 3.14a.7.7 0 0 1-.6 1.06H5.2v8.6a1.1 1.1 0 0 1-2.2 0z" /><path {...fill} d="M3 4.4a1.2 1.2 0 0 1 1.2-1.2h8.6a.7.7 0 0 1 .6 1.06L11.6 7.4l1.8 3.14a.7.7 0 0 1-.6 1.06H5.2v8.6a1.1 1.1 0 0 1-2.2 0z" /></>),
  shapeAny: solid('shapeAny', <><rect {...fill2} x="2.8" y="4.4" width="8.4" height="15.6" rx="1.4" /><rect {...fill2} x="12.8" y="4.4" width="8.4" height="15.6" rx="1.4" /><path {...fill} stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" d="M3.4 5l3.2-1.8v17.6l-3.2-1.4z" /><path {...fill} stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" d="M20.6 5l-3.2-1.8v17.6l3.2-1.4z" /><circle {...cut} cx="5.4" cy="12.6" r=".5" /><circle {...cut} cx="18.6" cy="12.6" r=".5" /></>),
  weatherWarm: solid('weatherWarm', <><circle {...fill} cx="12" cy="12" r="4.4" /><path {...line} d="M12 3.2v1.4M12 19.4v1.4M3.2 12h1.4M19.4 12h1.4M17.23 6.77l.99-.99M6.77 6.77l-.99-.99M6.77 17.23l-.99.99M17.23 17.23l.99.99" /></>),
  weatherMild: solid('weatherMild', <><circle {...fill} cx="9.4" cy="9.4" r="3" /><path {...line} d="M9.4 4V3M4 9.4H3M5.58 5.58l-.71-.71M13.22 5.58l.71-.71" /><path {...cut} strokeLinejoin="round" d="M8.2 20a4.2 4.2 0 0 1-.5-8.37A5.2 5.2 0 0 1 17.9 11.26 4.4 4.4 0 0 1 17.2 20z" /><path {...fill} d="M8.2 20a4.2 4.2 0 0 1-.5-8.37A5.2 5.2 0 0 1 17.9 11.26 4.4 4.4 0 0 1 17.2 20z" /></>),
  weatherSnow: solid('weatherSnow', <><path {...line} d="M12 3.4v17.2M9.8 4.6L12 6.8l2.2-2.2M9.8 19.4l2.2-2.2 2.2 2.2" /><path {...line} transform="rotate(60 12 12)" d="M12 3.4v17.2M9.8 4.6L12 6.8l2.2-2.2M9.8 19.4l2.2-2.2 2.2 2.2" /><path {...line} transform="rotate(120 12 12)" d="M12 3.4v17.2M9.8 4.6L12 6.8l2.2-2.2M9.8 19.4l2.2-2.2 2.2 2.2" /></>),
  weatherAny: solid('weatherAny', <><circle {...fill} cx="9.4" cy="9.4" r="3" /><path {...line} d="M9.4 4.1v-.9M4.1 9.4h-.9M5.65 5.65l-.64-.64M13.15 5.65l.64-.64M5.65 13.15l-.64.64M9.4 14.7v.9M14.7 9.4h.5" /><path {...cut} d="M17 11.2c2 2.5 4 4.6 4 6.6a4 4 0 0 1-8 0c0-2 2-4.1 4-6.6z" /><path {...fill} d="M17 11.2c2 2.5 4 4.6 4 6.6a4 4 0 0 1-8 0c0-2 2-4.1 4-6.6z" /></>),
  reachShort: solid('reachShort', <><path {...fill} transform="rotate(90 12 7.75)" d="M12 1.8c.7 0 1.2.6 1.2 1.5v2.5l4.3 2.7c.3.2.5.5.5.9v.5a.4.4 0 0 1-.5.4l-4.3-1.3v2.3l1.2 1c.2.2.3.4.3.6v.4a.4.4 0 0 1-.5.4L12 13.2l-2.2.5a.4.4 0 0 1-.5-.4v-.4c0-.2.1-.5.3-.6l1.2-1V9l-4.3 1.3a.4.4 0 0 1-.5-.4v-.5c0-.4.2-.7.5-.9l4.3-2.7V3.3c0-.9.5-1.5 1.2-1.5z" /><path {...fill2} d="M3.9 18.5Q12 12.6 20.1 18.5L18.7 20.1Q12 16 5.3 20.1z" /><circle {...fill} cx="4.5" cy="19.3" r="2.3" /><circle {...fill} cx="19.5" cy="19.3" r="2.3" /></>),
  reachEurope: solid('reachEurope', <><path {...fill2} d="M3.6 6.9l4.7-1.8c.4-.14.8-.14 1.2 0l5 1.8c.4.14.8.14 1.2 0l4-1.5a1 1 0 0 1 1.3.94V17.5a1 1 0 0 1-.66.94l-4.64 1.7c-.4.14-.8.14-1.2 0l-5-1.8c-.4-.14-.8-.14-1.2 0l-4 1.46a1 1 0 0 1-1.34-.94V7.84a1 1 0 0 1 .64-.94z" /><path {...cut} d="M8.9 6.4v10.8M15.1 8.2v10.8" /><path {...fill} d="M7.2 7a2.4 2.4 0 0 1 2.4 2.4c0 1.7-1.4 3.4-2.4 4.8-1-1.4-2.4-3.1-2.4-4.8A2.4 2.4 0 0 1 7.2 7z" /><path {...fill} fillRule="evenodd" d="M16.6 4.6a3 3 0 0 1 3 3c0 2.1-1.8 4.2-3 6-1.2-1.8-3-3.9-3-6a3 3 0 0 1 3-3zM16.6 6.5a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z" /><path {...fill} d="M11.6 11.4a2.2 2.2 0 0 1 2.2 2.2c0 1.6-1.3 3.1-2.2 4.4-.9-1.3-2.2-2.8-2.2-4.4a2.2 2.2 0 0 1 2.2-2.2z" /></>),
  reachNoFly: solid('reachNoFly', <><g transform="translate(0 1.4)"><path {...fill} d="M3.6 5.6h8.6c4.2 0 7.6 2.3 9.4 5.9.5.9-.1 2.1-1.2 2.1H3.6A1.6 1.6 0 0 1 2 12V7.2a1.6 1.6 0 0 1 1.6-1.6z" /><path {...cut} d="M4.8 9h2.2M9.4 9h2.2M14 9h2.4" /><circle {...fill} cx="5.6" cy="14.6" r="1.5" /><circle {...fill} cx="9" cy="14.6" r="1.5" /><circle {...fill} cx="14.6" cy="14.6" r="1.5" /><circle {...fill} cx="18" cy="14.6" r="1.5" /><rect {...fill} x="2" y="17.2" width="20" height="2" rx="1" /></g></>),
  aroundTransit: solid('aroundTransit', <><rect {...fill} x="2" y="7.4" width="1.8" height="3.8" rx=".9" /><rect {...fill} x="20.2" y="7.4" width="1.8" height="3.8" rx=".9" /><rect {...fill} x="5.6" y="17.4" width="3.2" height="4" rx="1.2" /><rect {...fill} x="15.2" y="17.4" width="3.2" height="4" rx="1.2" /><path {...fill} fillRule="evenodd" d="M7.4 2.6h9.2A3 3 0 0 1 19.6 5.6v11.6a1.4 1.4 0 0 1-1.4 1.4H5.8a1.4 1.4 0 0 1-1.4-1.4V5.6a3 3 0 0 1 3-3zM8 6.6a1.4 1.4 0 0 0-1.4 1.4v2.8A1.4 1.4 0 0 0 8 12.2h8a1.4 1.4 0 0 0 1.4-1.4V8A1.4 1.4 0 0 0 16 6.6z" /><path {...cut} d="M9.6 4.6h4.8M7.2 15.4h1.8M15 15.4h1.8" /></>),
  aroundTaxi: solid('aroundTaxi', <><path {...fill2} d="M7.2 6.2h9.6c.7 0 1.33.44 1.57 1.1l1.5 4.1H4.13l1.5-4.1c.24-.66.87-1.1 1.57-1.1z" /><rect {...fill} x="9.2" y="2.6" width="5.6" height="4" rx="1.3" /><path {...fill} d="M4.6 10.8h14.8a2.6 2.6 0 0 1 2.6 2.6v4a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 17.4v-4a2.6 2.6 0 0 1 2.6-2.6z" /><rect {...fill} x="3.4" y="17.6" width="3.4" height="3.6" rx="1.2" /><rect {...fill} x="17.2" y="17.6" width="3.4" height="3.6" rx="1.2" /><path {...cut} d="M5.6 14.6h2.2M16.2 14.6h2.2" /></>),
  aroundRent: solid('aroundRent', <><path {...fill} fillRule="evenodd" d="M5.6 2.4a3.1 3.1 0 0 1 2.9 2h12a1.1 1.1 0 0 1 1.1 1.1v2.6a.9.9 0 0 1-.9.9h-.6a.9.9 0 0 1-.9-.9V6.6h-1.4v1.1a.9.9 0 0 1-.9.9h-.6a.9.9 0 0 1-.9-.9V6.6H8.5a3.1 3.1 0 1 1-2.9-4.2zM5.4 4.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" /><path {...fill2} d="M6 15l1.7-3.2a1.5 1.5 0 0 1 1.3-.8h5c.5 0 .9.2 1.2.6L17.8 15z" /><path {...fill} d="M4.6 14.4H18l2.4.8a1.9 1.9 0 0 1 1.3 1.8v1.4a1.3 1.3 0 0 1-1.3 1.3H3.5a1.3 1.3 0 0 1-1.3-1.3v-1.6a2.4 2.4 0 0 1 2.4-2.4z" /><circle {...cut} cx="7" cy="19.5" r="2.8" /><circle {...cut} cx="17" cy="19.5" r="2.8" /><circle {...fill} cx="7" cy="19.5" r="2.2" /><circle {...fill} cx="17" cy="19.5" r="2.2" /></>),
  aroundAny: solid('aroundAny', <><rect {...fill2} x="12.4" y="8.4" width="9.2" height="12" rx="1.8" /><path {...cut} d="M12.4 8.8v11.2" /><circle {...cut} cx="13.6" cy="14.4" r="3" /><rect {...fill} x="2.4" y="8.4" width="10" height="12" rx="1.8" /><circle {...fill} cx="7.4" cy="6.6" r="2.7" /><circle {...fill} cx="13.6" cy="14.4" r="2.6" /><circle {...cut} cx="2.5" cy="14.4" r="1.4" /><circle {...cut} cx="2.5" cy="14.4" r=".4" /></>),
  avoidNothing: solid('avoidNothing', <><circle {...fill2} cx="12" cy="12" r="9.6" /><path {...line} d="M7.6 12.4l3 3 5.8-6.4" /></>),
  avoidCrowds: solid('avoidCrowds', <><circle {...fill2} cx="8.6" cy="6.3" r="2.8" /><circle {...fill2} cx="15.4" cy="6.3" r="2.8" /><rect {...fill2} x="5.8" y="9.9" width="5.6" height="6" rx="2.6" /><rect {...fill2} x="12.6" y="9.9" width="5.6" height="6" rx="2.6" /><circle {...fill} cx="5.2" cy="12.3" r="2.8" /><circle {...fill} cx="12" cy="12.3" r="2.8" /><circle {...fill} cx="18.8" cy="12.3" r="2.8" /><path {...fill} d="M2.1 20c0-2.2 1.3-3.7 3.1-3.7s3.1 1.5 3.1 3.7a1 1 0 0 1-1 1H3.1a1 1 0 0 1-1-1zM8.9 20c0-2.2 1.3-3.7 3.1-3.7s3.1 1.5 3.1 3.7a1 1 0 0 1-1 1h-4.2a1 1 0 0 1-1-1zM15.7 20c0-2.2 1.3-3.7 3.1-3.7s3.1 1.5 3.1 3.7a1 1 0 0 1-1 1h-4.2a1 1 0 0 1-1-1z" /></>),
  avoidLongDays: solid('avoidLongDays', <><path {...fill2} d="M6.8 4.6h10.4v2.6c0 2-1 3.2-3.4 4.8 2.4 1.6 3.4 2.8 3.4 4.8v2.6H6.8v-2.6c0-2 1-3.2 3.4-4.8-2.4-1.6-3.4-2.8-3.4-4.8z" /><rect {...fill} x="4.8" y="2.4" width="14.4" height="2.8" rx="1.4" /><rect {...fill} x="4.8" y="18.8" width="14.4" height="2.8" rx="1.4" /><path {...fill} d="M9.4 8.4h5.2c-.5 1-1.4 1.8-2.6 2.6-1.2-.8-2.1-1.6-2.6-2.6zM8.4 19c0-1.9 1.6-3.4 3.6-3.4s3.6 1.5 3.6 3.4z" /></>),
  avoidCar: solid('avoidCar', <><path {...fill} fillRule="evenodd" d="M12 2.4a9.6 9.6 0 1 1 0 19.2 9.6 9.6 0 0 1 0-19.2zM5.45 10.6h3.4a3.2 3.2 0 0 1 6.3 0h3.4a6.7 6.7 0 0 0-13.1 0zM5.45 13.4h5.15v5.15a6.7 6.7 0 0 1-5.15-5.15zM18.55 13.4h-5.15v5.15a6.7 6.7 0 0 0 5.15-5.15z" /></>),
  avoidHeat: solid('avoidHeat', <><circle {...fill} cx="10.8" cy="10.4" r="5" /><path {...line} d="M15 4.4l.85-1.2M17.3 7.1l1.34-.7M18.1 10.4h1.5M17.3 13.7l1.34.7M15 16.4l.85 1.2" /><path {...cut} d="M8.5 1.6a3.1 3.1 0 0 1 3.1 3.1v8.7a5 5 0 1 1-6.2 0V4.7a3.1 3.1 0 0 1 3.1-3.1z" /><path {...fill} d="M8.5 2.4a2.3 2.3 0 0 1 2.3 2.3v9.1a4.2 4.2 0 1 1-4.6 0V4.7a2.3 2.3 0 0 1 2.3-2.3z" /><path {...cut} d="M8.5 6.4v10.9" /><circle {...cut} cx="8.5" cy="17.3" r="1.1" /></>),
  howWhole: solid('howWhole', <><path {...line} d="M4.8 19.4c6.5 0 2.5-4.6 9-4.6h2.8" /><circle {...fill} cx="4.8" cy="19.4" r="2.5" /><path {...fill} fillRule="evenodd" d="M16.6 2.4A4.6 4.6 0 0 1 21.2 7c0 2.8-2.7 5.5-3.85 6.55a1.1 1.1 0 0 1-1.5 0C14.7 12.5 12 9.8 12 7a4.6 4.6 0 0 1 4.6-4.6zM16.6 5.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z" /></>),
  howFlights: solid('howFlights', <><path {...fill} transform="rotate(45 10.6 8.6)" d="M10.6 .9c.9 0 1.55.8 1.55 1.95v3.25l5.6 3.5c.4.25.65.65.65 1.15v.65a.5.5 0 0 1-.65.5l-5.6-1.7v3l1.55 1.3c.25.25.4.5.4.8v.5a.5.5 0 0 1-.65.5l-2.85-.65-2.85.65a.5.5 0 0 1-.65-.5v-.5c0-.3.15-.6.4-.8l1.55-1.3v-3l-5.6 1.7a.5.5 0 0 1-.65-.5v-.65c0-.5.25-.9.65-1.15l5.6-3.5V2.85c0-1.15.65-1.95 1.55-1.95z" /><circle {...cut} cx="17" cy="17" r="5.7" /><circle {...fill} cx="17" cy="17" r="4.9" /><path {...cut} strokeLinejoin="round" d="M16.2 15.5l1.6-1.2v5.4" /></>),
  kindNew: solid('kindNew', <><rect {...fill} x="6.9" y="2.6" width="2.4" height="5" rx="1.2" /><rect {...fill} x="14.7" y="2.6" width="2.4" height="5" rx="1.2" /><path {...fill} d="M5.6 5h12.8A2.6 2.6 0 0 1 21 7.6v10.8a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 18.4V7.6A2.6 2.6 0 0 1 5.6 5z" /><path {...cut} d="M12 10.3v6.4M8.8 13.5h6.4" /></>),
  kindNow: solid('kindNow', <><path {...line} d="M9.2 7.4V5.6A1.6 1.6 0 0 1 10.8 4h2.4a1.6 1.6 0 0 1 1.6 1.6v1.8" /><rect {...fill} x="4.2" y="7.4" width="15.6" height="12.4" rx="2.8" /><rect {...fill} x="6.6" y="19" width="2.8" height="2.8" rx="1.3" /><rect {...fill} x="14.6" y="19" width="2.8" height="2.8" rx="1.3" /><path {...cut} d="M9 10.8v5.6M15 10.8v5.6" /></>),
  nowDay: solid('nowDay', <><circle {...fill} cx="13" cy="11" r="4.4" /><path {...line} d="M13 4.2v-1M19.8 11h1M17.81 6.19l.71-.71M8.19 6.19l-.71-.71M17.81 15.81l.71.71" /><rect {...cut} x="2.4" y="11.2" width="11.4" height="10.4" rx="2.6" /><rect {...fill} x="2.4" y="11.2" width="11.4" height="10.4" rx="2.6" /><path {...cut} d="M5.4 15h5.4M5.4 18.2h3.2" /></>),
  nowAdd: solid('nowAdd', <><path {...fill} d="M4.6 13h3.2a1.2 1.2 0 0 1 1.13.8l.34.95a1.2 1.2 0 0 0 1.13.8h3.2a1.2 1.2 0 0 0 1.13-.8l.34-.95a1.2 1.2 0 0 1 1.13-.8h3.2A1.6 1.6 0 0 1 21 14.6v4.6a1.8 1.8 0 0 1-1.8 1.8H4.8A1.8 1.8 0 0 1 3 19.2v-4.6A1.6 1.6 0 0 1 4.6 13z" /><path {...line} d="M12 11.6V3.6M8.6 6.8L12 3.4l3.4 3.4" /></>),
  nowHere: solid('nowHere', <><circle {...line} cx="12" cy="12" r="6" /><path {...line} d="M12 3v3.2M12 17.8V21M3 12h3.2M17.8 12H21" /><circle {...fill} cx="12" cy="12" r="2.3" /></>),
  upload: solid('upload', <><path {...fill} d="M7 2.4h6.6c.42 0 .83.17 1.13.47l4 4c.3.3.47.7.47 1.13V19.4a2.2 2.2 0 0 1-2.2 2.2H7a2.2 2.2 0 0 1-2.2-2.2V4.6A2.2 2.2 0 0 1 7 2.4z" /><path {...cut} strokeLinejoin="round" d="M12 17.6v-6.8M9.2 13.4L12 10.6l2.8 2.8" /></>),
  // K1 round 5 (comp v13 L): Reizen's Add a booking, a page with a plus cut through it.
  docPlus: solid('docPlus', <><path {...fill} d="M7 2.4h6.6c.42 0 .83.17 1.13.47l4 4c.3.3.47.7.47 1.13V19.4a2.2 2.2 0 0 1-2.2 2.2H7a2.2 2.2 0 0 1-2.2-2.2V4.6A2.2 2.2 0 0 1 7 2.4z" /><path {...cut} d="M12 10.6v6.8M8.6 14h6.8" /></>),
  // Drawn for the flow, not on the comp sheets: the eat-and-sleep profiles,
  // the bed types, the pick list and two redraws (Nothing yet, A month or two).
  // An empty slot: a dashed square with a plus (the approved picture, checkpoint D1).
  bookedNothing: solid('bookedNothing', <><rect {...line} fill="none" strokeWidth="1.8" strokeDasharray="2.6 3" x="3.6" y="3.6" width="16.8" height="16.8" rx="4.6" /><path {...line} fill="none" d="M12 8.6v6.8M8.6 12h6.8" /></>),
  whenMonths: solid('whenMonths', <><rect {...fill2} x="7.5" y="3" width="13.5" height="14" rx="2.6" /><rect {...fill} x="3" y="7" width="13.5" height="14" rx="2.6" /><path {...cut} d="M6.4 11.8h6.7" /></>),
  // The travel style tiles as the approved question draws them (K1, judgement plan A2): a leaf, the scales, a cloche, a bolt.
  profileBackpacker: solid('profileBackpacker', <><path {...fill} d="M20.4 3.6C11 3 4.6 6.8 4.6 13.4c0 3.6 2.6 6 6 6 6.6 0 10.4-6.4 9.8-15.8z" /><path {...line} fill="none" d="M3.4 20.6l3.2-3.2" /><path {...cut} d="M7.6 16.4l6.4-6.4" /></>),
  profileEasygoing: solid('profileEasygoing', <><path {...fill2} d="M6 7l3.4 5.6H2.6z" /><path {...fill2} d="M18 7l3.4 5.6h-6.8z" /><rect {...fill} x="10.9" y="4" width="2.2" height="15.4" rx="1.1" /><circle {...fill} cx="12" cy="4.4" r="2" /><rect {...fill} x="3" y="5.8" width="18" height="2.4" rx="1.2" /><path {...fill} d="M2.2 12.4h7.6a3.8 3.8 0 0 1-7.6 0z" /><path {...fill} d="M14.2 12.4h7.6a3.8 3.8 0 0 1-7.6 0z" /><rect {...fill} x="7" y="18.6" width="10" height="2.6" rx="1.3" /></>),
  profileFoodie: solid('profileFoodie', <><rect {...fill} x="3.2" y="3" width="2.2" height="18" rx="1.1" /><rect {...fill} x="2.2" y="3" width="4.2" height="6.4" rx="1.8" /><circle {...fill} cx="14.4" cy="12" r="6.8" /><circle {...cut} cx="14.4" cy="12" r="3.2" /></>),
  // The found trip's Food line (K1, judgement plan A): a fork, a plate and a knife, as the approved comp draws it.
  goalFood: solid('goalFood', <><rect {...fill} x="2" y="3" width="4.4" height="6.8" rx="1.6" /><rect {...fill} x="3.1" y="8" width="2.2" height="13" rx="1.1" /><path {...cut} d="M4.2 2.2v4.4" /><circle {...fill} cx="12.8" cy="12" r="5.2" /><circle {...cut} cx="12.8" cy="12" r="2.5" /><path {...fill} d="M19.8 3.2c1.4 1.2 2.2 3.4 2.2 6v2.8a.8.8 0 0 1-.8.8h-.2v7.2a1 1 0 0 1-2 0V3.9c0-.5.4-.9.8-.7z" /></>),
  // The empty day's picture (K1, judgement plan B2 days 7): the comp's columned building.
  goalCulture: solid('goalCulture', <><path {...fill} d="M11.2 2.9a1.6 1.6 0 0 1 1.6 0l7.9 4.5c.9.5.5 1.8-.5 1.8H3.8c-1 0-1.4-1.3-.5-1.8z" /><rect {...fill} x="4.4" y="10.6" width="3.2" height="6.6" rx="1" /><rect {...fill} x="10.4" y="10.6" width="3.2" height="6.6" rx="1" /><rect {...fill} x="16.4" y="10.6" width="3.2" height="6.6" rx="1" /><rect {...fill} x="2.6" y="18.6" width="18.8" height="2.8" rx="1.2" /></>),
  // The day's stop marks and its walks (K1, the Fable judgement of the days, fix 10): the comp's
  // solid glyphs for a nature stop and a market, and its walker for a walk between two stops.
  goalNature: solid('goalNature', <><circle {...fill} cx="18.6" cy="5.6" r="2.8" /><path {...fill2} d="M16 11.4a1.3 1.3 0 0 1 2.2 0l3.6 7a1.4 1.4 0 0 1-1.2 2.1H12z" /><path {...fill} d="M9.3 7.3a1.5 1.5 0 0 1 2.6 0l6.5 11.1a1.4 1.4 0 0 1-1.2 2.1H4a1.4 1.4 0 0 1-1.2-2.1z" /><path {...cut} strokeLinejoin="round" d="M7.4 12.8l1.7 1.2 1.5-1.5 1.5 1.5 1.7-1.2" /></>),
  foodStreet: solid('foodStreet', <><rect {...fill2} x="4.6" y="10" width="2.4" height="5.4" rx="1" /><rect {...fill2} x="17" y="10" width="2.4" height="5.4" rx="1" /><path {...fill} d="M5.6 3h12.8a1.6 1.6 0 0 1 1.5 1.04L21.6 8a3.2 3.2 0 0 1-6.4 0 3.2 3.2 0 0 1-6.4 0 3.2 3.2 0 0 1-6.4 0l1.7-3.96A1.6 1.6 0 0 1 5.6 3z" /><path {...cut} d="M8.8 3.4v6.2M15.2 3.4v6.2" /><rect {...fill} x="3" y="14.6" width="18" height="6.4" rx="1.8" /></>),
  walker: solid('walker', <><circle {...fill} cx="13.2" cy="4.6" r="2.1" /><path {...line} d="M12.5 9.2l-2.3 4.6 3.2 2.6.8 4.6M10.2 13.8l-1.6 6.7M12.5 9.2l3 2.4 2.7.6M12.1 9.3l-3.3 1.3-1.3 2.9" /></>),
  profileCafe: solid('profileCafe',<><circle {...fill} cx="12" cy="5.4" r="2" /><path {...fill} d="M3.4 15.8a8.6 8.6 0 0 1 17.2 0 .8.8 0 0 1-.8.8H4.2a.8.8 0 0 1-.8-.8z" /><path {...cut} d="M7 13.6a5.2 5.2 0 0 1 3-3.4" /><rect {...fill} x="2" y="18.2" width="20" height="2.8" rx="1.4" /></>),
  profileNightlife: solid('profileNightlife', <><path {...fill} d="M13.6 2.4a.9.9 0 0 1 1.6.75L14.1 9.4h4.5a1 1 0 0 1 .78 1.63l-8.9 10.6a.9.9 0 0 1-1.58-.77l1.2-6.26H5.5a1 1 0 0 1-.77-1.64z" /></>),
  bedApartment: solid('bedApartment', <><rect {...fill} x="5" y="3" width="14" height="18" rx="2.2" /><path {...cut} d="M9 7.6h2M13 7.6h2M9 11.6h2M13 11.6h2M12 16.6V21" /></>),
  bedHotel: solid('bedHotel', <><rect {...fill2} x="7" y="2.6" width="10" height="3.2" rx="1.6" /><rect {...fill} x="3.6" y="7" width="16.8" height="14" rx="2.2" /><path {...cut} d="M7.6 11.2h1.6M11.2 11.2h1.6M14.8 11.2h1.6M7.6 15h1.6M14.8 15h1.6M12 17.2V21" /></>),
  bedHostel: solid('bedHostel', <><rect {...fill2} x="6.6" y="5" width="5.2" height="2.8" rx="1.4" /><rect {...fill2} x="6.6" y="12.4" width="5.2" height="2.8" rx="1.4" /><rect {...fill} x="3" y="3" width="2.4" height="18" rx="1.2" /><rect {...fill} x="18.6" y="3" width="2.4" height="18" rx="1.2" /><rect {...fill} x="3" y="8.4" width="18" height="3.2" rx="1.2" /><rect {...fill} x="3" y="15.8" width="18" height="3.2" rx="1.2" /></>),
  bedRoom: solid('bedRoom', <><path {...fill} d="M10.9 3.1a1.8 1.8 0 0 1 2.2 0l7.2 5.8c.45.36.7.9.7 1.47V19a2.3 2.3 0 0 1-2.3 2.3H5.3A2.3 2.3 0 0 1 3 19v-8.63c0-.57.26-1.1.7-1.47z" /><path {...cut} strokeLinejoin="round" d="M8 17v-4.6M8 15.2h8V17" /></>),
  pickActivities: solid('pickActivities', <><circle {...fill2} cx="17.2" cy="6.6" r="3" /><path {...fill} d="M2.7 19.3l6.1-9.8a1.4 1.4 0 0 1 2.4 0l3 4.8 1.4-2.1a1.4 1.4 0 0 1 2.3 0l3.5 5.5a1.5 1.5 0 0 1-1.3 2.3H3.9a1.5 1.5 0 0 1-1.2-.7z" /></>),
  // The trips and a found trip (K1, reel tabs v2, checkpoint D2+D3): the comp's
  // "still needed" list, drawn in the same hand. Two rails and their knobs for
  // Filters (the Style tab keeps its three); the map is `dockExplore`.
  filters: solid('filters', <><rect {...fill2} x="2.8" y="6.6" width="18.4" height="2.4" rx="1.2" /><rect {...fill2} x="2.8" y="15" width="18.4" height="2.4" rx="1.2" /><rect {...fill} x="13" y="3.8" width="4.4" height="8" rx="2.2" /><rect {...fill} x="6.6" y="12.2" width="4.4" height="8" rx="2.2" /></>),
  listRows: solid('listRows', <><rect {...fill} x="2.8" y="4.4" width="4" height="4" rx="1.3" /><rect {...fill} x="2.8" y="10" width="4" height="4" rx="1.3" /><rect {...fill} x="2.8" y="15.6" width="4" height="4" rx="1.3" /><rect {...fill2} x="9" y="5.2" width="12.2" height="2.4" rx="1.2" /><rect {...fill2} x="9" y="10.8" width="12.2" height="2.4" rx="1.2" /><rect {...fill2} x="9" y="16.4" width="12.2" height="2.4" rx="1.2" /></>),
  retry: solid('retry', <><path {...line} d="M19.4 12.6a7.4 7.4 0 1 1-2.6-6.3" /><path {...fill} d="M20.6 3.4v5.8a.8.8 0 0 1-.8.8H14a.6.6 0 0 1-.42-1.02l5.98-5.98a.6.6 0 0 1 1.04.4z" /></>),
  hide: solid('hide', <><path {...fill} fillRule="evenodd" d="M12 5.2c4.6 0 8 3.4 9.4 5.7a2 2 0 0 1 0 2.2c-1.4 2.3-4.8 5.7-9.4 5.7s-8-3.4-9.4-5.7a2 2 0 0 1 0-2.2C4 8.6 7.4 5.2 12 5.2zm0 3.4a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z" /><path {...cut} strokeWidth="3.4" d="M4.6 3.6l15 16.8" /><path {...line} d="M4.6 3.6l15 16.8" /></>),
  outLink: solid('outLink', <><path {...fill2} d="M5.4 5.4h6.2v2.6H6.6v9.4H16v-5h2.6v6.2a1.4 1.4 0 0 1-1.4 1.4H5.4A1.4 1.4 0 0 1 4 18.6V6.8a1.4 1.4 0 0 1 1.4-1.4z" /><path {...line} d="M11 13l8.2-8.2" /><path {...fill} d="M13.6 3.2h6.4a.8.8 0 0 1 .8.8v6.4a.6.6 0 0 1-1.02.42l-6.6-6.6a.6.6 0 0 1 .42-1.02z" /></>),
  // Your Europe's Statistics (K1, comp v2 B): nights as a crescent with a star behind it.
  moon: solid('moon', <><circle {...fill2} cx="18.2" cy="5.2" r="1.5" /><path {...fill} d="M20.4 14.6A8.6 8.6 0 1 1 9.4 3.6a7 7 0 0 0 11 11z" /></>),
  coin: solid('coin', <><circle {...fill} cx="12" cy="12" r="9.2" /><path {...cut} d="M14.8 8.6a3.8 3.8 0 1 0 0 6.8M7.6 10.9h4.8M7.6 13.2h4.2" /></>),
  // Your Europe's Badges row and the year card row (K1, checkpoint E): a medal on its ribbon, a framed picture.
  medal: solid('medal', <><path {...fill2} d="M7 2.6h3.6l2.2 5.2-3 1.6zM17 2.6h-3.6l-1.2 2.9 1.9 4.5 3-1.6z" /><circle {...fill} cx="12" cy="15" r="6.6" /><path {...cut} d="M12 11.6l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z" /></>),
  picture: solid('picture', <><rect {...fill} x="2.8" y="4.2" width="18.4" height="15.6" rx="2.6" /><path {...cut} d="M5.8 16.4l4-4.6 3 3.2 1.8-1.8 3.6 3.2" /><circle {...cut} cx="15.6" cy="8.6" r="1.4" /></>),
  // Share on the trip page's photo: a paper plane (the approved picture).
  sharePlane: solid('sharePlane', <><path {...fill} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" d="M20.5 3.5L3.5 10.3l6.3 3 3 6.9z" /><path {...cut} d="M10.2 13L16 7.6" /></>),
  undoSolid: solid('undoSolid', <><path {...line} d="M5.6 9.6h8.6a5 5 0 0 1 0 10h-3.4" /><path {...fill} d="M8.4 4.6v10a.6.6 0 0 1-1 .44L2.6 10.2a.8.8 0 0 1 0-1.2l4.8-4.84a.6.6 0 0 1 1 .44z" /></>),
  signpost: glyph('signpost', <><path d="M11 21.5V2.5" /><path d="M4 4.5h12.5l3 3-3 3H4z" /><path d="M18 13H7.5l-3 2.75 3 2.75H18z" /></>),
  route: glyph('route', <><path d="M6 18.5V10a3 3 0 0 1 3-3h6a3 3 0 0 0 3-3" /><path d="M3 18.5h6v3H3z" /><path d="M15 2.5h6v3h-6z" /></>),
  // My trips (Style Studio, G12): a ticket, the thing a booked trip leaves in
  // your hand. The perforation draws butt caps: square caps would grow each
  // dash by the stroke width and close the gaps.
  ticket: glyph('ticket', <><path d="M3.5 6.5h17v3a2.5 2.5 0 0 0 0 5v3h-17v-3a2.5 2.5 0 0 0 0-5z" /><path d="M15 6.5v11" strokeDasharray="1.6 2.2" strokeLinecap="butt" /><path d="M7 10.5h4.5M7 13.5h3" /></>),
  copy: glyph('copy', <><path d="M9 9h10v10H9z" /><path d="M5 15V5h10" /></>),
  search: glyph('search', <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5l5.5 5.5" /></>),
  people: glyph('people', <><circle cx="9" cy="7.5" r="3.5" /><path d="M2.5 20.5v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2" /><path d="M16 4.5a3.5 3.5 0 0 1 0 6.5" /><path d="M19 13.8a5 5 0 0 1 2.5 4.4v2.3" /></>),
  // Vrienden (G16, decision 0017): one person and a plus, only on the
  // Uitnodigen button and always with its word.
  invite: glyph('invite', <><circle cx="9.5" cy="7.5" r="3.5" /><path d="M3 20.5v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 3.2 1.2" /><path d="M18.5 13v8M14.5 17h8" /></>),
  // The kring tool's vote arrows: a stem and a head, one up, one down.
  voteUp: glyph('voteUp', <><path d="M12 19.5V5" /><path d="M5.5 11.5L12 5l6.5 6.5" /></>),
  voteDown: glyph('voteDown', <><path d="M12 4.5V19" /><path d="M5.5 12.5L12 19l6.5-6.5" /></>),
  calendar: glyph('calendar', <><path d="M3.5 5.5h17v15h-17z" /><path d="M3.5 10h17" /><path d="M8 3v4.5M16 3v4.5" /></>),
  // "Viantra fills" (K1, judgement trips 3, owner note 13): the calendar with
  // a tick of the Plan your days sheet, so filling a day never wears the
  // speech mark, which is Ask Viantra's alone.
  fillDays: glyph('fillDays', <><path d="M3.5 5.5h17v15h-17z" /><path d="M3.5 10h17" /><path d="M8 3v4.5M16 3v4.5" /><path d="M8.5 15l2.2 2.2 4.3-4.3" /></>),
  from: glyph('from', <><path d="M6 21.5V3" /><path d="M6 4h12l-2.5 3.5L18 11H6" /></>),
  lifestyle: glyph('lifestyle', <><path d="M4 6.5h10M18 6.5h2M4 12h3M11 12h9M4 17.5h11M19 17.5h1" /><path d="M14 4.5h4v4h-4zM7 10h4v4H7zM15 15.5h4v4h-4z" /></>),
  pack: glyph('pack', <><path d="M6 8.5a6 6 0 0 1 12 0v12H6z" /><path d="M9 5V3h6v2" /><path d="M6 13h12" /><path d="M10 13v2.5h4V13" /></>),
  borders: glyph('borders', <><path d="M3 4.5l6 2 6-2 6 2v13l-6-2-6 2-6-2z" /><path d="M9 6.5v13" strokeDasharray="2 2.5" /><path d="M15 4.5v13" strokeDasharray="2 2.5" /></>),
  rings: glyph('rings', <><circle cx="8.5" cy="12" r="5.5" /><circle cx="15.5" cy="12" r="5.5" /></>),
  bed: glyph('bed', <><path d="M3 19.5v-13" /><path d="M3 14h18v5.5" /><path d="M11 14V9.5h7a3 3 0 0 1 3 3V14" /><path d="M5.5 11h3.5v3H5.5z" /></>),
  food: glyph('food', <><path d="M3 11.5h18a9 9 0 0 1-18 0z" /><path d="M8 8.5c0-1.5 1.5-1.5 1.5-3M12 8.5c0-1.5 1.5-1.5 1.5-3M16 8.5c0-1.5 1.5-1.5 1.5-3" /></>),
  flight: glyph('flight', <><path d="M12 2.5c.8 0 1.3.7 1.3 1.6V9l7.2 4.3v2l-7.2-2.1v4.6l2.2 1.7v1.5L12 20.2 8.5 21v-1.5l2.2-1.7v-4.6l-7.2 2.1v-2L10.7 9V4.1c0-.9.5-1.6 1.3-1.6z" /></>),
  car: glyph('car', <><path d="M3.5 16.5v-4l2-5.5h13l2 5.5v4z" /><path d="M3.5 12.5h17" /><path d="M6 16.5v3M18 16.5v3" /><path d="M7 14.5h1M16 14.5h1" /></>),
  bus: glyph('bus', <><path d="M5 3.5h14v14H5z" /><path d="M5 11h14" /><path d="M7.5 20.5v-3M16.5 20.5v-3" /><path d="M8 14.5h1M15 14.5h1" /></>),
  train: glyph('train', <><path d="M6 3.5h12v12.5H6z" /><path d="M6 10h12" /><path d="M8.5 20.5l2-4.5M15.5 20.5l-2-4.5" /><path d="M9 13h.5M14.5 13h.5" /></>),
  ferry: glyph('ferry', <><path d="M3 15.5h18l-2.5 4h-13z" /><path d="M6 15.5v-5h12v5" /><path d="M10 10.5V6h4v4.5" /></>),
  walk: glyph('walk', <><path d="M8.5 2.5c1.9 0 2.8 1.9 2.8 4.6s-.9 4.6-2.8 4.6-2.8-1.9-2.8-4.6.9-4.6 2.8-4.6z" /><path d="M6.6 14h3.8v2.7a1.9 1.9 0 0 1-3.8 0z" /><path d="M15.5 7.5c1.9 0 2.8 1.9 2.8 4.6s-.9 4.6-2.8 4.6-2.8-1.9-2.8-4.6.9-4.6 2.8-4.6z" /><path d="M13.6 19h3.8" /></>),
  // Explore top (G12, decision.md "Icons", owner 2026-11-18): the six tabs
  // as one family on one ground line, each with at most three strokes over
  // it, so Lakes no longer repeats Beaches' wave or Mountains' peak.
  places: glyph('places', <><path d="M2.5 20.5h19" /><path d="M4.5 20.5V7l2-3 2 3v13.5" /><path d="M10 20.5v-7.5l3.5-3.5 3.5 3.5v7.5" /><path d="M12.5 15.5h2v2h-2z" /><path d="M17 20.5v-4.5h3.5v4.5" /></>),
  trails: glyph('trails', <><path d="M3 20.5h6l-3-4.5h8l-3-4.5h4" /><path d="M17 12V3.5" /><path d="M17 4h4v3h-4z" /></>),
  beaches: glyph('beaches', <><path d="M2.5 14.5h19" /><path d="M8 14.5a4 4 0 0 1 8 0" /><path d="M2.5 19c2.25 0 2.25-1.5 4.75-1.5S9.5 19 12 19s2.25-1.5 4.75-1.5 2.25 1.5 4.75 1.5" /></>),
  lakes: glyph('lakes', <><path d="M3.5 15c0-3 3.8-4.5 8.5-4.5s8.5 1.5 8.5 4.5-3.8 4.5-8.5 4.5-8.5-1.5-8.5-4.5z" /><path d="M9 15h6" /><path d="M7 9.5l2-5 2 5z" /></>),
  mountains: glyph('mountains', <><path d="M2.5 20.5l6-11 3 5 3.5-9 6.5 15z" /><path d="M13.1 9.7l1.4 1.3 1.5-1.4 1.5 1.3" /></>),
  cycling: glyph('cycling', <><circle cx="6" cy="16.75" r="3.75" /><circle cx="18" cy="16.75" r="3.75" /><path d="M6 16.75l4.5-7.25h5.5l2 7.25M10.5 9.5l3 7.25h-7.5" /><path d="M14.5 6h3" /></>),
  // Settings (G12): two waymark posts with open knobs, a fader that is also
  // a marked path; open squares are the house knob, never a filled blaze.
  // How prices read (G12, the settings line): the euro, two bars through
  // an open arc; the figure itself always goes through formatMoney.
  euro: glyph('euro', <><path d="M17.5 6.2A7 7 0 1 0 17.5 17.8" /><path d="M4 10h10M4 14h10" /></>),
  fader: glyph('fader', <><path d="M7 3v9.5M7 16.5V21M17 3v3.5M17 10.5V21" /><path d="M4.5 12.5h5v4h-5zM14.5 6.5h5v4h-5z" /></>),
  up: glyph('up', <><path d="M3 20.5L10 7l4 6 2.5-3.5 4.5 11z" /></>),
  plus: glyph('plus', <><path d="M12 4.5v15M4.5 12h15" /></>),
  minus: glyph('minus', <><path d="M4.5 12h15" /></>),
  close: glyph('close', <><path d="M5.5 5.5l13 13M18.5 5.5l-13 13" /></>),
  back: glyph('back', <><path d="M20 12H5" /><path d="M11 5.5L4.5 12l6.5 6.5" /></>),
  next: glyph('next', <><path d="M9 5.5l6.5 6.5L9 18.5" /></>),
  prev: glyph('prev', <><path d="M15 5.5L8.5 12l6.5 6.5" /></>),
  map: glyph('map', <><path d="M3 5.5l6-2 6 2 6-2v15l-6 2-6-2-6 2z" /><path d="M9 3.5v15M15 5.5v15" /></>),
  list: glyph('list', <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 5h2.5v2H3zM3 11h2.5v2H3zM3 17h2.5v2H3z" /></>),
  filter: glyph('filter', <><path d="M3 6.5h18M3 12h18M3 17.5h18" /><path d="M7 4.5h3v4H7zM14 10h3v4h-3zM9 15.5h3v4H9z" /></>),
  sort: glyph('sort', <><path d="M7 3.5v17M3 7l4-4 4 4" /><path d="M17 20.5v-17M13 17l4 4 4-4" /></>),
  account: glyph('account', <><path d="M3.5 3.5h17v17h-17z" /><circle cx="12" cy="10" r="3.2" /><path d="M6.5 20.5a5.5 5.5 0 0 1 11 0" /></>),
  check: glyph('check', <><path className="check-path" d="M4.5 12.5l5 5 10-11" /></>),
  out: glyph('out', <><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v6H4V6h6" /></>),
  edit: glyph('edit', <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></>),
  share: glyph('share', <><path d="M12 3v12" /><path d="M7 7.5L12 2.5l5 5" /><path d="M4.5 11.5v9h15v-9" /></>),
  download: glyph('download', <><path d="M12 3v12" /><path d="M7 10.5l5 5 5-5" /><path d="M4.5 20.5h15" /></>),
  more: glyph('more', <><path d="M5 12h.5M12 12h.5M19 12h.5" strokeWidth="3.2" /></>),
  // K1, reel tabs v2: a stop's drag handle (two columns of three dots) and
  // the bin on Remove in a stop's menu.
  grip: glyph('grip', <><path d="M9 6h.5M15 6h.5M9 12h.5M15 12h.5M9 18h.5M15 18h.5" strokeWidth="3" /></>),
  bin: glyph('bin', <><path d="M4 6.5h16" /><path d="M9.5 6.5V4h5v2.5" /><path d="M6 6.5l1 14h10l1-14" /><path d="M10 10.5v6M14 10.5v6" /></>),
  undo: glyph('undo', <><path d="M8.5 5L4 9.5 8.5 14" /><path d="M4 9.5h10a6 6 0 0 1 0 12h-3" /></>),
  redo: glyph('redo', <><path d="M15.5 5L20 9.5 15.5 14" /><path d="M20 9.5H10a6 6 0 0 0 0 12h3" /></>),
  clock: glyph('clock', <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5.5l3.5 2" /></>),
  // K1 round 4 (lane G): the style's own extras on a price, a bag for the
  // souvenirs and a shield with a plus for the margin (the room for the
  // unexpected), so neither borrows the tickets' icon.
  souvenirs: glyph('souvenirs', <><path d="M5 8.5h14l-1.2 12H6.2z" /><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" /><path d="M12 17.2l-2.2-2.1a1.4 1.4 0 0 1 2.2-1.7 1.4 1.4 0 0 1 2.2 1.7z" /></>),
  margin: glyph('margin', <><path d="M12 3.5l7 2.6v5.4c0 4.3-2.9 7.5-7 9-4.1-1.5-7-4.7-7-9V6.1z" /><path d="M12 9v6M9 12h6" /></>),
  sun: glyph('sun', <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></>),
  pin: glyph('pin', <><path d="M12 21.5s-6.5-6.4-6.5-11.5a6.5 6.5 0 0 1 13 0c0 5.1-6.5 11.5-6.5 11.5z" /><path d="M10 8h4v3h-4z" /></>),
  home: glyph('home', <><path d="M3.5 11L12 3.5l8.5 7.5" /><path d="M5.5 9.5v11h13v-11" /><path d="M10 20.5v-6h4v6" /></>),
  star: glyph('star', <><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z" /></>),
  water: glyph('water', <><path d="M2.5 9c2 0 2-1.5 4.75-1.5S10 9 12 9s2.25-1.5 4.75-1.5S19.5 9 21.5 9" /><path d="M2.5 15c2 0 2-1.5 4.75-1.5S10 15 12 15s2.25-1.5 4.75-1.5S19.5 15 21.5 15" /></>),
  note: glyph('note', <><path d="M5 3.5h10l4 4v13H5z" /><path d="M14.5 3.5v4.5H19" /><path d="M8.5 12.5h7M8.5 16h5" /></>),
  bulb: glyph('bulb', <><path d="M9 17.5h6M10 20.5h4" /><path d="M8 14.5a6 6 0 1 1 8 0c-.8.7-1 1.5-1 3H9c0-1.5-.2-2.3-1-3z" /></>),
  import: glyph('import', <><path d="M12 14V3" /><path d="M7.5 9.5L12 14l4.5-4.5" /><path d="M3.5 14v6.5h17V14" /></>),
  ask: glyph('ask', <><path d="M3.5 4.5h17v11h-9l-5 4.5v-4.5h-3z" /><path d="M8 9.5h8M8 12.5h5" /></>),
  bell: glyph('bell', <><path d="M6 17.5V11a6 6 0 0 1 12 0v6.5" /><path d="M4 17.5h16" /><path d="M10 20.5h4" /></>),
  gauge: glyph('gauge', <><path d="M3.5 17a8.5 8.5 0 1 1 17 0" /><path d="M12 17l4-5" /></>),
  send: glyph('send', <><path d="M12 20.5V4" /><path d="M5.5 10.5L12 4l6.5 6.5" /></>),
  // G12 (explore polish): the Trip dock's mark, a plane over two slider
  // lines with their knobs; not a gear. Its parts carry classes so the dock
  // can glide the plane and swap the knobs when it opens (89-dock.css).
  tune: glyph('tune', <>
    <g className="tune-plane"><path d="M3 8.2l4.6-1 3-4.2h1.4L10.6 7l3.2.3 1-1.3h1l-.6 2.2.6 2.2h-1l-1-1.3-3.2.3 1.4 4.2h-1.4l-3-4.2L3 9.4z" fill="currentColor" stroke="none" /></g>
    <path className="tune-rail" d="M3 15h18M3 20h18" />
    <g className="tune-k1"><circle cx="8" cy="15" r="2.2" /></g>
    <g className="tune-k2"><circle cx="16" cy="20" r="2.2" fill="currentColor" /></g>
  </>),
  // A return flight: two opposed arrows (the flight wagon's return mark).
  ret: glyph('ret', <><path d="M4 8h14.5" /><path d="M15.5 4.5L19 8l-3.5 3.5" /><path d="M20 16H5.5" /><path d="M8.5 12.5L5 16l3.5 3.5" /></>),
  // Save (the ticket stays My trips): a ribbon; .is-filled fills it when on.
  bookmark: glyph('bookmark', <><path className="bm-fill" d="M6 3.5h12v17l-6-4.2-6 4.2z" /></>),
};

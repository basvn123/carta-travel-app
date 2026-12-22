import React, { useEffect, useRef } from 'react';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';

/**
 * One answer as a picture (comp phone 01): a clay picture, or an icon pressed
 * into the same clay, its word at the foot, and a tick once chosen.
 * `radio` for one answer out of a few, else a toggle.
 */
export function PictureTile({ picture = null, Icon = null, ground, label, on, onClick, radio = false, className = '', children = null }) {
  const state = radio ? { role: 'radio', 'aria-checked': on } : { 'aria-pressed': on };
  const tile = (
    <Pressable
      className={`cho-tile${on ? ' is-on' : ''}${Icon ? ' is-icon' : ''} ${className}`.trim()}
      style={{ '--cho-ground': ground }}
      haptic="tick"
      onClick={onClick}
      {...state}
    >
      {picture && <img src={picture} alt="" />}
      {Icon && <span className="cho-tile-ic" aria-hidden="true"><Icon size={56} /></span>}
      <b>{label}</b>
      <span className="cho-tick" aria-hidden="true"><HouseIcon.check size={17} /></span>
    </Pressable>
  );
  return children ? <div className="cho-cell">{tile}{children}</div> : tile;
}

/**
 * Close the sheet a moment after a tap, so the traveller sees the tick land
 * first. Only for a real press: with the arrow keys every answer passed on
 * the way is picked, and closing on the first would stop the walk there.
 */
// eslint-disable-next-line react-refresh/only-export-components -- the tile's own timing, used by every sheet here
export function useCloseAfter(close) {
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (e, ms) => {
    clearTimeout(timer.current);
    if (e.detail > 0) timer.current = setTimeout(close, ms);
  };
}

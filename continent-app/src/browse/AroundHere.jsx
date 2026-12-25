import React from 'react';
import { tileUrl } from '../lib/mapTile.js';
import {
  BootIcon, BikeIcon, MountainIcon, LakeIcon, BeachIcon, TreeIcon,
} from '../components/Icons.jsx';

/**
 * The picture and the icon of an outdoor row (a trail, a cycling route, a
 * peak, a lake, a beach), shared by DestNearby.jsx and NearPage.jsx. The
 * "Around here" list these were made for is no longer on any screen.
 */

// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export const LAYER_ICON = {
  trails: BootIcon, cycling: BikeIcon, mountains: MountainIcon,
  lakes: LakeIcon, beaches: BeachIcon,
};

/** A photograph that falls back to a map tile, never to a broken image. */
export function FeaturePhoto({ src, lat, lon, alt = '', className = '' }) {
  const [failed, setFailed] = React.useState(false);
  const tile = tileUrl(lat, lon, 12);
  const url = !failed && src ? src : tile;
  if (!url) return <span className={`${className} is-blank`}><TreeIcon size={14} /></span>;
  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      className={`${className} ${!failed && src ? '' : 'is-tile'}`}
      onError={() => { if (!failed && src) setFailed(true); }}
    />
  );
}

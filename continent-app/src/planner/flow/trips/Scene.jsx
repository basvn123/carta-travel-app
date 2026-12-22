import React from 'react';
import { HeroImage } from '../../../components/HeroImage.jsx';
import calendar from '../../../assets/clay/calendar.webp';
import map from '../../../assets/clay/map.webp';
import table from '../../../assets/clay/table.webp';
import tickets from '../../../assets/clay/tickets.webp';
import trunk from '../../../assets/clay/trunk.webp';

const SCENES = { calendar, map, table, tickets, trunk };

/**
 * One of Viantra's own clay scenes (K1, the all-tabs polish round, owner note
 * 86 (5): the drawn route picture was "really AI feeling"). The same picture
 * for every traveller, never a real place; decorative, the words beside it
 * say what it is.
 */
export function Scene({ name = 'trunk', className = '' }) {
  return (
    <img className={`ptr-scene ${className}`.trim()} src={SCENES[name] || trunk} alt="" width="640" height="640"
      decoding="async" draggable="false" />
  );
}

/** A trip's cover: its own photo, else a clay scene (a packed trunk). */
export function TripCover({ trip, sizes, ratio = [1, 1], maxWidth = 720, scene = 'trunk' }) {
  if (trip.cover) return <HeroImage url={trip.cover} city={trip.name} className="ptr-img" maxWidth={maxWidth} ratio={ratio} sizes={sizes} />;
  return <Scene name={scene} />;
}

import React, { useMemo } from 'react';
import { HeroImage } from '../../../components/HeroImage.jsx';
import { postcardRoute, postmarkDay } from './tripsModel.js';

/**
 * A trip without a photo as a postcard (K1, Plan round 1, owner note 71d,
 * comp v1 state 1): the brand's terracotta with a fine grain, the trip's own
 * route drawn in cream from its id (home, then a point per stop), the land
 * it crosses as one soft band and, when the trip has a date, a round
 * postmark with the day and the month. It replaces the teal TripArt on Plan
 * home; decorative, the words beside it carry the meaning.
 *
 *   seed      the trip's id: the same trip keeps the same route
 *   stops     how many places the trip has (0 draws the idea of a route)
 *   start     YYYY-MM-DD, for the postmark; none, no postmark
 *   chip      a short word on the card's corner (the nights), or ''
 *   bcp47     the month's language
 *   small     a thumbnail: the route only
 *   shape     'square', or 'wide' for the next-trip card
 */
export function Postcard({ seed, stops = 0, start = '', chip = '', bcp47 = 'en', small = false, shape = 'square', className = '' }) {
  const route = useMemo(() => postcardRoute(seed, stops, shape), [seed, stops, shape]);
  const day = small ? '' : postmarkDay(start);
  const month = day
    ? new Intl.DateTimeFormat(bcp47, { month: 'short' }).format(new Date(`${start}T12:00:00`)).replace('.', '').toLocaleUpperCase(bcp47)
    : '';
  const last = route.points.length - 1;
  return (
    <span className={`ptr-pc${small ? ' is-small' : ''} ${className}`.trim()} aria-hidden="true">
      <svg className="ptr-pc-art" viewBox={`0 0 ${route.w} ${route.h}`} preserveAspectRatio="xMidYMid slice" focusable="false">
        <path className="ptr-pc-band" d={route.band} />
        <path className="ptr-pc-route" d={route.d} />
        {route.points.map(([x, y], i) => (
          <circle key={i} className={i === 0 || i === last ? 'ptr-pc-end' : 'ptr-pc-stop'} cx={x} cy={y} r={i === 0 || i === last ? 6 : 4} />
        ))}
      </svg>
      {chip && !small && <span className="ptr-pc-chip">{chip}</span>}
      {day && (
        <span className="ptr-pc-mark">
          <b>{day}</b>
          <small>{month}</small>
        </span>
      )}
    </span>
  );
}

/** A trip's cover: its photo, else its postcard. */
export function TripCover({ trip, bcp47, sizes, ratio = [1, 1], maxWidth = 720, chip = '', small = false, className = '' }) {
  if (trip.cover) {
    return <HeroImage url={trip.cover} city={trip.name} className={`ptr-img ${className}`.trim()} maxWidth={maxWidth} ratio={ratio} sizes={sizes} />;
  }
  return <Postcard seed={trip.id} stops={trip.stopCount || 0} start={trip.start} chip={chip} bcp47={bcp47} small={small} className={className} />;
}

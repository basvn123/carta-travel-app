import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { tripName, tripPhotos } from './finderText.js';
import { usePlaceNamesOf } from './usePlaceNames.js';

const reduced = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * The swipe deck (K1 Plan round 2, owner notes 82 to 84, comp v4 final-06):
 * one trip at a time with the next peeking in, on native scroll-snap (so iOS
 * keeps its momentum). Over it the trips as round photo stamps, like stories:
 * the current one grows with a terracotta ring and follows the swipe; a tap
 * jumps to that trip. Arrow keys move one trip; reduced motion jumps and does
 * not scale.
 *
 *   trips         the trips, in the list's order
 *   renderCard    (trip, current) -> the card
 *   more          a last slot after the trips ("Toon meer reizen"), or null
 */
export function TripDeck({ trips, destinations, renderCard, more = null }) {
  const { t, lang } = useI18n();
  const names = usePlaceNamesOf();
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const deckRef = useRef(null);
  const stampsRef = useRef(null);
  const frame = useRef(0);
  const n = trips.length;
  atRef.current = at;

  // A shorter list (a filter, a hidden trip) keeps the current card in range.
  useEffect(() => { if (n && at > n - 1) setAt(n - 1); }, [n, at]);

  const centre = () => {
    const deck = deckRef.current;
    if (!deck) return 0;
    const mid = deck.scrollLeft + deck.clientWidth / 2;
    let best = 0;
    let gap = Infinity;
    Array.from(deck.children).forEach((li, i) => {
      const d = Math.abs(li.offsetLeft + li.offsetWidth / 2 - mid);
      if (d < gap) { gap = d; best = i; }
    });
    return best;
  };
  const onScroll = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const i = Math.min(centre(), n - 1);
      if (i >= 0 && i !== atRef.current) setAt(i);
    });
  };
  useEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current); }, []);

  const go = (i) => {
    const deck = deckRef.current;
    const li = deck?.children[i];
    if (!li) return;
    deck.scrollTo({ left: li.offsetLeft - (deck.clientWidth - li.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' });
    setAt(Math.min(i, n - 1));
  };

  // The stamp of the card in view follows the swipe.
  useEffect(() => {
    const row = stampsRef.current;
    const b = row?.children[at];
    if (!row || !b || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' });
  }, [at]);

  const onKeyDown = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(at + 1, n - 1 + (more ? 1 : 0))); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(Math.max(at - 1, 0)); }
  };

  return (
    <div className="r2l-deckwrap">
      <div className={`r2l-stamps${n <= 4 ? ' is-few' : ''}`} ref={stampsRef} role="group" aria-label={t('tf.r2.stamps')}>
        {trips.map((trip, i) => {
          const name = tripName(trip, destinations, lang, names);
          // Under a stamp only the first place, so the word fits (the label says the whole trip).
          const short = trip.places?.length > 1 ? tripName({ ...trip, places: trip.places.slice(0, 1) }, destinations, lang, names) : name;
          const photo = tripPhotos(trip, destinations)[0] || { url: null, city: trip.country, iso2: trip.iso2 };
          return (
            <Pressable key={trip.id} className={`r2l-stamp${i === at ? ' is-on' : ''}`} haptic="tick"
              aria-current={i === at ? 'true' : undefined} aria-label={t('tf.r2.stampAria', { name })} onClick={() => go(i)}>
              <span className="r2l-ring" aria-hidden="true">
                <HeroImage url={photo.url} city={photo.city} iso2={photo.iso2} className="r2l-ring-img" maxWidth={160} ratio={[1, 1]} sizes="64px" />
              </span>
              <span aria-hidden="true">{short}</span>
            </Pressable>
          );
        })}
      </div>
      {/* The deck is one stop for the keyboard: arrows move it, Tab goes into the card in view. */}
      <ul className="r2l-deck" ref={deckRef} onScroll={onScroll} onKeyDown={onKeyDown} tabIndex={0}
        aria-label={t('tf.r2.deck')}>
        {trips.map((trip, i) => (
          <li key={trip.id} className={i === at ? 'is-on' : undefined}>{renderCard(trip, i === at)}</li>
        ))}
        {more && <li className={at >= n ? 'is-on' : undefined}><div className="r2l-deck-more">{more}</div></li>}
      </ul>
    </div>
  );
}

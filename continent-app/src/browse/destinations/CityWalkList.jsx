/*
 * The drawn one-day city walks of the trip library: the countries that have
 * them, then one country's walks (cut from TrailTripList, K1).
 */
import { CountryGalleryCard } from '../CountryGallery.jsx';
import { TripCard } from '../DestCards.jsx';
import { PlaceCardSkeletons } from '../PlaceCard.jsx';
import { Strip } from '../SectionOpening.jsx';
import { LayerError } from './DestTabParts.jsx';

export function CityWalkList({ rows, visible, sentinelRef, countries, onCountry, failed, onRetry, onOpen, countryName, empty, t }) {
  if (countries) {
    return countries.length > 0 && (
      <div className="places-list dtab-trail-index">
        <Strip id="dtab-trail-countries" title={t('dtab.chooseCountry')} t={t} className="dtab-bycountry">
          {countries.map((c) => (
            <li key={c.cc} className="dtab-item dtab-item-country">
              <CountryGalleryCard cc={c.cc} name={c.name} onPick={onCountry} t={t} href={`?tab=places&dc=trips&dn=${c.cc}`} sizes="(max-width: 768px) 80vw, 320px" />
            </li>
          ))}
        </Strip>
      </div>
    );
  }
  if (failed) return <LayerError onRetry={onRetry} t={t} msg="trails.loadFailed" />;
  if (!rows) return <PlaceCardSkeletons label={t('card.loading')} />;
  if (!rows.length) return empty;
  return (
    <div className="places-list pcard-grid">
      {rows.slice(0, visible).map((c) => <TripCard key={c.tr.id} card={c} km={null} onOpen={onOpen} t={t} countryName={countryName} />)}
      {visible < rows.length && <div ref={sentinelRef} className="places-sentinel" aria-hidden="true" style={{ height: 1 }} />}
    </div>
  );
}

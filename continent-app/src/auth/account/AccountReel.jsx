import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { COUNTRY_ISO2 } from '../../components/CountryFlag.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { AiTag } from '../../components/AiTag.jsx';
import { CameraIcon } from '../../components/Icons.jsx';
import { useEuropeMap } from '../mytrips/atlas/plateData.js';
import { ToneFaces } from '../../together/parts.jsx';
import { plainClick } from './parts.jsx';

/**
 * Account at reel level (K1, the owner-approved comp of 2026-11-28,
 * .work/2026-11-28-account-reel-redesign/comp/): the cover, the name with
 * the stroke, the figures that carry their own proof, Your travel as a
 * ticket and Your data as picture tiles. Display only: every value comes
 * from what the page already read (useAccountFacts, useTravelValues), and a
 * figure whose read failed is left out, never drawn as 0.
 * Styles: src/styles/91-account.css, section "Reel level".
 */

/** The terracotta stroke under one word: the page's one hand-made mark,
 *  the same stroke Plan and Friends draw under theirs. */
export function Stroke() {
  return (
    <svg className="ac-stroke" viewBox="0 0 120 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M3 10 C 30 4, 70 3, 117 8" />
    </svg>
  );
}

/** A line of words with the stroke under the last one. */
export function StrokeText({ text }) {
  const s = String(text || '').trim();
  const at = s.lastIndexOf(' ');
  const head = at > 0 ? s.slice(0, at + 1) : '';
  const last = at > 0 ? s.slice(at + 1) : s;
  return (
    <>
      {head}
      <span className="ac-u">{last}<Stroke /></span>
    </>
  );
}

/** The cover: the next trip's first place, graded, fading into the page.
 *  No next trip, no photo: the page keeps its wash. */
export function AccountCover({ dest }) {
  const { t } = useI18n();
  if (!dest?.image?.url) return null;
  return (
    <div className="ac-cover" aria-hidden="true">
      <HeroImage url={dest.image.url} city={dest.city} iso2={dest.iso2} className="ac-cover-img" maxWidth={1280} sizes="100vw" ratio={[16, 9]} eager />
      <span className="ac-cover-pill"><HouseIcon.pin size={14} />{t('ac.nextTrip', { city: dest.city })}</span>
    </div>
  );
}

// The Europe plate's window for a small tile: the mainland from Iberia to
// the Baltic (plate units, public/europe_map.json is 1000 wide).
const EU_VIEW = '90 300 600 700';

function EuropeMini({ codes }) {
  const geo = useEuropeMap();
  if (!geo) return null;
  return (
    <svg className="ac-eu" viewBox={EU_VIEW} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <path className="ac-eu-ctx" d={geo.context} />
      {geo.countries.map((c) => <path key={c.cc} className={codes.has(c.cc) ? 'is-been' : undefined} d={c.d} />)}
    </svg>
  );
}

/**
 * Trips, Countries, Friends as tiles that each carry their proof: the
 * visited countries filled on the Europe plate with their codes, the newest
 * trips' places as polaroids, the friends' faces. A description list, so a
 * screen reader hears "Countries 12" without the pictures.
 */
export function FigureTiles({ facts, destinations }) {
  const { t } = useI18n();
  const codes = (facts.countryNames || []).map((n) => COUNTRY_ISO2[n]).filter(Boolean);
  const codeSet = new Set(codes);
  const shots = (facts.tripPlaces || []).map((id) => destinations?.[id]).filter((d) => d?.image?.url).slice(0, 3);
  const tiles = [
    facts.countries != null && (
      <div className="ac-ft ac-ft-map" key="countries">
        <EuropeMini codes={codeSet} />
        <dt>{t('ac.nCountries')}</dt>
        <dd>{facts.countries}</dd>
        {codes.length > 0 && (
          <span className="ac-ft-codes" aria-hidden="true">
            {codes.slice(0, 7).map((c) => <i key={c}>{c}</i>)}
            {codes.length > 7 && <i>+{codes.length - 7}</i>}
          </span>
        )}
      </div>
    ),
    facts.trips != null && (
      // Owner 2026-11-29 ("lots of empty space"): the trips' own photos fill
      // the tile, side by side, the figure in white on their fade.
      <div className={`ac-ft ac-ft-side ac-ft-trips${shots.length ? ' has-photo' : ''}`} key="trips">
        {shots.length > 0 && (
          <span className="ac-ft-mos" aria-hidden="true">
            {shots.map((d) => (
              <HeroImage key={d.id || d.city} url={d.image.url} city={d.city} iso2={d.iso2} maxWidth={320} sizes="120px" ratio={[3, 4]} eager />
            ))}
          </span>
        )}
        <dt>{t('ac.nTrips')}</dt>
        <dd>{facts.trips}</dd>
        {shots.length > 0 && <span className="ac-ft-sub">{shots.map((d) => d.city).join(', ')}</span>}
      </div>
    ),
    facts.friends != null && (
      <div className="ac-ft ac-ft-side ac-ft-fr" key="friends">
        <dt>{t('ac.nFriends')}</dt>
        <dd>{facts.friends}</dd>
        {facts.friendPeople?.length > 0 && (
          <span className="ac-ft-sub">{facts.friendPeople.map((p) => p.name).filter(Boolean).join(', ')}</span>
        )}
        {facts.friendPeople?.length > 0 && <ToneFaces people={facts.friendPeople} size="sm" max={3} />}
      </div>
    ),
  ].filter(Boolean);
  if (!tiles.length) return null;
  const hasMap = facts.countries != null;
  return <dl className={`ac-figs n-${tiles.length}${hasMap ? ' has-map' : ''}`}>{tiles}</dl>;
}

/** The person glyphs on the ticket: one per adult, a smaller one per child
 *  or baby, at most six drawn. */
function Person({ young = false }) {
  return (
    <svg className={`ac-tk-person${young ? ' is-young' : ''}`} viewBox="0 0 24 24" focusable="false">
      <circle cx="12" cy="6.5" r="3.6" />
      <path d="M5 21v-3.5A5.5 5.5 0 0 1 10.5 12h3a5.5 5.5 0 0 1 5.5 5.5V21z" />
    </svg>
  );
}

function People({ adults, young }) {
  const a = Math.min(adults, 4);
  const y = Math.min(young, 6 - a);
  return (
    <span className="ac-tk-ppl" aria-hidden="true">
      {Array.from({ length: a }, (_, i) => <Person key={`a${i}`} />)}
      {Array.from({ length: y }, (_, i) => <Person key={`y${i}`} young />)}
    </span>
  );
}

/**
 * Your travel as a ticket: home (the airport code in the plate face when
 * home is an airport, else the town), the travellers as glyphs, a
 * perforation, then the Stay row and, for a party, the price view. The top
 * half is one link to Your travel; Stay stays an .ac-row (verify_lifestyle
 * opens it), and the switch sits outside any link.
 */
export function TravelTicket({ v, href, onOpen, children }) {
  const { t } = useI18n();
  if (!v) return null;
  const s = v.s || {};
  const code = !s.fromPlace && /^[A-Z]{3}$/.test(String(s.origin || '')) ? s.origin : '';
  const young = (s.children || 0) + (s.babies || 0);
  const adults = Math.max(1, (Number.isFinite(s.party) ? s.party : 2) - (s.children || 0));
  return (
    <section className="ac-ticket" aria-labelledby="ac-g-travel">
      <h2 className="ac-tk-h" id="ac-g-travel">{t('ac.travel')}</h2>
      <a
        className="ac-tk-main"
        href={href}
        onClick={(e) => { if (!plainClick(e)) return; e.preventDefault(); onOpen(); }}
      >
        <span className="ac-tk-home">
          <span className="ac-tk-lab">{t('ac.home')}</span>
          {code ? <b className="ac-tk-code">{code}</b> : <b className="ac-tk-town">{v.home}</b>}
          {code && <span className="ac-tk-city">{v.home}</span>}
          <span className="ac-tk-leg" aria-hidden="true"><i /><em /><HouseIcon.flight size={16} /></span>
        </span>
        <span className="ac-tk-who">
          <span className="ac-tk-lab">{t('ac.travellers')}</span>
          <People adults={adults} young={young} />
          <b>{v.people}</b>
        </span>
        <span className="ac-tk-change">{t('ac.change')}<HouseIcon.next size={14} /></span>
      </a>
      <div className="ac-tk-perf" aria-hidden="true" />
      <div className="ac-list ac-tk-list">{children}</div>
    </section>
  );
}

/**
 * What Viantra keeps, as picture tiles (Your data). Trips on the newest
 * trip's place, day plans with the drawn route, friends with their faces;
 * the rest with their icon. A description list, as before (.ac-know).
 */
export function DataTiles({ facts, destinations }) {
  const { t } = useI18n();
  const cover = (facts.tripPlaces || []).map((id) => destinations?.[id]).find((d) => d?.image?.url);
  const items = [
    ['trips', facts.trips, 'ac.nTrips', cover ? 'photo' : <HouseIcon.ticket size={16} />],
    ['saves', facts.saves, 'ac.nSaves', <HouseIcon.star size={16} />],
    ['photos', facts.photos, 'ac.nPhotos', <CameraIcon size={16} />],
    ['days', facts.dayPlans, 'ac.nDayPlans', 'route'],
    ['friends', facts.friends, 'ac.nFriends', 'faces'],
    ['chats', facts.chats, 'ac.nChats', <AiTag />],
  ].filter(([, n]) => n != null);
  if (!items.length) return null;
  return (
    <dl className="ac-know ac-dtiles" aria-label={t('ac.keeps')}>
      {items.map(([k, n, label, art]) => (
        <div key={k} className={`ac-dt ac-dt-${k}${art === 'photo' ? ' is-photo' : ''}`}>
          {art === 'photo' && (
            <span className="ac-dt-bg" aria-hidden="true">
              <HeroImage url={cover.image.url} city={cover.city} iso2={cover.iso2} maxWidth={320} sizes="120px" ratio={[1, 1]} />
            </span>
          )}
          <span className="ac-dt-art" aria-hidden="true">
            {art === 'photo' ? <HouseIcon.ticket size={16} />
              : art === 'route' ? (
                <svg className="ac-dt-route" viewBox="0 0 64 32" focusable="false">
                  <path d="M6 26 C 20 26, 18 8, 32 10 S 50 22, 58 6" />
                  <circle cx="6" cy="26" r="4" /><circle cx="32" cy="10" r="4" /><circle cx="58" cy="6" r="4" />
                </svg>
              )
                : art === 'faces' ? (facts.friendPeople?.length ? <ToneFaces people={facts.friendPeople} size="sm" max={3} /> : <HouseIcon.people size={16} />)
                  : art}
          </span>
          <dt>{t(label)}</dt>
          <dd>{n}</dd>
        </div>
      ))}
    </dl>
  );
}

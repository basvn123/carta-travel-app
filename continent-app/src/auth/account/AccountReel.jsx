import React from 'react';
import { localTownName } from '../../lib/townNames.js';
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
      <span className="ac-cover-pill"><HouseIcon.pin size={14} />{t('ac.nextTrip', { city: localTownName(dest.id, dest.city, t.lang) })}</span>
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
 * trips' places as polaroids, the friends' faces. A plain list, not a
 * description list: a dl may hold only its terms and values, and these hold
 * pictures too. A screen reader still hears "Countries 12".
 */
export function FigureTiles({ facts, destinations }) {
  const { t } = useI18n();
  const codes = (facts.countryNames || []).map((n) => COUNTRY_ISO2[n]).filter(Boolean);
  const codeSet = new Set(codes);
  const shots = (facts.tripPlaces || []).map((id) => destinations?.[id]).filter((d) => d?.image?.url).slice(0, 3);
  const tiles = [
    facts.countries != null && (
      <li className="ac-ft ac-ft-map" key="countries">
        <EuropeMini codes={codeSet} />
        <span className="ac-ft-t">{t('ac.nCountries')}</span>
        <b className="ac-ft-n">{facts.countries}</b>
        {codes.length > 0 && (
          <span className="ac-ft-codes" aria-hidden="true">
            {codes.slice(0, 7).map((c) => <i key={c}>{c}</i>)}
            {codes.length > 7 && <i>+{codes.length - 7}</i>}
          </span>
        )}
      </li>
    ),
    facts.trips != null && (
      // Owner 2026-11-29 ("lots of empty space"): the trips' own photos fill
      // the tile, side by side, the figure in white on their fade.
      <li className={`ac-ft ac-ft-side ac-ft-trips${shots.length ? ' has-photo' : ''}`} key="trips">
        {shots.length > 0 && (
          <span className="ac-ft-mos" aria-hidden="true">
            {shots.map((d) => (
              <HeroImage key={d.id || d.city} url={d.image.url} city={d.city} iso2={d.iso2} maxWidth={320} sizes="120px" ratio={[3, 4]} eager />
            ))}
          </span>
        )}
        <span className="ac-ft-t">{t('ac.nTrips')}</span>
        <b className="ac-ft-n">{facts.trips}</b>
        {shots.length > 0 && <span className="ac-ft-sub">{shots.map((d) => localTownName(d.id, d.city, t.lang)).join(', ')}</span>}
      </li>
    ),
    facts.friends != null && (
      <li className="ac-ft ac-ft-side ac-ft-fr" key="friends">
        <span className="ac-ft-t">{t('ac.nFriends')}</span>
        <b className="ac-ft-n">{facts.friends}</b>
        {facts.friendPeople?.length > 0 && (
          <span className="ac-ft-sub">{facts.friendPeople.map((p) => p.name).filter(Boolean).join(', ')}</span>
        )}
        {facts.friendPeople?.length > 0 && <ToneFaces people={facts.friendPeople} size="sm" max={3} />}
      </li>
    ),
  ].filter(Boolean);
  if (!tiles.length) return null;
  const hasMap = facts.countries != null;
  return <ul className={`ac-figs n-${tiles.length}${hasMap ? ' has-map' : ''}`}>{tiles}</ul>;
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
          {code && <span className="ac-tk-city">{localTownName(code, v.home, t.lang)}</span>}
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
 * What Viantra keeps, as an archive shelf (owner picked direction B,
 * 2026-11-29: "do something different, the quality of the reels"). Each
 * count is drawn as the thing it counts: trips as a fanned stack of trip
 * cards, saves as shingled place cards with the bookmark, photos as a
 * contact sheet of the traveller's own photos (empty frames when there are
 * none on this device, never catalogue pictures), day plans as a small day
 * timeline, friends as their faces, AI chats as the newest exchange. Every
 * picture is decorative; the description list carries the counts (.ac-know).
 */
const Img = ({ d, sizes = '96px' }) => (
  <HeroImage url={d.image.url} city={d.city} iso2={d.iso2} maxWidth={320} sizes={sizes} ratio={[1, 1]} />
);

function ShelfArt({ k, facts, destinations }) {
  const { t } = useI18n();
  const dest = (ids) => (ids || []).map((id) => destinations?.[id]).filter((d) => d?.image?.url).slice(0, 3);
  if (k === 'trips') {
    const ds = dest(facts.tripPlaces);
    if (!ds.length) return <span className="ac-ob-ico"><HouseIcon.ticket size={18} /></span>;
    return <span className="ac-ob-stack">{ds.map((d, i) => <span key={d.id || d.city} style={{ '--i': i }}><Img d={d} /></span>)}</span>;
  }
  if (k === 'saves') {
    const ds = dest(facts.savePlaces);
    if (!ds.length) return <span className="ac-ob-ico"><HouseIcon.star size={18} /></span>;
    return (
      <span className="ac-ob-shing">
        {ds.map((d, i) => (
          <span key={d.id || d.city} style={{ '--i': i }}>
            <span className="ac-ob-th"><Img d={d} sizes="32px" /></span>
            <span className="ac-ob-nm">{localTownName(d.id, d.city, t.lang)}</span>
            <i className="ac-ob-mark" />
          </span>
        ))}
      </span>
    );
  }
  if (k === 'photos') {
    const own = (facts.photoSrcs || []).slice(0, 12);
    return (
      <span className={`ac-ob-sheet${own.length ? '' : ' is-empty'}`}>
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i}>{own[i] ? <img src={own[i]} alt="" loading="lazy" decoding="async" /> : null}</span>
        ))}
      </span>
    );
  }
  if (k === 'days') {
    return (
      <span className="ac-ob-days">
        {[1, 0.7, 0.42].map((w, i) => (
          <span key={i}><i />{t('day.dayN', { n: i + 1 })}<b style={{ '--w': w }} /></span>
        ))}
      </span>
    );
  }
  if (k === 'friends') {
    return facts.friendPeople?.length
      ? <span className="ac-ob-faces"><ToneFaces people={facts.friendPeople} size="lg" max={3} /></span>
      : <span className="ac-ob-ico"><HouseIcon.people size={18} /></span>;
  }
  if (k === 'chats') {
    const c = facts.lastChat;
    if (!c) return <span className="ac-ob-ico"><AiTag /></span>;
    return (
      <span className="ac-ob-chat">
        <span className="is-me">{c.q}</span>
        {c.a && <span className="is-vi"><AiTag />{c.a}</span>}
      </span>
    );
  }
  return null;
}

export function DataTiles({ facts, destinations }) {
  const { t } = useI18n();
  const items = [
    ['trips', facts.trips, 'ac.nTrips'],
    ['saves', facts.saves, 'ac.nSaves'],
    ['photos', facts.photos, 'ac.nPhotos'],
    ['days', facts.dayPlans, 'ac.nDayPlans'],
    ['friends', facts.friends, 'ac.nFriends'],
    ['chats', facts.chats, 'ac.nChats'],
  ].filter(([, n]) => n != null);
  if (!items.length) return null;
  const ownPhotos = (facts.photoSrcs || []).length > 0;
  return (
    <dl className="ac-know ac-shelf" aria-label={t('ac.keeps')}>
      {items.map(([k, n, label]) => (
        <div key={k} className={`ac-ob ac-ob-k-${k}${k === 'photos' && ownPhotos ? ' is-dark' : ''}`}>
          <span className="ac-ob-art" aria-hidden="true"><ShelfArt k={k} facts={facts} destinations={destinations} /></span>
          <dt>{t(label)}</dt>
          <dd>{n}</dd>
        </div>
      ))}
    </dl>
  );
}

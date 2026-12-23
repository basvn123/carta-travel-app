import React, { useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Switch } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { COUNTRY_ISO2 } from '../components/CountryFlag.jsx';
import { cleanPayLink } from '../auth/groupExpenses.js';
import { useEuropeMap } from '../auth/mytrips/atlas/plateData.js';
import { useVisitedCountries } from '../lib/visitedCountries.js';
import { favDestIds } from '../lib/favorites.js';
import { useTogether, togetherActions } from './useTogether.js';
import { MiniButton, useSend } from './ui/MiniButton.jsx';

/**
 * "Friends see" (T932, migration 056): one switch per kind of sharing, read
 * by the friend projections on the server. Trips stay chosen one by one in
 * My trips, as since 011. Saves are off until switched on. What a trip cost
 * is never shown to friends, so there is no switch for it (owner, T937).
 *
 * K1 (reel tabs v2, checkpoint E, `friends-you.png`, `friends-add-friend.png`):
 * the same four switches, each on a row with its mark; SeeCard shows what
 * they let through as four small pictures, from what the server shares:
 * the countries marked as visited (user_settings.visitedCountries) and the
 * saves (user_settings.favorites). Tips have no count on this device, so
 * that part says "On" or "Hidden"; nothing is made up.
 */
const ROWS = [
  ['showCountries', 'fr.swCountries', 'pin'],
  ['showSaves', 'fr.swSaves', 'heartSolid'],
  ['showTips', 'fr.swTips', 'edit'],
  ['showMeet', 'fr.swMeet', 'whenDates'],
];

// The Europe plate's window for a small picture: the mainland from Iberia
// to the Baltic (plate units, as the Account page's countries tile).
const EU_VIEW = '90 300 600 700';

function EuropeMini({ names }) {
  const geo = useEuropeMap();
  if (!geo) return null;
  const been = new Set(names.map((n) => COUNTRY_ISO2[n]).filter(Boolean));
  return (
    <svg className="fr-see-map" viewBox={EU_VIEW} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <path className="fr-see-ctx" d={geo.context} />
      {geo.countries.map((c) => <path key={c.cc} className={been.has(c.cc) ? 'is-been' : undefined} d={c.d} />)}
    </svg>
  );
}

/** What friends see of you, as four pictures: one per switch. */
export function SeeCard({ title, titleId, favorites, destinations }) {
  const { t } = useI18n();
  const s = useTogether();
  const countries = useVisitedCountries();
  const vis = s.visibility;
  const saves = favorites && typeof favorites.size === 'number' ? favorites.size : null;
  let shots = [];
  try { shots = favDestIds(favorites).map((id) => destinations?.[id]).filter((d) => d?.image?.url).slice(0, 3); } catch { shots = []; }
  const word = (n, one, many) => t(n === 1 ? one : many);
  const parts = [
    {
      key: 'c', on: vis.showCountries, icon: 'pin', pic: <EuropeMini names={countries} />,
      fig: String(countries.length), word: word(countries.length, 'fr.seeCountry', 'fr.seeCountries'),
    },
    {
      key: 's', on: vis.showSaves, icon: 'heartSolid',
      pic: shots.length ? (
        <span className="fr-see-stack">
          {shots.map((d) => (
            <span key={d.id || d.city} className="fr-see-pic">
              <HeroImage url={d.image.url} city={d.city} iso2={d.iso2} maxWidth={160} sizes="40px" ratio={[3, 4]} />
            </span>
          ))}
        </span>
      ) : null,
      fig: saves === null ? t('fr.seeOn') : String(saves), word: word(saves, 'fr.seeSave', 'fr.seeSaves'),
    },
    { key: 't', on: vis.showTips, icon: 'edit', fig: t('fr.seeOn'), word: t('fr.seeTips') },
    { key: 'm', on: vis.showMeet, icon: 'whenDates', fig: t('fr.seeOn'), word: t('fr.seeMeet') },
  ];
  return (
    <section className="fr-see-sect" aria-labelledby={titleId}>
      <h2 className="fr-see-h" id={titleId}>{title}</h2>
      <ul className="fr-see">
        {parts.map((p) => {
          const Icon = HouseIcon[p.icon];
          return (
          <li key={p.key} className={p.on ? undefined : 'is-off'}>
            {(p.on && p.pic) || <i className="fr-see-q" aria-hidden="true"><Icon size={22} /></i>}
            <b className="num">{p.on ? p.fig : t('fr.seeHidden')}</b>
            <small>{p.word}</small>
          </li>
          );
        })}
      </ul>
    </section>
  );
}

export function FriendsSee({ onOpenSaved }) {
  const { t } = useI18n();
  const s = useTogether();
  const [error, setError] = useState('');
  const flip = (key, on) => {
    setError('');
    togetherActions.setVisibility({ [key]: on }).catch(() => setError(t('friends.unavailable')));
  };
  return (
    <div className="fr-sws">
      {ROWS.map(([key, label, icon]) => {
        const Icon = HouseIcon[icon];
        return (
          <Switch key={key} className="fr-sw" checked={!!s.visibility[key]} onChange={(on) => flip(key, on)}
            label={<><i className="fr-sw-i" aria-hidden="true"><Icon size={18} /></i><span>{t(label)}</span></>} />
        );
      })}
      {/* Trips are shown one by one in My trips (011): the row opens it. */}
      <div className="fr-door">
        <i className="fr-door-i" aria-hidden="true"><HouseIcon.ticket size={20} /></i>
        <span className="fr-door-tx">{t('fr.swTrips')}</span>
        {onOpenSaved && (
          <Pressable className="fr-door-end" haptic="tick" onClick={onOpenSaved}>
            <span>{t('saved.yourTrips')}</span><HouseIcon.next size={16} />
          </Pressable>
        )}
      </div>
      {error && <p className="fr-line-fail" role="alert">{error}</p>}
    </div>
  );
}

/**
 * Your payment link for group trips (T940, migration 058): an https address
 * (Tikkie, bunq.me, a Revolut link) shown only to the members of your group
 * trips, on Settle up, where they owe you. Not drawn before 058. Save is the
 * small button with working, done and failed.
 */
export function PayLink() {
  const { t } = useI18n();
  const s = useTogether();
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [state, run, reset] = useSend();
  if (s.payLinkMissing) return null;
  const value = draft ?? s.payLink ?? '';
  const save = async (e) => {
    e?.preventDefault?.();
    if (draft === null) return;
    const url = cleanPayLink(value);
    if (url === null) { setError(t('tg2.payLinkBad')); return; }
    setError('');
    if (await run(() => togetherActions.setPayLink(url))) setDraft(null);
    else setError(t('friends.unavailable'));
  };
  return (
    <form className="fr-pay" onSubmit={save} noValidate>
      <div className="fr-field">
        <label className="sr-only" htmlFor="fr-pay-in">{t('tg2.payLink')}</label>
        <input id="fr-pay-in" type="url" inputMode="url" value={value} maxLength={300} placeholder={t('fr.payLinkPh')}
          aria-invalid={error ? true : undefined} aria-describedby={error ? 'fr-pay-err' : undefined}
          onChange={(e) => { setDraft(e.target.value); setError(''); if (state) reset(); }} />
        <MiniButton state={state} doneLabel={t('fr.saved')} haptic="confirm"
          aria-disabled={draft === null && !state ? 'true' : undefined} onClick={save}>{t('tg.save')}</MiniButton>
      </div>
      {error && <p className="fr-line-fail" id="fr-pay-err" role="alert">{error}</p>}
    </form>
  );
}

/** Your link as a QR code, drawn by qrcode-generator, loaded on first use. */
export function QrCode({ url, label }) {
  const [cells, setCells] = useState(null);
  useEffect(() => {
    let live = true;
    if (!url) return undefined;
    import('qrcode-generator').then((m) => {
      const make = m.default || m;
      const code = make(0, 'M');
      code.addData(url);
      code.make();
      const n = code.getModuleCount();
      const rects = [];
      for (let r = 0; r < n; r += 1) {
        let c = 0;
        while (c < n) {
          if (!code.isDark(r, c)) { c += 1; continue; }
          let e = c;
          while (e < n && code.isDark(r, e)) e += 1;
          rects.push([c, r, e - c]);
          c = e;
        }
      }
      if (live) setCells({ n, rects });
    }).catch(() => { if (live) setCells(false); });
    return () => { live = false; };
  }, [url]);
  if (cells === false) return null;
  if (!cells) return <span className="tg-qr-wait" aria-hidden="true" />;
  return (
    <span className="tg-qr">
      <svg viewBox={`-1 -1 ${cells.n + 2} ${cells.n + 2}`} role="img" aria-label={label} shapeRendering="crispEdges">
        {cells.rects.map(([x, y, w]) => <rect key={`${x}:${y}`} x={x} y={y} width={w + 0.02} height={1.02} />)}
      </svg>
    </span>
  );
}

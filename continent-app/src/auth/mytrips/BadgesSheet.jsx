import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { countryName } from '../../lib/countryName.js';
import { NAME_OF } from './atlas/plateData.js';
import { CalendarIcon, GlobeIcon, MountainIcon, TrainIcon, ArrowLeftIcon, ArrowRightIcon } from '../../components/Icons.jsx';

const BADGE_ICON = { region: GlobeIcon, next: GlobeIcon, nightTrain: TrainIcon, longest: CalendarIcon, north: MountainIcon, ten: GlobeIcon };
const R = 26;
const C = 2 * Math.PI * R;
const MR = 80;
const MC = 2 * Math.PI * MR;

/**
 * One badge in full (K1, owner 2026-12-09, comp round 5 section 1: "no white
 * background, graphical, outstanding"): on the sheet's sand, a medal whose
 * ring fills as far as the traveller has come, with the count in its core
 * (an earned badge: a solid umber medal with rays); its name and one line
 * on what it takes or what it holds; its countries as stamps, filled with
 * the flag once you were there. The arrows and the dots move to the next
 * badge; Back returns to the rings.
 */
function BadgeDetail({ items, at, onAt, onBack }) {
  const { t } = useI18n();
  const b = items[at];
  const Icon = BADGE_ICON[b.key] || GlobeIcon;
  const frac = b.earned ? 1 : b.need ? Math.min(b.have || 0, b.need) / b.need : 0;
  const left = b.need ? Math.max(0, b.need - (b.have || 0)) : 0;
  const line = b.earned ? (b.sub || t('vr.earned')) : b.sub;
  const go = (d) => onAt((at + d + items.length) % items.length);
  return (
    <div className={`mte-bd${b.earned ? ' is-got' : ''}`} role="group" aria-roledescription="badge" aria-label={b.label} key={b.id}>
      <div className="mte-bd-nav">
        <Pressable className="mte-bd-disc" haptic="tick" aria-label={t('mte.badgesAll')} onClick={onBack}><ArrowLeftIcon size={18} /></Pressable>
        <span className="mte-bd-pos">{t('mt.nOf', { n: at + 1, total: items.length })}</span>
        <Pressable className="mte-bd-disc" haptic="tick" aria-label={t('mte.badgeNext')} onClick={() => go(1)}><ArrowRightIcon size={18} /></Pressable>
      </div>
      <div className="mte-bd-stage" aria-hidden="true">
        <span className="mte-bd-glow" />
        <span className="mte-bd-medal">
          {b.earned && <span className="mte-bd-rays" />}
          <svg viewBox="0 0 200 200">
            <defs>
              <linearGradient id="mte-bd-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="g0" /><stop offset="1" className="g1" /></linearGradient>
            </defs>
            {!b.earned && <circle className="trk" cx="100" cy="100" r={MR} />}
            {frac > 0 && <circle className="arc" cx="100" cy="100" r={MR} strokeDasharray={`${MC * frac} ${MC}`} transform="rotate(-90 100 100)" />}
            {!b.earned && b.need > 0 && b.need <= 12 && <circle className="ticks" cx="100" cy="100" r={MR} strokeDasharray={`3 ${MC / b.need - 3}`} transform="rotate(-90 100 100)" />}
          </svg>
          <span className="mte-bd-core">
            {b.need ? (
              <><b className="num">{b.earned ? b.need : Math.min(b.have || 0, b.need)}</b><small>{t('mt.bdOf', { n: b.need })}</small></>
            ) : <Icon size={52} />}
          </span>
        </span>
      </div>
      <h3 className="mte-bd-name">{b.label}</h3>
      {!b.earned && left > 0 ? (
        <p className="mte-bd-line">{t(left === 1 ? 'mt.bdLeft1' : 'mt.bdLeftN', { n: left })}</p>
      ) : null}
      {/* Owner 2026-12-09: the stamps already name the countries; the line goes when they show. */}
      {line && !(b.stamps?.length > 0) && <p className="mte-bd-sub">{line}</p>}
      {b.earned && <p className="mte-bd-when"><span>{t('vr.earned')}</span></p>}
      {b.stamps?.length > 0 && (
        <ul className={`mte-bd-stamps${b.stamps.length <= 4 ? ' is-few' : ''}`}>
          {b.stamps.map((s, i) => (
            <li key={s.cc || `n${i}`} className={s.got ? 'is-got' : ''}>
              <span className="mte-bd-st" aria-hidden="true">{s.got && s.cc ? <CountryFlag country={s.cc} size={18} /> : s.cc ? '' : s.n}</span>
              <small>{s.cc ? countryName(s.cc, NAME_OF[s.cc] || s.cc) : ''}{s.cc && !s.got ? <span className="sr-only">, {t('mt.ctyNotYet')}</span> : null}</small>
            </li>
          ))}
        </ul>
      )}
      <div className="mte-bd-dots" aria-hidden="true">
        {items.map((x, i) => <Pressable tabIndex={-1} key={x.id} className={i === at ? 'is-at' : ''} onClick={() => onAt(i)} />)}
      </div>
    </div>
  );
}

/**
 * Every badge (K1; owner 2026-12-09: the same rings as the Friends
 * milestones, so the two read as one family). An earned badge is a solid
 * umber disc, one ahead a hairline ring that fills as far as the traveller
 * has come (a region's countries, ten countries). A tap opens the badge in
 * full in the same sheet (BadgeDetail).
 *   items [{ id, key, label, sub, earned, have?, need?, stamps? }]
 */
export function BadgesSheet({ items, anchorRef = null, onClose }) {
  const { t } = useI18n();
  const [at, setAt] = useState(-1);
  const earned = items.filter((b) => b.earned).length;
  // In a badge's detail the nav says the position; the earned count would read as the same "n of 10".
  return (
    <SheetShell
      title={<>{t('mte.badges')}{at < 0 && <> <small className="mte-badges-n">{t('mt.nOf', { n: earned, total: items.length })}</small></>}</>}
      onClose={onClose}
      labelId="mte-badges-title"
      width={440}
      anchorRef={anchorRef}
      className="mte-menu-sheet mte-badges"
    >
      {at >= 0 && items[at] ? (
        <BadgeDetail items={items} at={at} onAt={setAt} onBack={() => setAt(-1)} />
      ) : (
        <>
          <div className="vr-stamps mte-stamps" role="list" aria-labelledby="mte-badges-title">
            {items.map((b, i) => {
              const Icon = BADGE_ICON[b.key] || GlobeIcon;
              const frac = b.earned ? 1 : b.need ? Math.min(b.have || 0, b.need) / b.need : 0;
              const state = b.earned ? t('vr.earned') : b.need ? t('vr.ofN', { i: Math.min(b.have || 0, b.need), n: b.need }) : t('vr.locked');
              return (
                <div role="listitem" key={b.id} className="mte-stamp-li">
                  <Pressable type="button" haptic="tick" className={`vr-stamp${b.earned ? ' is-got' : ''}`}
                    data-earned={b.earned ? 'yes' : 'no'} onClick={() => setAt(i)}>
                    <svg viewBox="0 0 60 60" aria-hidden="true">
                      <circle className="vr-stamp-track" cx="30" cy="30" r={R} />
                      {!b.earned && frac > 0 && (
                        <circle className="vr-stamp-fill" cx="30" cy="30" r={R} strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 30 30)" />
                      )}
                    </svg>
                    <span className="vr-stamp-ic" aria-hidden="true"><Icon size={22} /></span>
                    <span className="vr-stamp-n">{b.label}</span>
                    <span className="sr-only">{state}</span>
                  </Pressable>
                </div>
              );
            })}
          </div>
          <p className="mte-stamp-hint">{t('mt.badgeTap')}</p>
        </>
      )}
    </SheetShell>
  );
}

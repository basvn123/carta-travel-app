import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { formatMoney } from '../../lib/money.js';
import { shortDuration } from '../../planner/finder/finderText.js';
import { firstName, dateLocale } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { FullScreen } from './FullScreen.jsx';
import { StepIcon } from './stepIcons.jsx';
import { placeView } from './whereView.js';

/**
 * A place from Waar's Stand, full screen (K1, Friends round 5, comp v13
 * board F; owner note 67 k: the screen a tap on the Stand opened was not
 * worked out). Top to bottom:
 *
 *   the photo     to the very top edge, a glass close and a glass menu; the
 *                 "Leidt" (or "Gelijk") chip, the name and the country
 *   who           the faces of the hearts with "<names> willen erheen", the
 *                 crosses as "<names> liever niet", the day's warmth
 *   two tiles     the nights with the stay and its day price, and Jouw
 *                 vlucht: your fare, or "Nog niet" with "Zoek je vlucht"
 *   the total     "Tot nu toe, voor jou" (or "Alles samen") with the sum of
 *                 the real lines only (whereView.placeView, allIn)
 *   cross, heart  your mark, pressed when it is yours
 *   the owner     "Kies deze bij gelijkspel" at a tie (086)
 *   the menu      "Verwijder <plek>" for the proposer or the owner
 */
export function StandPlace({
  p, place, country, d, photo, chip, tally, me, members, fig, nights, flightLink,
  canVote, onVote, canRemove, onRemove, tiePick = null, onClose,
}) {
  const { t, lang } = useI18n();
  const [menu, setMenu] = useState(false);
  const closeRef = useRef(null);
  const menuRef = useRef(null);
  const eur = (n) => formatMoney(n, { locale: lang, precision: 'whole' });
  const v = placeView({ tally, fare: fig.sum.flight, dayEur: fig.dayEur, nights });
  const person = (id) => members.find((m) => m.userId === id) || { userId: id, name: '' };
  const nameOf = (id) => (id === me ? t('tg.you') : firstName(person(id).name));
  const list = (ids) => {
    const names = ids.map(nameOf);
    try { return new Intl.ListFormat(dateLocale(lang), { type: 'conjunction' }).format(names); } catch { return names.join(', '); }
  };
  const faces = (ids) => (
    <span className="f5t-faces-row" aria-hidden="true">
      {ids.slice(0, 4).map((id) => { const m = person(id); return <Face key={id} id={id} me={me} name={m.name} emoji={m.emoji} size="s" />; })}
    </span>
  );
  const nightsText = v.nights ? t(v.nights === 1 ? 'fr.night1' : 'tf.cmp.same.nights', { n: v.nights }) : t('f5t.stay');
  const pressMenu = () => {
    setMenu((x) => !x);
    requestAnimationFrame(() => menuRef.current?.querySelector('[role="menuitem"]')?.focus?.());
  };

  return (
    <FullScreen labelId="f5t-place-h" className="f5t-place" onClose={onClose} initialFocusRef={closeRef}
      skipEscape={() => { if (!menu) return false; setMenu(false); return true; }}>
      {(close) => (
        <>
          <div className="f5t-hero">
            <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="f5t-hero-img"
              maxWidth={1280} sizes="(min-width: 769px) 720px, 100vw" ratio={[4, 3]} />
            <span className="f5t-hero-shade" aria-hidden="true" />
            <div className="f5t-hero-bar">
              <Pressable ref={closeRef} className="f5t-glass" haptic="tick" aria-label={t('detail.close')} onClick={close}>
                <HouseIcon.close size={22} />
              </Pressable>
              {canRemove && (
                <span className="f5t-menu-wrap" ref={menuRef}>
                  <Pressable className="f5t-glass" haptic="tick" aria-haspopup="menu" aria-expanded={menu}
                    aria-label={t('f5t.moreOf', { place })} onClick={pressMenu}>
                    <HouseIcon.more size={22} />
                  </Pressable>
                  {menu && (
                    <span className="f5t-menu" role="menu" aria-label={t('f5t.moreOf', { place })}>
                      <Pressable role="menuitem" className="f5t-menu-i" haptic="tick" onClick={() => { setMenu(false); onRemove(); }}>
                        <HouseIcon.bin size={20} />{t('vr.removeProposal', { place })}
                      </Pressable>
                    </span>
                  )}
                </span>
              )}
            </div>
            <div className="f5t-hero-t">
              {chip && <span className="f5t-lead"><StepIcon.flag size={16} />{t(chip === 'tied' ? 'fr.tied' : 'vr.leads')}</span>}
              <h2 id="f5t-place-h">{place}</h2>
              {country && <p>{country}</p>}
            </div>
          </div>

          <div className="f5t-place-b">
            <div className="f5t-who-row">
              {v.going.length > 0 && faces(v.going)}
              <b className="f5t-who-say">
                {!v.going.length ? t('f5t.noHearts') : v.going.length > 1 ? t('f5t.wantGo', { names: list(v.going) }) : v.going[0] === me ? t('f5t.wantGoYou') : t('f5t.wantGo1', { names: list(v.going) })}
              </b>
              {Number.isFinite(fig.warm) && (
                <span className="f5t-warm"><HouseIcon.sun size={18} /><span className="num">{t('fr.deg', { c: Math.round(fig.warm) })}</span></span>
              )}
            </div>
            {v.rather.length > 0 && (
              <p className="f5t-who-row is-rather">{faces(v.rather)}<span>{t('f5t.rather', { names: list(v.rather) })}</span></p>
            )}

            <div className="f5t-tiles">
              <div className="f5t-tile">
                <span className="f5t-tile-l"><HouseIcon.bed size={18} />{nightsText}</span>
                <b className={`num${v.stay == null ? ' is-q' : ''}`}>{v.stay != null ? eur(v.stay) : t('fr.notYet')}</b>
                {v.perDay != null && <small className="num">{t('fr.aDay', { price: eur(v.perDay) })}</small>}
              </div>
              <div className="f5t-tile">
                <span className="f5t-tile-l"><HouseIcon.flight size={18} />{t('f5t.yourFlight')}</span>
                <b className={`num${v.flight == null ? ' is-q' : ''}`}>{v.flight != null ? eur(v.flight) : t('fr.notYet')}</b>
                {v.flight == null && flightLink && (
                  <a className="f5t-tile-go" href={flightLink} target="_blank" rel="noopener noreferrer">{t('f5t.findFlight')}</a>
                )}
                {v.flight != null && Number.isFinite(fig.mins) && fig.mins > 0 && <small className="num">{shortDuration(t, fig.mins)}</small>}
              </div>
            </div>
            <p className="f5t-total">
              <span>{t(v.complete ? 'fr.allInYouCap' : 'fr.soFarYouCap')}</span>
              <b className={`num${v.total == null ? ' is-q' : ''}`}>{v.total != null ? eur(v.total) : t('fr.notYet')}</b>
            </p>

            {canVote && (
              <div className="f4s-twins f5t-twins">
                <Pressable className="f4s-twin is-against" aria-pressed={p.mine === -1} aria-label={t('fr.againstPlace', { place })} onClick={() => onVote(-1)}>
                  <HouseIcon.close size={26} />
                </Pressable>
                <Pressable className="f4s-twin is-for" aria-pressed={p.mine === 1} aria-label={t('fr.forPlace', { place })} onClick={() => onVote(1)}>
                  <HouseIcon.heartSolid size={28} />
                </Pressable>
              </div>
            )}
            {tiePick}
          </div>
        </>
      )}
    </FullScreen>
  );
}

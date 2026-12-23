import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../../i18n/index.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { HeroImage } from '../../../components/HeroImage.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { useWhereabouts } from '../../../lib/useWhereabouts.js';
import { loadAllJourneyCards } from '../../../lib/journeys.js';
import { countryName } from '../../../lib/countryName.js';
import { activeLocale } from '../../../lib/localeState.js';
import { prefersReducedMotion } from '../../../lib/motion.js';
import { haptic } from '../../../lib/haptics.js';
import { useFocusTrap } from '../../../hooks/useFocusTrap.js';
import { pickSurprise, surpriseInputs } from './pickSurprise.js';
import { useFitLines } from './fitLines.js';
import '../../../styles/97-plan-r1b-s.css';

// The two side cards change places twice (2 x --dur-shuffle), then the top
// card flips; "Schud opnieuw" first turns it back (--dur-4).
const SHUFFLE_MS = 1800;
const TURN_BACK_MS = 480;
// What was shown this session, so opening Verras me again brings a new trip.
const SEEN_KEY = 'carta.surpriseSeen.v1';
const readSeen = () => {
  try { return JSON.parse(sessionStorage.getItem(SEEN_KEY) || '[]').filter((x) => typeof x === 'string'); } catch { return []; }
};
const writeSeen = (seen) => {
  try { sessionStorage.setItem(SEEN_KEY, JSON.stringify(seen.slice(-300))); } catch { /* storage blocked: no memory */ }
};
const RIBBON = { solo: 'solo', couple: 'couple', friends: 'group', group: 'group', family: 'family' };

function monthName(m) {
  try {
    return new Intl.DateTimeFormat(activeLocale(), { month: 'long' }).format(new Date(2026, m - 1, 15));
  } catch {
    return String(m);
  }
}

/** The face of the flipped card: photo, ribbon, title and "N dagen, land". */
function Front({ card, ribbon }) {
  const { t } = useI18n();
  const titleRef = useRef(null);
  useFitLines(titleRef, card.title, { lines: 4, min: 17 });
  return (
    <div className="psr-front">
      <HeroImage url={card.hero.url} className="psr-img" maxWidth={1280} ratio={[3, 4]} sizes="(min-width: 1024px) 320px, 70vw" />
      <span className="psr-ribbon"><HouseIcon.heartSolid size={14} />{ribbon}</span>
      <span className="psr-tx">
        <b className="psr-name" ref={titleRef}>{card.title}</b>
        <span className="psr-sub">{t('pf.surprise.sub', { n: card.days, country: countryName(card.cc, card.country) })}</span>
      </span>
    </div>
  );
}

/**
 * Verras me (K1, Plan round 1b, comp v6-2, owner notes 77 d and 78): a
 * full-screen surprise on the umber ground. Three cards shuffle, the top one
 * flips to one ready-made trip that fits the season, the start and the
 * active style (pickSurprise.js), with chips for why, each from a real
 * input. "Plan deze reis" opens that trip's own page with its price (the
 * door Custom Trips uses); "Schud opnieuw" shuffles to the next pick; the
 * cross goes back to Plan. No quiet "show all trips" pill (owner note 79:
 * "remove"); Plan met Viantra and the ticket reach the priced list. Reduced
 * motion: no shuffle, no flip, the card shows at once.
 *
 *   onClose()        back to Plan home
 *   onPlan(card)     open that journey (its page, priced)
 */
export function SurpriseScreen({ onClose, onPlan }) {
  const { t } = useI18n();
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const style = useSettings()?.travelStyles?.active || null;
  const where = useWhereabouts();
  const [cards, setCards] = useState(null);
  const [pick, setPick] = useState(null);
  const [phase, setPhase] = useState(() => (prefersReducedMotion() ? 'open' : 'shuffle'));
  const timers = useRef([]);
  const seed = useRef(Math.floor(Math.random() * 2 ** 31));
  const seen = useRef(readSeen());

  const inputs = useMemo(
    () => surpriseInputs({ style, where, month: new Date().getMonth() + 1 }),
    // The pick reads the style's party and the start; a rename does not count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [style?.id, style?.who?.kind, style?.who?.kids, style?.who?.babies, style?.who?.slowWalkers, where.kind, where.name, where.iso2, where.point?.lat],
  );

  useEffect(() => {
    let live = true;
    loadAllJourneyCards().then((c) => { if (live) setCards(c || []); }).catch(() => { if (live) setCards([]); });
    return () => { live = false; };
  }, []);

  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const next = () => {
    seed.current += 1;
    const p = pickSurprise(cards || [], inputs, { seed: seed.current, seen: seen.current });
    if (p) { seen.current = p.seen; writeSeen(p.seen); }
    setPick(p);
    return p;
  };

  // The first pick once the cards are in, then the flip.
  useEffect(() => {
    if (!cards || pick) return;
    if (!next()) { setPhase('open'); return; }
    if (prefersReducedMotion()) { setPhase('open'); return; }
    later(() => { setPhase('open'); haptic('tick'); }, SHUFFLE_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);

  const again = () => {
    if (phase !== 'open') return;
    if (prefersReducedMotion()) { next(); return; }
    setPhase('back');
    later(() => { next(); setPhase('shuffle'); }, TURN_BACK_MS);
    later(() => { setPhase('open'); haptic('tick'); }, TURN_BACK_MS + SHUFFLE_MS);
  };

  const close = () => { haptic('tick'); onClose(); };
  useFocusTrap(panelRef, close, { initialFocusRef: closeRef });

  const card = pick?.card || null;
  const fit = pick?.fit || null;
  const party = inputs.party;
  // Two other trips for the side cards: photos only, never a word.
  const sides = useMemo(() => {
    const list = (cards || []).filter((c) => c.hero?.url && c.id !== card?.id);
    if (list.length < 2) return [];
    const at = Math.abs(seed.current) % list.length;
    return [list[at], list[(at + 7) % list.length]];
  }, [cards, card?.id]);
  const chips = card && fit ? [
    party && fit.style && { key: 'who', icon: HouseIcon.people, text: t(`styles.t.${party}`) },
    inputs.iso2 && fit.reach && { key: 'from', icon: HouseIcon.pin, text: t('pf.surprise.from', { country: countryName(inputs.iso2) }) },
    fit.season && { key: 'month', icon: HouseIcon.calendar, text: t('pf.surprise.month', { month: monthName(fit.season) }) },
  ].filter(Boolean) : [];
  const empty = cards && !card;
  const open = phase === 'open' && card;

  return createPortal(
    <div className={`psr is-${phase}`} ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="psr-title">
      <div className="psr-col">
        <Pressable ref={closeRef} className="psr-x" aria-label={t('pf.surprise.close')} haptic="tick" onClick={close}>
          <HouseIcon.close size={22} />
        </Pressable>
        <h2 className="psr-title" id="psr-title">{t('pf.surprise.title')}</h2>

        <div className="psr-deck" aria-hidden={!open}>
          {sides.map((c, i) => (
            <div key={c.id} className={`psr-card is-side is-${i ? 'right' : 'left'}`}>
              <HeroImage url={c.hero.url} className="psr-img" maxWidth={640} ratio={[3, 4]} sizes="200px" />
            </div>
          ))}
          <div className="psr-card is-top">
            <div className="psr-back"><span className="psr-dice"><HouseIcon.surprise size={44} /></span></div>
            {card && <Front card={card} ribbon={t(`pf.surprise.for.${RIBBON[party] || 'solo'}`)} />}
          </div>
        </div>

        <p className="sr-only" aria-live="polite">{open ? `${card.title}, ${t('pf.surprise.sub', { n: card.days, country: countryName(card.cc, card.country) })}` : ''}</p>
        {empty && <p className="psr-none">{t('pf.surprise.none')}</p>}
        <ul className="psr-fits" aria-label={t('pf.surprise.title')}>
          {open && chips.map(({ key, icon: Icon, text }) => (
            <li key={key} className="psr-fit"><Icon size={14} />{text}</li>
          ))}
        </ul>

        <div className="psr-acts">
          {!empty && (
            <>
              {/* aria-disabled, not disabled: a key press on Schud opnieuw keeps its focus through the shuffle. */}
              <Pressable className="psr-go" haptic="confirm" aria-disabled={!open} onClick={() => open && onPlan(card)}>
                {t('pf.surprise.plan')}<HouseIcon.arrow size={20} />
              </Pressable>
              <Pressable className="psr-again" haptic="tick" aria-disabled={!open} onClick={again}>
                <HouseIcon.retry size={18} />{t('pf.surprise.again')}
              </Pressable>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

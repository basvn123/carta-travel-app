import React, { useEffect, useMemo, useRef, useState } from 'react';
import { tipsForTrip } from '../lib/cheapTips.js';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { SheetShell } from '../browse/SheetShell.jsx';
import { durationMs } from '../lib/motion.js';
import { monthName } from '../lib/dates.js';
import { stripDashes } from '../lib/format.js';
import { useFirstRun } from '../lib/firstRunContext.js';
import { withCountryMonths } from '../lib/countryMonths.js';
import { HouseIcon } from '../components/HouseIcons.jsx';
import {
  CalendarIcon, TrainIcon, CarIcon, DiningIcon, StarIcon, InfoIcon, BulbIcon, ChevronRightIcon, PlaneIcon, BedIcon, TicketIcon, GlobeIcon,
} from '../components/Icons.jsx';
import { dropTildes, tipCats, toggleKept } from './trip/tripKit.js';
import '../styles/78-trip-kit.css';

// The tip texts themselves are English data in cheapTips.json and
// country_insights.json and wait on a translation pass (row T377-f; the plan
// is in .work/2026-12-11-reizen-round2/lane-C.md). The chips and the card's
// category say one short word each (K1 round 2, L11).
const CAT_KEY = {
  when: 'kit.cat.when', transport: 'kit.cat.transport', flights: 'kit.cat.flights', food: 'kit.cat.food',
  stay: 'kit.cat.stay', activities: 'kit.cat.activities', driving: 'kit.cat.driving',
  connectivity: 'kit.cat.connectivity', see: 'kit.cat.see', know: 'kit.cat.know',
};
const CAT_ICON = {
  when: CalendarIcon, transport: TrainIcon, flights: PlaneIcon, food: DiningIcon, stay: BedIcon,
  activities: TicketIcon, driving: CarIcon, connectivity: GlobeIcon, see: StarIcon, know: InfoIcon,
};
// A card's own topic in country_insights.json, as a deck category.
const INTEL_CAT = { best: 'when', around: 'transport', car: 'driving', food: 'food', see: 'see', know: 'know' };
// How far a card is dragged before letting go skips or keeps it.
const FLING_PX = 80;

const clean = (s) => dropTildes(stripDashes(s || ''));

/** One country's rules as cards of one shape (T458): the best time, getting
 *  around, the car, food, what not to miss and what is good to know. */
function countryCards(country, rec, lang) {
  if (!rec) return [];
  const out = [];
  const card = (key, title, text) => {
    if (!title && !text) return;
    const head = clean(title);
    const body = clean(text);
    // T1011: a body that only repeats the title says nothing more.
    const same = head && body && head.trim().toLowerCase() === body.trim().toLowerCase();
    out.push({ key: `${country}-${key}`, cat: INTEL_CAT[key.replace(/\d+$/, '')] || 'know', country, title: head || body, text: head && !same ? body : '' });
  };
  if (rec.best_months?.length) card('best', rec.best_months.map((m) => monthName(m, lang)).join(', '), rec.best_time_note);
  const ground = rec.bus?.note || rec.rail?.note;
  if (ground) card('around', (rec.bus?.operators || [])[0] || rec.rail?.operator || '', ground);
  if (rec.driving) {
    const d = rec.driving;
    card('car', d.vignette || d.tolls || '', (d.warnings || [])[0] || d.tolls || '');
  }
  if (rec.food?.length) card('food', rec.food.slice(0, 2).join(', '), rec.food.slice(2).join(', '));
  (rec.must_see || []).slice(0, 2).forEach((m, i) => card(`see${i}`, m.name, m.why));
  (rec.insights || []).slice(0, 2).forEach((s, i) => card(`know${i}`, '', s));
  return out;
}

/**
 * Before you go (K1 round 2, L11, comp `Tips.dc.html`): a row at the foot of
 * the trip's kit that opens the tips as a deck in a sheet. One card at a
 * time on a stack, chips for Alles and each category that has tips, "tip 3
 * van 8", progress dashes (a tap jumps to that tip), then Terug, Overslaan
 * and Bewaar, and "Bewaard N", which shows the kept tips. On touch a card
 * swipes: left skips, right keeps; under reduced motion it does not fly.
 * Kept tips live in the trip's extras (`savedTips`) through onSaved.
 *
 *   saved     the kept tip keys;  onSaved(next) writes them (absent: kept for this visit only)
 */
export function CheapTipsSection({ stopDetails = [], tripStart = null, transportPref = null, groupSize = 1, intelRecs = [], saved = null, onSaved = null }) {
  const { t, lang } = useI18n();
  const [sheet, setSheet] = useState(false);
  const [cat, setCat] = useState('all');
  const [at, setAt] = useState(0);
  const [view, setView] = useState('deck');
  const [localKept, setLocalKept] = useState([]);
  const kept = saved || localKept;
  const keep = (next) => { if (onSaved) onSaved(next); else setLocalKept(next); };

  const destinations = useFirstRun()?.data?.destinations;

  const countryNames = useMemo(() => {
    const m = new Map();
    for (const s of stopDetails) {
      if (s.dest?.iso2 && !m.has(s.dest.iso2)) m.set(s.dest.iso2, s.dest.country);
    }
    return m;
  }, [stopDetails]);

  const picked = useMemo(() => tipsForTrip({
    iso2s: [...countryNames.keys()],
    startDate: tripStart,
    transport: (transportPref === 'car' || transportPref === 'owncar') ? 'car' : 'flight',
    groupSize,
  }), [countryNames, tripStart, transportPref, groupSize]);

  const cards = useMemo(() => {
    const out = [];
    for (const { country, rec } of intelRecs) out.push(...countryCards(country, withCountryMonths(rec, country, destinations), lang));
    picked.byCountry.forEach((g) => g.tips.forEach((tip) => {
      out.push({ key: tip.id, cat: CAT_KEY[tip.category] ? tip.category : 'know', country: countryNames.get(g.iso2) || g.iso2, title: clean(tip.title), text: clean(tip.tip), save: clean(tip.savings) });
    }));
    // Europe-wide tips only when nothing was researched for these countries.
    if (!out.length) {
      picked.generic.forEach((tip) => out.push({ key: tip.id, cat: CAT_KEY[tip.category] ? tip.category : 'know', country: '', title: clean(tip.title), text: clean(tip.tip), save: clean(tip.savings) }));
    }
    return out;
  }, [intelRecs, picked, countryNames, lang, destinations]);

  const cats = useMemo(() => tipCats(cards), [cards]);
  const deck = cat === 'all' ? cards : cards.filter((c) => c.cat === cat);
  const card = deck[at] || null;
  const keptCards = cards.filter((c) => kept.includes(c.key));
  useEffect(() => { setAt(0); }, [cat]);

  // The swipe: the top card follows the finger; past FLING_PX it flies off.
  const drag = useRef({ id: null, x0: 0, dx: 0 });
  const [dx, setDx] = useState(0);
  const [fly, setFly] = useState('');
  const settle = (dir) => {
    if (!card) return;
    if (dir === 'keep' && !kept.includes(card.key)) keep(toggleKept(kept, card.key));
    const ms = durationMs('--dur-2');
    if (!ms) { setDx(0); setAt((i) => i + 1); return; }
    setFly(dir === 'keep' ? 'is-out-right' : 'is-out-left');
    window.setTimeout(() => { setFly(''); setDx(0); setAt((i) => i + 1); }, ms);
  };
  const onDown = (e) => {
    if (e.pointerType === 'mouse' || !card || fly) return;
    drag.current = { id: e.pointerId, x0: e.clientX, dx: 0 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks */ }
  };
  const onMove = (e) => {
    if (drag.current.id !== e.pointerId) return;
    drag.current.dx = e.clientX - drag.current.x0;
    setDx(drag.current.dx);
  };
  const onUp = (e) => {
    if (drag.current.id !== e.pointerId) return;
    const d = drag.current.dx;
    drag.current = { id: null, x0: 0, dx: 0 };
    if (d <= -FLING_PX) settle('skip');
    else if (d >= FLING_PX) settle('keep');
    else setDx(0);
  };

  if (!cards.length) return null;

  // The approved picture: one row at the foot of the trip's kit that opens
  // the tips in a sheet (judgement plan B2: no white carousel on the page).
  const door = (
    <section className="bgo is-door">
      <Button variant="secondary" className="itin-tool is-sun bgo-door" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet(true)} data-testid="bgo-door">
        <span className="itin-tool-icon" aria-hidden="true"><BulbIcon size={20} /></span>
        <span className="itin-tool-name">{t('plan.beforeYouGo')}</span>
        <span className="itin-tool-state">{kept.length ? t('kit.tipsKeptOf', { n: cards.length, kept: kept.length }) : t('dayws.kitTipsN', { n: cards.length })}</span>
        <ChevronRightIcon size={16} className="itin-tool-go" aria-hidden="true" />
      </Button>
    </section>
  );
  if (!sheet) return door;

  const Mark = card ? CAT_ICON[card.cat] || BulbIcon : null;
  const where = card?.country || '';
  const head = (
    <span className="tps-head">
      <span>{t('plan.beforeYouGo')}</span>
      <small aria-live="polite">
        {view === 'kept' ? t('kit.keptN', { n: keptCards.length })
          : card ? [where, t('kit.tipOf', { n: at + 1, of: deck.length })].filter(Boolean).join(', ') : t('kit.tipsDone')}
      </small>
    </span>
  );
  const rot = Math.max(-12, Math.min(12, dx / 18));
  // K1 Reizen round 3 (W9): while a card is dragged, the side it goes to
  // shows its mark (a heart keeps, a cross skips), growing with the pull and
  // full once letting go would act.
  const pull = Math.min(1, Math.abs(dx) / FLING_PX);

  return (
    <>
    {door}
    <SheetShell title={head} onClose={() => { setSheet(false); setView('deck'); }} width={520} className="tpsh-sheet bgo-sheet tps-sheet" labelId="bgo-h">
      <section className="tps" aria-labelledby="bgo-h" data-tps={view}>
        {view === 'deck' && cats.length > 1 && (
          <div className="tps-chips" role="group" aria-label={t('kit.tipCats')}>
            {['all', ...cats].map((c) => (
              <Pressable key={c} className="tps-chip" haptic="tick" aria-pressed={cat === c} onClick={() => setCat(c)} data-tps-cat={c}>
                {c === 'all' ? t('kit.cat.all') : t(CAT_KEY[c])}
              </Pressable>
            ))}
          </div>
        )}

        {view === 'deck' && (
          <div className="tps-deck">
            {card && deck[at + 2] && <span className="tps-under is-2" aria-hidden="true" />}
            {card && deck[at + 1] && <span className="tps-under is-1" aria-hidden="true" />}
            {card && dx !== 0 && !fly && (
              <span className={`tps-swipe ${dx > 0 ? 'is-keep' : 'is-skip'}`} style={{ '--tps-pull': pull }} aria-hidden="true" data-tps="swipe">
                {dx > 0 ? <HouseIcon.heartSolid size={30} /> : <HouseIcon.close size={28} />}
              </span>
            )}
            {card ? (
              <article
                key={card.key}
                className={`tps-card${fly ? ` ${fly}` : ''}${dx ? ' is-drag' : ''}`}
                style={dx && !fly ? { translate: `${dx}px 0`, rotate: `${rot}deg` } : undefined}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                data-tps="card"
              >
                <p className="tps-meta">
                  <span className="tps-mark" aria-hidden="true"><Mark size={24} /></span>
                  <b>{t(CAT_KEY[card.cat])}</b>
                  {kept.includes(card.key) && <span className="tps-kept"><HouseIcon.heartSolid size={16} /><span className="sr-only">{t('kit.kept')}</span></span>}
                </p>
                <h3 className="tps-title">{card.title}</h3>
                {card.text && <p className="tps-text">{card.text}</p>}
                {card.save && <p className="tps-save">{card.save}</p>}
                <span className="tps-dashes">
                  {deck.map((c, k) => (
                    <Pressable key={c.key} className={`tps-dash${k <= at ? ' is-on' : ''}`} aria-label={t('plan.trackPos', { n: k + 1, total: deck.length })}
                      aria-current={k === at ? 'true' : undefined} onClick={() => setAt(k)} />
                  ))}
                </span>
              </article>
            ) : (
              <article className="tps-card is-end" data-tps="end">
                <span className="tps-mark is-big" aria-hidden="true"><HouseIcon.check size={28} /></span>
                <h3 className="tps-title">{t('kit.tipsDone')}</h3>
                <Pressable className="tps-pill" haptic="tick" onClick={() => setAt(0)} data-tps="again">
                  <HouseIcon.undo size={18} />{t('kit.tipsAgain')}
                </Pressable>
              </article>
            )}
          </div>
        )}

        {view === 'kept' && (
          keptCards.length ? (
            <ul className="tps-keptlist">
              {keptCards.map((c) => {
                const M = CAT_ICON[c.cat] || BulbIcon;
                return (
                  <li key={c.key} className="tps-krow">
                    <span className="tps-mark is-sm" aria-hidden="true"><M size={18} /></span>
                    <span className="tps-ktx">
                      <small>{[t(CAT_KEY[c.cat]), c.country].filter(Boolean).join(', ')}</small>
                      <b>{c.title}</b>
                      {c.text && <span>{c.text}</span>}
                    </span>
                    <Pressable className="tps-unkeep" haptic="tick" aria-label={t('kit.unkeep', { tip: c.title })} onClick={() => keep(toggleKept(kept, c.key))}>
                      <HouseIcon.heartSolid size={20} />
                    </Pressable>
                  </li>
                );
              })}
            </ul>
          ) : <p className="tps-none">{t('kit.keptNone')}</p>
        )}

        <div className="tps-foot">
          {view === 'deck' ? (
            <>
              <Pressable className="tps-b is-back" haptic="tick" aria-label={t('kit.tipBack')} disabled={at === 0 || !!fly} onClick={() => setAt((i) => Math.max(0, i - 1))} data-tps="back">
                <HouseIcon.undo size={20} />
              </Pressable>
              <Pressable className="tps-b is-skip" haptic="tick" aria-label={t('kit.tipSkip')} disabled={!card || !!fly} onClick={() => settle('skip')} data-tps="skip">
                <HouseIcon.close size={24} />
              </Pressable>
              <Pressable className="tps-b is-keep" haptic="confirm" aria-label={t('kit.tipKeep')} disabled={!card || !!fly} onClick={() => settle('keep')} data-tps="keep">
                <HouseIcon.heartSolid size={28} />
              </Pressable>
              <Pressable className="tps-pill" haptic="tick" disabled={!kept.length} onClick={() => setView('kept')} data-tps="kept">
                {t('kit.keptN', { n: kept.length })}
              </Pressable>
            </>
          ) : (
            <Pressable className="tps-pill is-wide" haptic="tick" onClick={() => setView('deck')} data-tps="deck">
              <HouseIcon.back size={18} />{t('kit.allTips')}
            </Pressable>
          )}
        </div>
      </section>
    </SheetShell>
    </>
  );
}

import React from 'react';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { LadderImg } from '../../components/HeroImage.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import NotYet from '../../components/NotYet.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { ScoreArch } from '../../components/ui/ScoreArch.jsx';
import { formatMoney } from '../../lib/money.js';
import { monthName } from '../../lib/dates.js';
import { usePlaceFigure } from '../explore/HouseParts.jsx';
import { DayTiles } from '../styles/DayTiles.jsx';
import { openStyleSheet } from '../styles/styleSheetStore.js';
import { styleName } from '../styles/styleBits.jsx';
import { baseOf } from '../styles/sheet/sheetDraft.js';
import { StyleThumb, faceOf, whoClay } from '../styles/sheet/styleWords.jsx';
import { Mark } from './marks.jsx';

/*
 * What an answer is drawn with (K1, Explore's final round, the comp's chat):
 * photo cards, two places side by side, twelve months, a trip, a day's cost
 * and the travel styles. A card stands on the photo its page opens with, and
 * carries `data-fly` so the page can fly it open.
 */

/** The place's photo, or its kind's drawing on the card's own ground. */
export function Photo({ vm, w = 320, sizes = '160px', eager = true }) {
  const [broken, setBroken] = React.useState(false);
  const KIND = { places: 'place', trails: 'trail', beaches: 'beach', lakes: 'lake', mountains: 'mountain', cycling: 'cycle' };
  if (!vm.img || broken) return <span className="xc-blank"><Mark d={KIND[vm.kind] || 'place'} size={40} w={1.6} /></span>;
  return <LadderImg url={vm.img} image={vm.photo} maxWidth={w} sizes={sizes} width={4} height={3} eager={eager} onError={() => setBroken(true)} />;
}

function PlacePrice({ place }) {
  const { f, basis, cost } = usePlaceFigure(place.cost);
  // No room for a word here, so a private room that stands in is left out (D10).
  if (f.eur == null || cost?.standIn) return <em className="is-word"><NotYet /></em>;
  return <em>{formatMoney(f.eur)}<span className="sr-only"> {basis}</span></em>;
}

export function Card({ vm, foot = null, onOpen, j = 0 }) {
  return (
    <li className="xc-fly" style={{ '--j': j }}>
      <Pressable className="xc-c" data-fly={vm.id} data-id={vm.id} haptic="tick" onClick={() => onOpen(vm)}>
        <span data-fly-photo><Photo vm={vm} /></span>
        <ScoreArch rating={vm.rating} />
        <b>{vm.name}</b>
        <span className="xc-c-f">
          {vm.cc ? <span><CountryFlag country={vm.cc} size={13} /><span className="sr-only">{vm.country}</span></span> : <span />}
          {foot ? <em className={foot.word ? 'is-word' : undefined}><span aria-hidden="true">{foot.shown}</span><span className="sr-only">{foot.spoken}</span></em>
            : vm.place ? <PlacePrice place={vm.place} /> : null}
        </span>
      </Pressable>
    </li>
  );
}

export function CardRow({ cards, onOpen, label }) {
  return (
    <ul className="xc-row" aria-label={label}>
      {cards.map((c, i) => <Card key={c.vm.id} {...c} onOpen={onOpen} j={Math.min(i, 6)} />)}
    </ul>
  );
}

export function Versus({ t, lang, view, onOpen }) {
  const at = t('askv.inMonth', { month: monthName(view.month, lang) });
  return (
    <div className="xc-vs">
      {view.sides.map((s, i) => (
        <div key={s.place.id} className="xc-fly" style={{ '--j': i }}>
          <Pressable className="xc-b" data-fly={s.place.id} haptic="tick" onClick={() => onOpen(s.vm)}
            aria-label={t('askChat.trip.open', { place: s.name })}>
            <span data-fly-photo><Photo vm={s.vm} w={480} sizes="180px" /></span>
            <ScoreArch rating={s.vm.rating} />
          </Pressable>
          <h4>{s.name}</h4>
          <em className={s.cheap ? 'is-win' : undefined}>{s.eur == null ? <NotYet /> : formatMoney(s.eur)}</em>
          {s.eur != null && <small>{s.basis}</small>}
          {s.deg != null && <><em className={s.warm ? 'is-win' : undefined}>{s.deg}°</em><small>{at}</small></>}
        </div>
      ))}
    </div>
  );
}

export function Months({ t, lang, view }) {
  const { months, on, place } = view;
  if (!months.length) return null;
  const hi = months.map((m) => Math.round(m.high));
  const [lo, top] = [Math.min(...hi), Math.max(...hi)];
  return (
    <section className="xc-mo xc-fly" aria-label={t('askv.monthsOf', { place })}>
      <h4>{t('askv.monthsOf', { place })}</h4>
      <ol>
        {months.map((m, i) => {
          const name = monthName(m.m, lang);
          return (
            <li key={m.m} className={on.includes(m.m) ? 'is-on' : undefined}>
              <span className="sr-only">{name} {hi[i]}°</span>
              <small aria-hidden="true">{hi[i]}°</small>
              <i aria-hidden="true" style={{ '--h': ((hi[i] - lo) / Math.max(1, top - lo)).toFixed(3), '--m': i }} />
              <b aria-hidden="true">{name.charAt(0).toUpperCase()}</b>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function TripCard({ t, view, onOpen, onPlan }) {
  const { vm, sub, price } = view;
  return (
    <section className="xc-tr xc-fly" aria-label={t('askChat.trip.title', { place: vm.name })}>
      <Pressable className="xc-ph xc-b" data-fly={vm.id} haptic="tick" onClick={() => onOpen(vm)}
        aria-label={t('askChat.trip.open', { place: vm.name })}>
        <span data-fly-photo><Photo vm={vm} w={960} sizes="(min-width: 700px) 370px, 100vw" /></span>
      </Pressable>
      <div className="xc-tr-t">
        <b>{vm.name}</b>
        <span>{sub}</span>
        {price.eur == null ? <em className="is-word"><NotYet /></em> : <em>{formatMoney(price.eur)}<span className="sr-only"> {price.basis}</span></em>}
      </div>
      {onPlan && (
        <Pressable className="xc-b xc-go" haptic="confirm" onClick={onPlan}>{t('askv.make')}<Mark d="arrow" size={19} w={2.6} /></Pressable>
      )}
    </section>
  );
}

/** What a day costs, its two parts, and the style it is priced at. */
export function CostCard({ t, view }) {
  const ts = useSettings()?.travelStyles;
  const { dest } = view;
  const on = baseOf(ts);
  return (
    <>
      <div className="xc-fly"><DayTiles id={dest.id} cost={dest.cost || null} /></div>
      <div className="xc-st xc-late">
        <StyleThumb kind={faceOf(on)} />
        <b>{on ? styleName(t, on) : t('xst.default')}</b>
        <Pressable className="xc-b" haptic="tick" aria-haspopup="dialog" onClick={() => openStyleSheet({ dest: dest.id })}>{t('askv.otherStyle')}</Pressable>
      </div>
    </>
  );
}

/** The traveller's own styles; a tap prices the whole app at it. */
export function StylesCard({ t }) {
  const ts = useSettings()?.travelStyles;
  const list = ts?.list || [];
  const on = ts?.held ? null : ts?.active?.id;
  return (
    <div className="xc-ls" role="group" aria-label={t('xst.yours')}>
      {!list.length && (
        <Pressable className={`xc-cov xs-${faceOf(null)} xc-fly`} haptic="tick" aria-haspopup="dialog" onClick={() => openStyleSheet()}>
          <img src={whoClay(faceOf(null))} alt="" decoding="async" draggable="false" />
          <b>{t('xst.default')}</b>
        </Pressable>
      )}
      {list.map((s, i) => (
        <Pressable key={s.id} className={`xc-cov xs-${faceOf(s)} xc-fly`} style={{ '--j': i }} haptic="confirm" aria-pressed={on === s.id} onClick={() => ts.switchTo(s.id)}>
          <img src={whoClay(faceOf(s))} alt="" decoding="async" draggable="false" />
          <b>{styleName(t, s)}</b>
        </Pressable>
      ))}
      <Pressable className="xc-cov is-new xc-fly" style={{ '--j': list.length }} haptic="tick" aria-haspopup="dialog" onClick={() => openStyleSheet({ make: true })}>
        <i><Mark d="plus" size={24} w={2.6} /></i>
        <b>{t('askv.newStyle')}</b>
      </Pressable>
    </div>
  );
}

/** Something kept closed until it is asked for. */
export function More({ label, children }) {
  return (
    <details className="xc-more xc-late">
      <summary><span>{label}</span><Mark d="down" size={18} w={2.4} /></summary>
      <div className="xc-more-in">{children}</div>
    </details>
  );
}

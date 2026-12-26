/*
 * Explore's one card and one row, for all six kinds (K1, the final round).
 * Both draw a view model (viewModels.js) and nothing else.
 *
 *   <FrontCard vm onOpen fav onToggleFav wide />   the photo that melts into its foot
 *   <FrontRow vm onOpen />                         a list line: another sort, the map, search
 *
 * The whole card opens the page and is a link, so it opens in a new tab too.
 * A place's price is its own button: it opens the travel style behind it.
 * The price is priceFigure's (usePlaceFigure), never worked out here.
 *
 * `data-fly` and `data-fly-photo` are the page's: it flies this photo open.
 */
import React from 'react';
import { CountryFlag } from '../../../components/CountryFlag.jsx';
import { LadderImg } from '../../../components/HeroImage.jsx';
import NotYet, { notYet } from '../../../components/NotYet.jsx';
import { Money } from '../../../components/ui/Money.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { ScoreArch } from '../../../components/ui/ScoreArch.jsx';
import { useI18n } from '../../../i18n/index.jsx';
import { haptic } from '../../../lib/haptics.js';
import { formatMoney } from '../../../lib/money.js';
import { bumpTripsOnce } from '../../ExploreCards.jsx';
import { openStyleSheet } from '../../styles/styleSheetStore.js';
import { usePlaceFigure } from '../HouseParts.jsx';
import { Ic } from './icons.jsx';
import { figureWords, hrefOf } from './viewModels.js';

/** A plain press opens the page here; a modified one is the browser's. */
const opens = (run) => (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return;
  e.preventDefault();
  run(e);
};

function Photo({ vm, sizes, maxWidth, eager }) {
  const [broken, setBroken] = React.useState(false);
  if (!vm.img || broken) return <span className="xf-none"><Ic n={vm.kind} size={maxWidth > 200 ? 40 : 24} w={1.9} /></span>;
  return (
    <LadderImg url={vm.img} image={vm.photo} sizes={sizes} maxWidth={maxWidth} eager={eager}
      width={4} height={3} onError={() => setBroken(true)} />
  );
}

function Land({ vm, prefix = '' }) {
  const words = [prefix, vm.country].filter(Boolean).join(', ');
  return <span className="xf-land">{vm.cc && <CountryFlag country={vm.cc} size={14} />}{words}</span>;
}

/** What a place's price says: the figure, its short unit and the whole of it
 *  for a screen reader. Per day and per person reads "per day" on the card;
 *  any other basis says itself. `room`: the kind that stands in for a town
 *  without a home or hotel price (D10), on its own line under the figure. */
function usePriceWords(place) {
  const { t } = useI18n();
  const fig = usePlaceFigure(place?.cost);
  const eur = fig.f.eur;
  const unit = fig.f.basis[0] === 'price.basis.day' ? t('card.unitDay') : fig.short;
  const spoken = [eur == null ? notYet(t) : `${formatMoney(eur)} ${fig.basis}`, fig.missing].filter(Boolean).join('. ');
  return { eur, unit, spoken, room: eur != null && fig.cost?.standIn ? t('price.roomName') : null };
}

function PriceText({ words, unit = true }) {
  return (
    <span className="xf-fig" aria-hidden="true">
      {words.eur == null ? <NotYet /> : <Money value={words.eur} />}
      {unit && words.eur != null && <small>{words.unit}</small>}
      {words.room && <small className="xf-room">{words.room}</small>}
    </span>
  );
}

function PriceDoor({ vm, words, className }) {
  const { t } = useI18n();
  return (
    <Pressable className={className} aria-haspopup="dialog" aria-label={`${words.spoken}. ${t('xf.priceOf', { place: vm.name })}`}
      onClick={(e) => { e.stopPropagation(); openStyleSheet({ dest: vm.id }); }} />
  );
}

function PlaceFoot({ vm, wide }) {
  const words = usePriceWords(vm.place);
  return (
    <>
      <PriceText words={words} />
      <PriceDoor vm={vm} words={words} className={`xf-price${wide ? ' is-wide' : ''}`} />
    </>
  );
}

function Figure({ vm }) {
  const { t, lang } = useI18n();
  const f = figureWords(vm.figure, { t, lang });
  if (!f) return null;
  return <span className="xf-fig"><span aria-hidden="true">{f.shown}</span><span className="sr-only">{f.spoken}</span></span>;
}

export function SaveDisc({ vm, fav, onToggleFav }) {
  const { t } = useI18n();
  return (
    <Pressable className="xf-save" aria-pressed={!!fav} aria-label={t('explore.saveNamed', { place: vm.name })}
      onClick={(e) => { e.stopPropagation(); onToggleFav(vm); haptic(fav ? 'tick' : 'confirm'); if (!fav) bumpTripsOnce(); }}>
      <Ic n="mark" size={19} w={2.1} />
    </Pressable>
  );
}

export const FrontCard = React.memo(function FrontCard({ vm, onOpen, fav = false, onToggleFav = null, wide = false, eager = false, onLink = null, order = null }) {
  return (
    <article className={`xf-card${wide ? ' is-wide' : ''}${order == null ? '' : ' is-new'}`} data-fly={vm.id} data-id={vm.id}
      style={order == null ? undefined : { '--i': order }}
      onPointerEnter={onLink ? () => onLink(vm.id) : undefined} onPointerLeave={onLink ? () => onLink(null) : undefined}>
      <a className="xf-hit" href={hrefOf(vm)} onClick={opens(() => onOpen(vm))}>
        <span className="xf-im" data-fly-photo>
          <Photo vm={vm} eager={eager} maxWidth={wide ? 960 : 640}
            sizes={wide ? '(min-width: 1024px) 25vw, 100vw' : '(min-width: 1024px) 25vw, (min-width: 700px) 33vw, 50vw'} />
        </span>
        <ScoreArch rating={vm.rating} />
        <span className="xf-foot">
          <b>{vm.name}</b>
          <Land vm={vm} />
          {!vm.place && <Figure vm={vm} />}
        </span>
      </a>
      {vm.place && <PlaceFoot vm={vm} wide={wide} />}
      {onToggleFav && <SaveDisc vm={vm} fav={fav} onToggleFav={onToggleFav} />}
    </article>
  );
});

export const FrontRow = React.memo(function FrontRow({ vm, onOpen, prefix = '', on = false, onLink = null, order = null, active = false, id }) {
  return (
    <div className={`xf-row${on ? ' is-on' : ''}${active ? ' is-active' : ''}${order == null ? '' : ' is-new'}`} data-fly={vm.id} data-id={vm.id} id={id}
      style={order == null ? undefined : { '--i': order }}
      onPointerEnter={onLink ? () => onLink(vm.id) : undefined} onPointerLeave={onLink ? () => onLink(null) : undefined}>
      <a className="xf-rowhit" href={hrefOf(vm)} onClick={opens(() => onOpen(vm))} aria-current={on ? 'true' : undefined}>
        <span className="xf-rp"><span className="xf-rpim" data-fly-photo><Photo vm={vm} maxWidth={160} sizes="62px" /></span><ScoreArch rating={vm.rating} size="sm" /></span>
        <span className="xf-rowtext"><b>{vm.name}</b><Land vm={vm} prefix={prefix} /></span>
        {!vm.place && <Figure vm={vm} />}
      </a>
      {vm.place && <RowPrice vm={vm} />}
    </div>
  );
});

function RowPrice({ vm }) {
  const { t } = useI18n();
  const words = usePriceWords(vm.place);
  return (
    <Pressable className="xf-rowprice" aria-haspopup="dialog" aria-label={`${words.spoken}. ${t('xf.priceOf', { place: vm.name })}`}
      onClick={() => openStyleSheet({ dest: vm.id })}>
      <PriceText words={words} unit={false} />
    </Pressable>
  );
}

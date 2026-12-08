import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { formatMoney } from '../../lib/money.js';
import { CardMenu } from './parts.jsx';

/**
 * One card for a trip, a draft or a day plan (K1, reel tabs v2, checkpoint E
 * round 4, `mytrips-trips-scrolled.png`): the photo is the card, and the
 * dates, the name and the price are one block on its dark fade. Nothing is
 * printed under a photo (owner, round 2).
 *
 *   size     'lead' (full width), 'half' (two a row) or 'draft' (two a row, lower)
 *   cap      the small line over the name (dates and nights)
 *   tag      a cream pill top left ("Draft")
 *   fig      { value, est, unit } through formatMoney(), with its unit beside it
 *   priced   this kind of thing has a price: without `fig` it says "Not yet"
 *   figure   a ready figure node instead (a day plan's day price)
 *
 * The photo and the name open the thing; More keeps its actions and Remove.
 * `children` (who joined, a notice) follow the card, outside the photo.
 *
 * Saved places (commit 6, `mytrips-saved.png`) add: `discs` (the heart, or
 * the tick in Select) before More, `chip` (the move since the save) under
 * the figure, `on` (the terracotta ring of a chosen or picked card) and
 * `wrap` (props for the outer box: the ref a map pin scrolls to, hover).
 * Without `onOpen` (a save whose place is gone) the name is plain words.
 * `note` (owner 2026-12-08) is a disc top left that opens the traveller's
 * own note, in place of the line that stood under the card.
 */
export function PhotoCard({
  id = '', size = 'half', img, title, iso2, cap = '', tag = '', fig = null, priced = false, figure = null,
  onOpen, menuActions = [], onRemove, removeLabel, children = null,
  discs = null, chip = null, on = false, wrap = null, note = null,
}) {
  const { t } = useI18n();
  const wide = size === 'lead';
  return (
    <div {...wrap} className={`mte-card-wrap is-${size}`}>
      <article className={`mte-card is-${size}${on ? ' is-on' : ''}`} data-mte="card" aria-labelledby={`mte-card-${id}`}>
        <div className="mte-card-media" onClick={onOpen} aria-hidden="true">
          <HeroImage url={img} city={title} iso2={iso2} className="mte-card-img" maxWidth={wide ? 960 : 480} ratio={wide ? [16, 9] : [1, 1]}
            sizes={wide ? '(min-width: 1024px) 620px, 100vw' : '(min-width: 1024px) 300px, 50vw'} />
        </div>
        {tag && <span className="mte-pill mte-card-tag">{tag}</span>}
        {note && <span className="mte-card-tl">{note}</span>}
        {(discs || menuActions.length > 0 || onRemove) && (
          <span className="mte-card-tr">
            {discs}
            {(menuActions.length > 0 || onRemove) && <CardMenu actions={menuActions} onRemove={onRemove} removeLabel={removeLabel} title={title} label={t('mte.moreFor', { name: title })} />}
          </span>
        )}
        <div className="mte-card-bl">
          {cap && <p className="mte-card-cap">{cap}</p>}
          <h4 className="mte-card-name" id={`mte-card-${id}`}>{onOpen ? <Pressable onClick={onOpen}>{title}</Pressable> : <span>{title}</span>}</h4>
          {fig ? (
            <p className="mte-card-fg" data-mte="fig">
              <b>{fig.est ? '~' : ''}{formatMoney(fig.value)}</b>
              {fig.unit && <small>{fig.unit}</small>}
            </p>
          ) : figure ? (
            <p className="mte-card-fg is-node" data-mte="fig">{figure}</p>
          ) : priced ? (
            <p className="mte-card-fg is-none" data-mte="fig">{t('mte.notYet')}</p>
          ) : null}
          {chip}
        </div>
      </article>
      {children}
    </div>
  );
}

/** Cards two a row; the first of a list of trips is the lead, and a last one left alone runs the full width. */
export function PhotoCards({ items, lead = true, size = 'half', render }) {
  const n = items.length;
  return (
    <div className="mte-cards">
      {items.map((r, i) => {
        const full = (lead && i === 0) || (i === n - 1 && (lead ? i % 2 === 1 : i % 2 === 0));
        return render(r, full ? (size === 'draft' ? 'draft-full' : 'lead') : size);
      })}
    </div>
  );
}

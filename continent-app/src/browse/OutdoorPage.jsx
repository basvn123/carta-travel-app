import React from 'react';
import { useI18n } from '../i18n/index.jsx';
import { DialogSheet, PlaceTag } from '../components/ui/index.js';
import { HiddenGemTag, ScoreChip } from '../components/RatingBadge.jsx';
import { topFacts } from '../lib/placeFrameFacts.js';
import { KeyFacts } from './KeyFacts.jsx';
import { SourcesLine } from './ItemParts.jsx';
import { useWide } from './PageTemplate.jsx';
import { FrameCard, PageTools, PlaceFrame } from './frame/PlaceFrame.jsx';
import '../styles/89-outdoor-page.css';

/**
 * OutdoorPage (K1, Explore's final round; owner notes 90 to 100, comp v2):
 * the trail, beach, lake, mountain and cycling page, in the same frame as a
 * place (frame/PlaceFrame.jsx): the photo to the top, the pane with the arch,
 * the name, one line, four facts, the tabs and the foot, which holds the
 * route (or the GPX) and the page's one primary, "Add to your day"; from
 * 1024 px those stand in the card beside the pane.
 *
 * What stands in the tabs is each kind's own page as it was (T919 to T922):
 * the sections come in as children and are sorted into the tabs by their id.
 * A section, a row, a cell or a tab without data is not drawn.
 *
 *   kind, id, cc            what the guide is told is open (useAskSubject)
 *   name, className, backLabel, onClose, onEscape, fav, onFav, onShare,
 *   copied, resetKey, toast, following (the trail's live follow: the map
 *   takes the page and everything else steps aside)
 *   photos, photoFallback   the gallery
 *   head      { title, sub, iso2, where, rating, gem, rank, badges[], lead,
 *             more: a second line that opens the first tab }
 *   warn      a node under the name (the trail's forecast, a swimming ban)
 *   four      the pane's facts, best first: [{ key, icon, value, label, of }];
 *             `of` names the cells of `facts` it already says
 *   facts     KeyFacts cells; the first tab shows the ones the pane does not
 *   tabs      [[tab key, [section ids]]] in order; a section no tab names
 *             stands in the first
 *   card      { rows[{ label, value, board }], onAdd, secondary[], stay }
 *   side      { key, label, icon, onClick | href }: the foot's quiet button;
 *             its key is the secondary it repeats
 *   whyRates  the score's explanation, opened by the arch
 *   sources, sourcesExtra   the foot line and its doors
 */
export function OutdoorPage({
  kind, id = null, cc = null, name, className = '', backLabel, onClose, onEscape = null,
  fav = false, onFav = null, onShare = null, shareLabel = '', copied = false, resetKey, toast = null,
  following = false, photos = [], photoFallback = null,
  head, warn = null, four = [], facts = [], tabs = [], card = null, side = null,
  onPdf = null, pdfBusy = false, pdfModel = null, loading = false, frameRef = null,
  whyRates = null, sources = [], sourcesExtra = null, children,
}) {
  const { t } = useI18n();
  const uid = React.useId();
  const wide = useWide();
  const [whyOpen, setWhyOpen] = React.useState(false);

  const shown = topFacts(four);
  const covered = new Set(shown.flatMap((f) => f.of || []));
  const rest = (facts || []).filter((c) => !covered.has(c.key));
  const scored = head.rating && !head.rating.unscored;
  const tags = [
    head.rating?.unscored && <li key="unscored"><ScoreChip rating={head.rating} size="sm" band /></li>,
    head.gem && <li key="gem"><HiddenGemTag /></li>,
    head.rank && <PlaceTag key="rank">{head.rank}</PlaceTag>,
    ...(head.badges || []).filter(Boolean).map((b) => <PlaceTag key={b}>{b}</PlaceTag>),
  ].filter(Boolean);

  // Each section goes to the tab that names it, in the page's own order.
  const parts = React.Children.toArray(children);
  const ownerOf = (el) => (tabs.find(([, ids]) => ids.includes(el.props?.id)) || tabs[0])?.[0];
  const list = tabs.map(([tab, ids], i) => {
    const mine = parts.filter((el) => ownerOf(el) === tab);
    const label = t(`xp.tab.${tab}`);
    if (i > 0) {
      return { key: tab, ids, label, solo: mine[0]?.props?.id !== 'ox-near', node: mine.length > 0 && <>{mine}</> };
    }
    return {
      key: tab,
      ids: [...ids, 'dsk-sec-facts'],
      label,
      node: (
        <>
          {tags.length > 0 && <ul className="xp-tags">{tags}</ul>}
          {head.sub && <p className="xp-alias">{head.sub}</p>}
          {head.more && <p className="xp-alias">{head.more}</p>}
          <KeyFacts cells={rest} className={`pt-facts ox-facts${rest.length === 6 ? ' is-six' : ''}`} />
          {mine}
          {!wide && card && <Doors card={card} skip={side?.key} />}
          {whyRates && !scored && (
            <details className="pt-fold ox-why" id="ox-why">
              <summary>{t('ox.whyRates')}</summary>
              <div className="ox-why-body">{whyRates}</div>
            </details>
          )}
          <SourcesLine items={Array.isArray(sources) ? sources : []}>{sourcesExtra}</SourcesLine>
          <PageTools onPdf={onPdf && pdfModel ? () => onPdf(pdfModel()) : null} pdfBusy={pdfBusy} />
        </>
      ),
    };
  });

  const go = card?.onAdd ? { label: t('xp.addDay'), onClick: card.onAdd } : null;
  // A row the pane's own facts say is not said again in the card.
  const rows = (card?.rows || []).filter((r) => r && r.value != null && r.value !== '' && !r.board);

  return (
    <PlaceFrame
      frameRef={frameRef}
      className={`tpage oxp ${className}`.trim()}
      subject={{ kind, id: id ?? resetKey, name, photo: photos[0]?.url || '', cc: cc || head.iso2 || '' }}
      photos={photos}
      photoFallback={photoFallback || { city: name, iso2: head.iso2 || null }}
      claimKey={resetKey}
      resetKey={resetKey}
      title={head.title}
      name={name}
      iso2={head.iso2}
      where={head.where}
      line={head.lead || ''}
      warn={warn}
      facts={shown}
      rating={scored ? head.rating : null}
      onWhy={whyRates ? () => setWhyOpen(true) : null}
      tabs={list}
      loading={loading}
      foot={card ? { side, go } : null}
      aside={card && (
        <FrameCard go={go} after={<Doors card={card} />}>
          {rows.length > 0 && (
            <dl className="ox-kv">
              {rows.map((r) => (
                <div key={r.key || r.label}>
                  <dt>{r.label}</dt>
                  <dd>{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </FrameCard>
      )}
      following={following}
      onBack={onClose}
      backLabel={backLabel}
      onEscape={onEscape}
      fav={fav}
      onFav={onFav}
      onShare={onShare}
      shareLabel={shareLabel || t('trails.shareLink')}
      copied={copied}
      copiedLabel={t('dest.linkCopied')}
    >
      {whyOpen && whyRates && (
        <DialogSheet titleId={`${uid}-why`} title={t('ox.whyRates')} className="ox-why-sheet"
          onClose={() => setWhyOpen(false)} closeLabel={t('a11y.close')}>
          <div className="ox-why-body">{whyRates}</div>
        </DialogSheet>
      )}
      {toast && <p className="tpage-toast" role="status">{toast}</p>}
    </PlaceFrame>
  );
}

/** The quiet doors under the primary: the secondary row (GPX, directions,
 *  the routes to the top) and "Stay nearby". On a phone they stand in the
 *  first tab, without the one the foot holds (`skip`). */
function Doors({ card, skip = '' }) {
  const secondary = (card.secondary || []).filter((x) => x && x.key !== skip);
  if (!secondary.length && !card.stay) return null;
  return (
    <div className="ox-card is-compact">
      {secondary.length > 0 && <div className="ox-card-row">{secondary}</div>}
      {card.stay}
    </div>
  );
}

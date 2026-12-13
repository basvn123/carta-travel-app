import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CardMenu } from './parts.jsx';
import { MenuSheet, MenuRow } from './MenuSheet.jsx';
import '../../styles/95-friends-r5-reizen.css';

/**
 * The trip you are on, as its card in Reizen (K1 round 5, owner note 67q,
 * comp v13 L). On the photo: today's weather and "Dag 13 van 24" as cream
 * chips, the menu, the trip's name over the place and the dates, and a cream
 * "Open reis" pill with an arrow. The photo and the pill open the WHOLE trip
 * (the trip page with its days), not one day: a day opens from there, and
 * Back from the day returns to the trip (shell/tripsLayer.js). Today's own
 * day stays one tap away: the Vandaag row under the card and the menu's
 * "Open today".
 *
 * What the old ticket carried moved, nothing went (build-lanes "every
 * function stays"): "Tap to open today" and "Only you" are gone as words;
 * Share (the route image, invite, the receipt image) and Show prices are
 * rows of the menu.
 *
 *   title, img, iso2   the trip's name and photo
 *   place, dates       where you are today and the trip's dates
 *   dayNum, of         today's day of the trip
 *   weather            { Icon, hi, label } or null before the forecast
 *   onOpen             the whole trip
 *   menuActions        the menu's rows; onRemove and removeLabel its last
 *   onImage, onShare, onReceipt   the share sheet's rows (each optional)
 *   onUnit             Show prices, when the trip has a price
 */
export function TripNowCard({
  id = '', title, img, iso2, place = '', dates = '', dayNum, of, weather = null,
  onOpen, menuActions = [], onRemove, removeLabel,
  onImage = null, onShare = null, onReceipt = null, onUnit = null,
}) {
  const { t } = useI18n();
  const [share, setShare] = useState(false);
  const shareRef = useRef(null);
  const canShare = Boolean(onImage || onShare || onReceipt);
  const rows = [
    ...menuActions,
    ...(canShare ? [{ key: 'share', label: t('mte.shareTitle'), icon: <HouseIcon.sharePlane size={16} />, onClick: () => setShare(true) }] : []),
    ...(onUnit ? [{ key: 'prices', label: t('ac.showPrices'), icon: <HouseIcon.euro size={16} />, onClick: onUnit }] : []),
  ];
  const where = [place, dates].filter(Boolean).join(', ');
  const W = weather?.Icon;
  return (
    <article className="r5-now" aria-labelledby={`r5-now-${id}`} data-mte="ticket">
      <div className="r5-now-media" onClick={onOpen} aria-hidden="true" data-r5="photo">
        <HeroImage url={img} city={title} iso2={iso2} className="r5-now-img" maxWidth={960} ratio={[4, 3]}
          sizes="(min-width: 1024px) 720px, 100vw" eager />
      </div>
      <div className="r5-now-top" ref={shareRef}>
        {weather && (
          <span className="r5-chip">
            {W && <W size={16} />}
            <span aria-hidden="true">{`${weather.hi}°`}</span>
            <span className="sr-only">{weather.label}</span>
          </span>
        )}
        <span className="r5-chip">{t('mt.dayOf', { n: dayNum, m: of })}</span>
        <span className="mte-sp" />
        <CardMenu actions={rows} onRemove={onRemove} removeLabel={removeLabel} title={title} />
      </div>
      <div className="r5-now-on">
        <div className="r5-now-tx">
          <h3 className="r5-now-name" id={`r5-now-${id}`}>{title}</h3>
          {where && <p className="r5-now-where">{where}</p>}
        </div>
        <Pressable className="r5-now-go" haptic="tick" onClick={onOpen} data-mte="open-trip">
          {t('saved.openTrip')}
          <HouseIcon.arrow size={18} />
        </Pressable>
      </div>
      {share && (
        <MenuSheet title={t('mte.shareTitle')} onClose={() => { setShare(false); shareRef.current?.querySelector('.mt-menu button')?.focus(); }} labelId={`r5-share-${id}`}>
          {(close) => (
            <>
              {onImage && <MenuRow icon={<HouseIcon.route size={20} />} onClick={() => { close(); onImage(); }} data-share="route">{t('mte.shareRouteImage')}</MenuRow>}
              {onShare && <MenuRow icon={<HouseIcon.invite size={20} />} onClick={() => { close(); onShare(); }} data-share="invite">{t('saved.shareInvite')}</MenuRow>}
              {onReceipt && <MenuRow icon={<HouseIcon.ticket size={20} />} onClick={() => { close(); onReceipt(); }} data-share="receipt">{t('mte.receiptImage')}</MenuRow>}
            </>
          )}
        </MenuSheet>
      )}
    </article>
  );
}

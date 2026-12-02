import React, { useRef, useState } from 'react';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { MoreMenu } from '../trip/MoreMenu.jsx';

/**
 * A day's head inside a trip (K1, reel tabs v2, checkpoint D2+D3; replaces
 * the breadcrumb, T895): the back disc to the trip, the trip's name, "Day 2
 * of 8, all days" as one button to the days overview, the Share disc and
 * the dots. The dots hold what the breadcrumb's other steps did: the
 * previous and the next day and All trips. The day strip under the
 * head moves between the days.
 *
 *   tripName, onTrip, onPlan, onAll
 *   dayNumber, dayCount, overview   the day shown, or the overview
 *   onPrev, onNext                  null at the trip's ends
 *   onShare, copied
 *   share   K1 commit 5c (P55, P58): the day's Share sheet in place of the
 *           export block and the Google Maps buttons under the day:
 *           { onLink, onText, onPdf, onIcs, onKml, gmaps, onKeep, note };
 *           each row runs the same call the block's button ran. Without it
 *           the disc copies the link, as before.
 */
export function DayHead({ tripName, onTrip, onPlan, onAll, dayNumber, dayCount, overview = false, onPrev = null, onNext = null, onShare = null, copied = false, share = null }) {
  const { t } = useI18n();
  const [sharing, setSharing] = useState(false);
  const shareRef = useRef(null);
  return (
    <div className="tpage-bar ipage-bar dayh" data-page-bar>
      <IconButton tone="surface" className="tpg-disc dayh-back" label={t('dayws.backToTripNamed', { name: tripName })} haptic="tick" onClick={onTrip}>
        <HouseIcon.back size={20} />
      </IconButton>
      <div className="dayh-mid">
        <p className="dayh-trip">{tripName}</p>
        {overview ? (
          <p className="dayh-of">{t('days.allDays')}</p>
        ) : (
          <Button variant="quiet" size="sm" className="dayh-of" haptic="tick" onClick={onAll}>
            {t('day.head.of', { x: dayNumber, n: dayCount })}
          </Button>
        )}
      </div>
      {onShare && (
        <IconButton ref={shareRef} tone="surface" className="tpg-disc tpage-bar-act dayh-share" haptic="tick" onClick={share ? () => setSharing(true) : onShare}
          aria-haspopup={share ? 'dialog' : undefined} label={t(share ? 'dayws.shareLink' : copied ? 'dayws.linkCopied' : 'dayws.shareLink')}>
          {copied ? <HouseIcon.check size={18} /> : <HouseIcon.share size={18} />}
        </IconButton>
      )}
      {share && sharing && <DayShareSheet share={share} dayNumber={dayNumber} anchorRef={shareRef} onClose={() => { setSharing(false); shareRef.current?.focus(); }} />}
      <MoreMenu
        label={t('dayws.crumbsAria')}
        items={[
          !overview && { key: 'prev', label: t('dayws.dayPrev'), Icon: HouseIcon.back, disabled: !onPrev, onClick: () => onPrev?.() },
          !overview && { key: 'next', label: t('dayws.dayNext'), Icon: HouseIcon.arrow, disabled: !onNext, onClick: () => onNext?.() },
          { key: 'plan', label: t('trip.sum.allTrips'), Icon: HouseIcon.dockPlus, onClick: onPlan },
        ]}
      />
    </div>
  );
}

/** The day's Share sheet: the link first (it answers on its own row), the
 *  list as text, the files, the day in Google Maps as outside links, and
 *  "Keep a copy as a day plan" while the day is not kept. */
function DayShareSheet({ share, dayNumber, anchorRef, onClose }) {
  const { t } = useI18n();
  const gm = share.gmaps || [];
  const rows = [
    { key: 'link', label: t('dayws.shareLink'), sub: share.note || '', Icon: HouseIcon.share, onClick: share.onLink, keep: true },
    share.onText && { key: 'text', label: t('dayws.shareText'), Icon: HouseIcon.list, onClick: share.onText },
    share.onPdf && { key: 'pdf', label: t('export.downloadPdf'), Icon: HouseIcon.download, onClick: share.onPdf },
    share.onIcs && { key: 'ics', label: t('export.calendar'), Icon: HouseIcon.calendar, onClick: share.onIcs },
    share.onKml && { key: 'kml', label: t('export.myMaps'), Icon: HouseIcon.map, onClick: share.onKml },
    ...gm.map((g, i) => ({
      key: `gm-${i}`, href: g.url, Icon: HouseIcon.pin,
      label: gm.length === 1 ? t('day.gmapsOpen', { n: dayNumber }) : t('day.gmapsPart', { i: i + 1, from: g.from?.city || '', to: g.to?.city || '' }),
    })),
    share.onKeep && { key: 'keep', label: t('tp.sh.keepDay'), Icon: HouseIcon.bookmark, onClick: share.onKeep },
  ].filter(Boolean);
  return (
    <SheetShell title={t('export.exportAndShare')} onClose={onClose} anchorRef={anchorRef} width={420} className="tff-card-sheet trip-more-sheet dayh-share-sheet" labelId="dayh-share-title">
      <ul className="tff-menu-rows trip-more-menu">
        {rows.map((r) => (
          <li key={r.key}>
            {r.href ? (
              <Button variant="quiet" href={r.href} external className="tff-card-item trip-more-item is-out dayh-share-gmaps"
                iconAfter={<HouseIcon.outLink size={16} className="trip-more-out" aria-hidden="true" />}>
                <span className="tff-menu-disc" aria-hidden="true"><r.Icon size={20} /></span>
                <span className="tff-menu-t">{r.label}</span>
              </Button>
            ) : (
              <Button variant="quiet" className={`tff-card-item trip-more-item dayh-share-${r.key}`} haptic="tick"
                onClick={() => { r.onClick(); if (!r.keep) onClose(); }}>
                <span className="tff-menu-disc" aria-hidden="true"><r.Icon size={20} /></span>
                <span className="tff-menu-t">{r.label}{r.sub && <small role="status">{r.sub}</small>}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </SheetShell>
  );
}

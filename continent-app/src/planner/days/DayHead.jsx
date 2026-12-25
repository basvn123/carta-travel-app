import React, { useEffect, useRef, useState } from 'react';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton, Segmented } from '../../components/ui/index.js';
import { tapShareRow } from './tapShareRow.js';
import { ChevronDownIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { MoreMenu } from '../trip/MoreMenu.jsx';
import { DETAIL_LEVELS, DETAIL_LABEL_KEYS } from '../dayDetail.js';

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
 *           { onLink, onText, onPdf, onIcs, onKml, gmaps, onKeep, note, busy };
 *           each row runs the same call the block's button ran. Without it
 *           the disc copies the link, as before.
 *   thisDay judgement trips 3 (the comp's "This day" in More): the day's
 *           detail and pace as choices, and Best order as a row; the same
 *           calls the panel head and the quiet row ran:
 *           { detail, onDetail, pace, onPace, onBestOrder }; onBestOrder is
 *           null under two stops, as the panel's button was hidden then.
 */
export function DayHead({ tripName, onTrip, onPlan, onAll, dayNumber, dayCount, overview = false, onPrev = null, onNext = null, onShare = null, copied = false, share = null, thisDay = null, onMap = null, onFill = null, emptyRows = null, backLabel = '' }) {
  const { t } = useI18n();
  const [sharing, setSharing] = useState(false);
  const shareRef = useRef(null);
  return (
    <div className="tpage-bar ipage-bar dayh" data-page-bar>
      <IconButton tone="surface" className="tpg-disc dayh-back" label={backLabel || t('dayws.backToTripNamed', { name: tripName })} haptic="tick" onClick={onTrip}>
        <HouseIcon.back size={20} />
      </IconButton>
      <div className="dayh-mid">
        <p className="dayh-trip">{tripName}</p>
        {overview ? (
          <p className="dayh-of">{t('days.allDays')}</p>
        ) : (
          <Button variant="quiet" size="sm" className="dayh-of" haptic="tick" onClick={onAll} iconEnd={<ChevronDownIcon size={14} />}>
            {t('day.head.of', { x: dayNumber, n: dayCount })}
          </Button>
        )}
      </div>
      {onShare && (
        <IconButton ref={shareRef} tone="surface" className="tpg-disc tpage-bar-act dayh-share" haptic="tick" onClick={share ? () => setSharing(true) : onShare}
          aria-haspopup={share ? 'dialog' : undefined} label={t(share ? 'dayws.shareLink' : copied ? 'dayws.linkCopied' : 'dayws.shareLink')}>
          {copied ? <HouseIcon.check size={18} /> : <HouseIcon.sharePlane size={18} />}
        </IconButton>
      )}
      {share && sharing && <DayShareSheet share={share} dayNumber={dayNumber} anchorRef={shareRef} onClose={() => { setSharing(false); shareRef.current?.focus(); }} />}
      <MoreMenu
        label={t('dayws.crumbsAria')}
        items={[
          // Judgement plan B: an empty day's "Fill this day" (Ask Viantra
          // plans it at once) and, below 1024 px, the map, which no longer
          // fills the top of the day.
          onFill && { key: 'fill', label: t('dst.plan'), sub: t('day.more.fillSub'), Icon: HouseIcon.fillDays, className: 'dayh-fill', onClick: onFill },
          ...(emptyRows || []),
          !overview && thisDay?.onBestOrder && { key: 'best', label: t('days.bestOrder'), sub: t('day.more.bestSub'), Icon: HouseIcon.route, className: 'dayh-best', onClick: thisDay.onBestOrder },
          onMap && { key: 'map', label: t('saved.mapExpand'), Icon: HouseIcon.map, className: 'dayh-map', onClick: onMap },
          // A day at the trip's end has no row for the day that is not there.
          !overview && onPrev && { key: 'prev', label: t('dayws.dayPrev'), Icon: HouseIcon.back, onClick: onPrev },
          !overview && onNext && { key: 'next', label: t('dayws.dayNext'), Icon: HouseIcon.arrow, onClick: onNext },
          { key: 'plan', label: t('trip.sum.allTrips'), Icon: HouseIcon.dockTrips, onClick: onPlan },
        ]}
      >
        {!overview && thisDay && (
          <section className="dayh-this" aria-labelledby="dayh-this-h">
            <h3 className="dayh-this-h" id="dayh-this-h">{t('day.more.thisDay')}</h3>
            {/* Judgement trips 4: each choice says what it sets in a small
                visible caption (the group's name stays its aria-label). */}
            {thisDay.onDetail && (
              <div className="dayh-choice">
                <span className="dayh-cap" aria-hidden="true">{t('dayws.detail')}</span>
                <Segmented size="sm" className="dayh-detail" label={t('dayws.detail')} value={thisDay.detail} onChange={thisDay.onDetail}
                  options={DETAIL_LEVELS.map((v) => ({ value: v, label: t(DETAIL_LABEL_KEYS[v]) }))} />
              </div>
            )}
            {thisDay.onPace && (
              <div className="dayh-choice">
                <span className="dayh-cap" aria-hidden="true">{t('tp.pace.label', { n: dayNumber })}</span>
                <Segmented size="sm" className="dayh-pace" label={t('tp.pace.label', { n: dayNumber })} value={thisDay.pace} onChange={thisDay.onPace}
                  options={['relaxed', 'balanced', 'packed'].map((v) => ({ value: v, label: t(`tp.pace.${v}`) }))} />
              </div>
            )}
          </section>
        )}
      </MoreMenu>
    </div>
  );
}

/** The day's Share sheet: the link first (it answers on its own row), the
 *  list as text, the files, the day in Google Maps as outside links, and
 *  "Keep a copy as a day plan" while the day is not kept. The PDF and the
 *  calendar take a moment to make: their row turns and the sheet closes when
 *  the file is there. */
function DayShareSheet({ share, dayNumber, anchorRef, onClose }) {
  const { t } = useI18n();
  return (
    <SheetShell title={t('dayws.shareAria')} onClose={onClose} anchorRef={anchorRef} width={420} className="tff-card-sheet trip-more-sheet dayh-share-sheet" labelId="dayh-share-title">
      <DayShareRows share={share} dayNumber={dayNumber} onClose={onClose} />
    </SheetShell>
  );
}

export function DayShareRows({ share, dayNumber, onClose }) {
  const { t } = useI18n();
  // Closed by hand and opened again in the meantime: the old tap must not close the new sheet.
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const gm = share.gmaps || [];
  const rows = [
    { key: 'link', label: t('dayws.shareLink'), sub: share.note || '', Icon: HouseIcon.sharePlane, onClick: share.onLink, keep: true },
    share.onText && { key: 'text', label: t('dayws.shareText'), Icon: HouseIcon.list, onClick: share.onText },
    share.onPdf && { key: 'pdf', label: t('tp.sh.rowPdf'), Icon: HouseIcon.download, onClick: share.onPdf, file: true, busy: share.busy?.pdf },
    share.onIcs && { key: 'ics', label: t('tp.sh.rowCal'), Icon: HouseIcon.calendar, onClick: share.onIcs, file: true, busy: share.busy?.ics },
    share.onKml && { key: 'kml', label: t('tp.sh.rowMaps'), Icon: HouseIcon.map, onClick: share.onKml },
    ...gm.map((g, i) => ({
      key: `gm-${i}`, href: g.url, Icon: HouseIcon.pin,
      label: gm.length === 1 ? t('day.gmapsOpen', { n: dayNumber }) : t('day.gmapsPart', { i: i + 1, from: g.from?.city || '', to: g.to?.city || '' }),
    })),
    share.onKeep && { key: 'keep', label: t('tp.sh.keepDay'), Icon: HouseIcon.bookmark, onClick: share.onKeep },
  ].filter(Boolean);
  return (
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
            <Button variant="quiet" className={`tff-card-item trip-more-item dayh-share-${r.key}`} haptic={r.busy ? null : 'tick'}
              aria-busy={r.busy || undefined} onClick={() => tapShareRow(r, () => open.current, onClose)}>
              <span className="tff-menu-disc" aria-hidden="true">{r.busy ? <span className="btn-spinner" /> : <r.Icon size={20} />}</span>
              <span className="tff-menu-t">{r.label}{r.sub && <small role="status">{r.sub}</small>}</span>
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

import React from 'react';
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
 */
export function DayHead({ tripName, onTrip, onPlan, onAll, dayNumber, dayCount, overview = false, onPrev = null, onNext = null, onShare = null, copied = false }) {
  const { t } = useI18n();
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
        <IconButton tone="surface" className="tpg-disc tpage-bar-act" haptic="tick" onClick={onShare} label={t(copied ? 'dayws.linkCopied' : 'dayws.shareLink')}>
          {copied ? <HouseIcon.check size={18} /> : <HouseIcon.share size={18} />}
        </IconButton>
      )}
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

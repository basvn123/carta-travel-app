import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { RadioGroup } from '../../../browse/styles/studioKit.jsx';
import { offeredStayTiers } from '../../../lib/runtime_pricing.js';
import { PictureTile, useCloseAfter } from './PictureTile.jsx';
import { offeredSleepPicks, sleepPick, starsOf, tierForPick } from './sleepPicks.js';

/**
 * Slapen (comp phone 01): four pictures, then the finer choice for the two
 * kinds that have one. A home or a room is the whole answer, so the sheet
 * closes; a hostel or a hotel waits for its bed or its stars.
 */
export function SleepChoice({ labelId, close }) {
  const { t } = useI18n();
  const s = useSettings();
  const closeAfter = useCloseAfter(close);
  if (!s) return null;
  const picks = offeredSleepPicks(offeredStayTiers(s.data?.meta));
  const now = sleepPick(s.stayTier).key;
  const pick = picks.find((p) => p.key === now);
  const finer = pick?.offered.length > 1 ? pick.offered : null;
  const tier = finer ? tierForPick(pick, s.stayTier) : null;
  return (
    <>
      <RadioGroup labelledBy={labelId} className="cho-grid">
        {picks.map((p) => (
          <PictureTile
            key={p.key}
            radio
            picture={p.picture}
            ground={p.ground}
            label={t(`sleep.${p.key}`)}
            on={p.key === now}
            onClick={(e) => {
              s.set.setStay(tierForPick(p, s.stayTier));
              // Zero keeps the sheet: it drops a close still waiting from the tile before.
              if (p.offered.length > 1) closeAfter({ detail: 0 }, 0);
              else closeAfter(e, 560);
            }}
          />
        ))}
      </RadioGroup>
      {/* The row keeps its place while there is nothing finer to ask, so the
          pictures never move under the finger. */}
      <div className="cho-fine-slot">
        {finer && (
          <RadioGroup label={t(now === 'hotel' ? 'lifestyle.hotelGrade' : 'lifestyle.hostelKind')} className="cho-fine">
            {finer.map((k) => {
              const stars = starsOf(k);
              return (
                <Pressable
                  key={k}
                  className="cho-fine-item"
                  role="radio"
                  aria-checked={k === tier}
                  aria-label={stars ? t(`stay.stars${stars}`) : undefined}
                  haptic="tick"
                  onClick={(e) => { s.set.setStay(k); closeAfter(e, 460); }}
                >
                  {stars ? <>{stars}<Star /></> : t(`sleep.${k}`)}
                </Pressable>
              );
            })}
          </RadioGroup>
        )}
      </div>
    </>
  );
}

function Star() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 3.5l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.7l-5.4 3 1.2-5.9L3.4 9.7l6-.7z" />
    </svg>
  );
}

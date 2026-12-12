import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { SubHead } from '../ui/SubHead.jsx';

/**
 * A circle's frame (K1, reel tabs v2, checkpoint E, `friends-circle-1-who.png`):
 * the back disc, the circle's name with its people count, the "..." disc,
 * and the route line of five steps. Each step is one of today's views, so
 * every address still opens the same place (`urlState.js`):
 *
 *   Who     circle          When    circledates     Where   circlevote
 *   Travel  circleflights   Done    circlepick
 *
 * A step before the one open wears the tick; the open one is the ring.
 */
// eslint-disable-next-line react-refresh/only-export-components -- the steps belong to the frame
export const ROUTE = [
  ['circle', 'fr.stepWho'], ['circledates', 'fr.stepWhen'], ['circlevote', 'fr.stepWhere'],
  ['circleflights', 'fr.stepTravel'], ['circlepick', 'fr.stepDone'],
];

// A group trip (decision 2) walks the same line in four steps: it has no fare data, so no Travel.
// eslint-disable-next-line react-refresh/only-export-components -- the steps belong to the frame
export const GROUP_ROUTE = [
  ['group', 'fr.stepWho'], ['groupwhen', 'fr.stepWhen'], ['groupwhere', 'fr.stepWhere'], ['groupdone', 'fr.stepDone'],
];

export function CircleRoute({ c, step, onView, headRef, onBack, backLabel = '', onMore, moreRef, children, foot = null, route = ROUTE, className = 'fr-circle' }) {
  const { t } = useI18n();
  const at = Math.max(0, route.findIndex(([v]) => v === step));
  const n = c.members.length;
  return (
    <div className={`tg-page vr-page fr-page fr-sub-page ${className}`}>
      <div className="vr-wash" aria-hidden="true" />
      <SubHead headRef={headRef} title={c.name} line={t(n === 1 ? 'fr.nPeople1' : 'fr.nPeople', { n })} center
        backLabel={backLabel || (at === 0 ? t('tg.title') : t('fr.stepWho'))} onBack={onBack}
        moreLabel={onMore ? t('tg.more') : undefined} moreRef={moreRef} onMore={onMore} />
      <nav className="fr-route" aria-label={t('vr.steps')}>
        <ol>
          {route.map(([v, k], i) => (
            <li key={v} className={i < at ? 'is-done' : i === at ? 'is-on' : ''}>
              <Pressable className="fr-route-b" haptic="tick" aria-current={i === at ? 'step' : undefined}
                onClick={() => { if (i !== at) onView(v, c.id); }}>
                <i aria-hidden="true">{i < at && <HouseIcon.check size={12} />}</i>
                <span>{t(k)}</span>
              </Pressable>
            </li>
          ))}
        </ol>
      </nav>
      {children}
      {foot && <div className="fr-circle-foot">{foot}</div>}
    </div>
  );
}

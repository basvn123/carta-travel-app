import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { ChevronRightIcon, LockIcon } from '../../components/Icons.jsx';
import { StyleCover } from '../../browse/styles/StyleCover.jsx';
import { DayFigure } from '../../browse/styles/StaySpendFields.jsx';
import { styleName } from '../../browse/styles/styleBits.jsx';
import { normalizeStyle } from '../../lib/travelStyles.js';
import { tripDayEur } from '../../together/circle/groupPricer.js';
import '../../styles/79-style-page.css';
import '../../styles/94-friends-r4-style.css';

/**
 * The trip's travel style as a small card in Trip settings (K1, Friends
 * round 4, lane G; decision-b.md section 5, comp v8 board V8Plan): the
 * style's drawn cover, its name and its day figure, a door into the studio.
 * The cover and the figure are the studio's own (StyleCover, DayFigure), so
 * the studio's look reaches here by itself.
 *
 *   style    the trip's own style (or null: "Without a style")
 *   group    useTripPlanner's styleOverride for a trip made from a group:
 *            the card shows the group's style, locked, under "Reisstijl van
 *            de groep: <naam>", and opens nothing (the owner changes it on
 *            the group's page)
 *   onOpen   the studio's door for a trip of one's own
 *   at       the trip's place and dates ({ destId, start, end }): a group
 *            trip's figure is its day there (groupPricer tripDayEur), the
 *            number the group's style page prints, so one style on one
 *            trip reads one price; with no place yet, the studio's figure
 */
export function TripStyleCard({ style = null, group = null, onOpen = null, destinations = null, at = null }) {
  const { t } = useI18n();
  const locked = Boolean(group);
  const shown = React.useMemo(() => {
    if (group) {
      const l = group.label || {};
      return normalizeStyle({
        name: l.name || '', nameKey: l.nameKey || '', tone: l.tone || 'mist', stay: group.stay || l.stay,
        who: { kind: 'group', adults: group.groupSize || 2, kids: 0, babies: 0 },
        lifestyle: group.lifestyle, extras: group.extras,
      });
    }
    return style ? normalizeStyle(style) : null;
  }, [group, style]);
  const dayEur = React.useMemo(
    () => (group && at?.destId ? tripDayEur(group, at, destinations) : null),
    [group, at?.destId, at?.start, at?.end, destinations], // eslint-disable-line react-hooks/exhaustive-deps -- the place and dates stand for `at`
  );
  const cap = locked
    ? t('f4g.planLocked', { name: group.label?.group?.name || '' })
    : t('pf.set.style');
  const body = (
    <>
      <span className="f4g-plan-pic">{shown ? <StyleCover tone={shown.tone} /> : null}</span>
      <span className="f4g-plan-t">
        <span className="f4g-plan-name">{shown ? styleName(t, shown) : t('pf.style.none')}</span>
        {shown && destinations ? <DayFigure draft={shown} destinations={destinations} compact dayEur={dayEur} /> : null}
      </span>
      {!locked && <ChevronRightIcon size={20} className="pf-ico" />}
    </>
  );
  return (
    <section className="f4g-plan" aria-label={cap}>
      <p className="f4g-plan-cap" aria-hidden={locked ? undefined : 'true'}>
        {locked && <LockIcon size={15} className="f4g-lock" />}
        {cap}
      </p>
      {locked ? (
        <div className="f4g-plan-card is-locked" data-set="style" aria-label={t('f4g.locked')} role="group">{body}</div>
      ) : (
        <Pressable className="f4g-plan-card" data-set="style" haptic="tick" aria-haspopup="dialog" onClick={onOpen}>{body}</Pressable>
      )}
    </section>
  );
}

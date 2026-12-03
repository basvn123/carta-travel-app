import React from 'react';
import { Card } from '../../components/ui/index.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { CardMenu } from './parts.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';

/**
 * A later trip, a draft or a day plan: a ruled row on the ground (a 56 px
 * photo thumb on soft depth; name, when, figure), the whole row one button,
 * its menu beside it. `onLift` tells the map which route to lift while the
 * row is hovered or focused.
 */
export function TripRow({
  id, title, img, iso2, meta, figure = null, onOpen, menuActions = [], onRemove, removeLabel, children, chip = null, onLift = null,
}) {
  const lift = onLift ? {
    onMouseEnter: () => onLift(id), onMouseLeave: () => onLift(''),
    onFocus: () => onLift(id), onBlur: () => onLift(''),
  } : {};
  return (
    <div className="mt-row-wrap" {...lift}>
      <Card
        layout="row"
        as="div"
        className="mt-row"
        media={<HeroImage url={img} city={title} iso2={iso2} className="mt-row-img" maxWidth={330} ratio={[4, 3]} sizes="(min-width: 1100px) 160px, (min-width: 768px) 144px, 120px" />}
        title={title}
        onOpen={onOpen}
        meta={meta}
        price={figure || chip}
        actions={(menuActions.length || onRemove)
          ? <CardMenu actions={menuActions} onRemove={onRemove} removeLabel={removeLabel} />
          : <ChevronRightIcon size={18} className="mt-row-go" aria-hidden="true" />}
      />
      {children}
    </div>
  );
}

/**
 * A later trip on the Upcoming rail (K1 reel level): a square graded photo
 * with the day figure on a paper pill and More as a glass disc, the name and
 * dates under it. The same props and behaviour as TripRow: the name opens
 * the trip, the menu edits, plans, shares or removes it with Undo, and
 * pointing at it lifts its route on the map.
 */
export function TripTile({
  id, title, img, iso2, meta, figure = null, onOpen, menuActions = [], onRemove, removeLabel, children, onLift = null,
}) {
  const lift = onLift ? {
    onMouseEnter: () => onLift(id), onMouseLeave: () => onLift(''),
    onFocus: () => onLift(id), onBlur: () => onLift(''),
  } : {};
  return (
    <div className="mt-tile-wrap" {...lift}>
      <div className="mt-ttile">
        <span className="mt-ttile-ph" onClick={onOpen} aria-hidden="true">
          <HeroImage url={img} city={title} iso2={iso2} className="mt-ttile-img" maxWidth={330} ratio={[1, 1]} sizes="150px" />
        </span>
        {figure && <span className="mt-ttile-fig">{figure}</span>}
        {(menuActions.length > 0 || onRemove) && (
          <span className="mt-ttile-menu"><CardMenu actions={menuActions} onRemove={onRemove} removeLabel={removeLabel} /></span>
        )}
        <Pressable className="mt-ttile-name" onClick={onOpen}>{title}</Pressable>
        {meta && <span className="mt-ttile-meta">{meta}</span>}
      </div>
      {children}
    </div>
  );
}

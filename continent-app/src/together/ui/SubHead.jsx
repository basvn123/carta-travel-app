import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';

/**
 * The head of a Friends sub-screen (K1, checkpoint E: a friend, a circle,
 * settle up, add, you): the back disc, the title with its small line, and
 * the "..." disc when the screen has a menu. Back is a disc everywhere
 * (plan P44); its name says where it goes.
 */
export function SubHead({ headRef, title, line = '', backLabel, onBack, moreLabel = '', onMore = null, moreRef = null, center = false }) {
  const { t } = useI18n();
  // `center`: the title stands in the middle (You), a blank disc's width
  // on the right keeps it there when there is no menu.
  return (
    <div className={`fr-sub${center ? ' is-mid' : ''}`}>
      <Pressable className="fr-disc fr-back" haptic="tick" aria-label={backLabel || t('tg.title')} onClick={onBack}>
        <HouseIcon.back size={20} />
      </Pressable>
      {/* No title: the screen's heading stands below (a friend's name). */}
      <span className="fr-sub-tx">
        {title && <h1 className="fr-sub-h" ref={headRef} tabIndex={-1} data-focus-quiet="">{title}</h1>}
        {line && <span className="fr-sub-l">{line}</span>}
      </span>
      {onMore && (
        <Pressable ref={moreRef} className="fr-disc" haptic="tick" aria-label={moreLabel || t('mte.more')} aria-haspopup="menu" onClick={onMore}>
          <HouseIcon.more size={20} />
        </Pressable>
      )}
      {center && !onMore && <span className="fr-sub-end" aria-hidden="true" />}
    </div>
  );
}

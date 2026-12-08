import React from 'react';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { Face } from '../ui/Face.jsx';
import { MiniButton } from '../ui/MiniButton.jsx';

/**
 * One card under "Waiting for you" (K1, reel tabs v2, checkpoint E,
 * `friends-home.png`): the picture (a person in their tinted shape, or the
 * place's photo with the person's face on its corner), the sentence, then
 * the answer as the terracotta small button, "Later" quiet, and "..." with
 * Decline. The answer shows working, done and failed on the button; the
 * card stays until the answer is in, then folds (`folding`).
 *
 *   ok        { label, state, done, onPress } or null
 *   later     onLater or null; more: onMore or null (no Decline for a vote)
 *   note      one quiet line under the row (the co-plan invitation's privacy line)
 */
export function RequestCard({
  person, me, photo = null, title, fact = '', note = '', ok = null, later = null, laterLabel = '',
  onMore = null, moreLabel = '', failLine = '', folding = false, prefix = null,
}) {
  return (
    <article className={`fr-req${folding ? ' is-folding' : ''}`} data-fr="req">
      <div className="fr-req-in">
        {photo?.image?.url ? (
          <span className="fr-req-pic is-photo">
            <HeroImage url={photo.image.url} image={photo.image} className="fr-req-img" maxWidth={640} ratio={[1, 1]} sizes="92px" />
            <Face id={person.id} me={me} name={person.name} emoji={person.emoji} size="s" className="fr-req-corner" />
          </span>
        ) : (
          <span className="fr-req-pic is-face" aria-hidden="true">
            <Face id={person.id} me={me} name={person.name} emoji={person.emoji} size="l" />
          </span>
        )}
        <div className="fr-req-tx">
          <h3 className="fr-req-t">{prefix}{title}</h3>
          {fact && <span className="fr-req-f">{fact}</span>}
          <span className="fr-req-acts">
            {ok && (
              <MiniButton state={ok.state} doneLabel={ok.done} haptic={ok.haptic || 'confirm'} onClick={ok.onPress}>{ok.label}</MiniButton>
            )}
            {later && !ok?.state && <MiniButton quiet haptic="tick" onClick={later}>{laterLabel}</MiniButton>}
            {onMore && !ok?.state && (
              <Pressable className="fr-disc fr-disc-q fr-req-more" haptic="tick" aria-label={moreLabel} aria-haspopup="menu" onClick={onMore}>
                <HouseIcon.more size={20} />
              </Pressable>
            )}
          </span>
          {ok?.state === 'failed' && failLine && <p className="fr-fail" role="alert">{failLine}</p>}
        </div>
        {note && <p className="fr-req-note">{note}</p>}
      </div>
    </article>
  );
}

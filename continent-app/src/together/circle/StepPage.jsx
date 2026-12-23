import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { StepIcon } from './stepIcons.jsx';
import '../../styles/93-friends-r4-steps.css';
import '../../styles/95-friends-r5-steps.css';

/**
 * A step of a group's plan as a full page on the sand (K1, Friends round 4,
 * comp v7; round 5, comp v13 boards C to E): the back disc (to the group's
 * page), the step's name with the group's name under it, and the chat disc
 * with its unread dot. Owner note 67 h and i: the notes icon read unclear,
 * and a group talks in one chat about everything, so the disc opens the
 * group's chat (lane C's view, which also holds the old step notes).
 *
 *   step        'who' | 'when' | 'where' | 'trip' | 'done'
 *   line        the line under the title; the group's name when empty
 *   onOpenChat  opens the group's chat; without it the disc is not drawn
 *   chatUnread  the chat holds messages you have not read (the dot)
 */
export function StepPage({ c, step, title, line = '', headRef, onBack, onOpenChat = null, chatUnread = false, className = '', children }) {
  const { t } = useI18n();
  const unread = Boolean(chatUnread);
  return (
    <div className={`tg-page vr-page fr-page fr-sub-page f4s f4s-${step} f5t ${className}`.trim()}>
      <header className="f4s-head">
        <Pressable className="fr-disc f4s-disc f4s-back" haptic="tick" aria-label={t('f4.backTo', { name: c.name })} onClick={onBack}>
          <HouseIcon.back size={20} />
        </Pressable>
        <span className="f4s-head-tx">
          <h1 className="f4s-h" ref={headRef} tabIndex={-1} data-focus-quiet="">{title}</h1>
          <span className="f4s-sub">{line || c.name}</span>
        </span>
        {onOpenChat ? (
          <Pressable className="fr-disc f4s-disc f5t-chat" haptic="tick"
            aria-label={unread ? `${t('f5t.chatOf', { name: c.name })}, ${t('f5t.chatNew')}` : t('f5t.chatOf', { name: c.name })}
            onClick={() => onOpenChat?.()}>
            <StepIcon.chat size={22} />
            {unread && <span className="f5t-dot" aria-hidden="true" />}
          </Pressable>
        ) : <span aria-hidden="true" />}
      </header>
      {children}
    </div>
  );
}

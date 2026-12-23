import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { LockIcon } from '../../components/Icons.jsx';
import { dateLocale } from '../parts.jsx';
import { voteClock, leftParts, CLOCK_SPAN } from './votesIn.js';

/**
 * The vote clock as one bar at the top of Waar (K1, Friends round 4 made it
 * a ring; round 5, comp v13 board E and owner note 67 k: the ring sat
 * "random in het midden", so it is a bar now). A small ring empties toward
 * the group's deadline (circles.vote_ends_at, migration 086) over its last
 * week; the bar says the time left ("Stemmen sluit over 2d 4u") and when
 * ("zondag 20:00", a date once it is more than six days off). In the last
 * 24 hours it turns terracotta and reads every 30 seconds. Closed (by the
 * owner or the time): the lock and "Stemmen gesloten".
 *
 * The owner's whole bar is the button ("Wijzig" is its visible cue), which
 * opens the deadline sheet. VoteClockSet is the owner's bar before a
 * deadline exists; VoteByBar is 080's "Vote by" date before 086.
 */
function Ring({ left, closed }) {
  const R = 14;
  const full = 2 * Math.PI * R;
  return (
    <span className="f5t-clock-ring" aria-hidden="true">
      <svg viewBox="0 0 34 34" focusable="false">
        <circle className="f5t-clock-track" cx="17" cy="17" r={R} />
        {left > 0 && (
          <circle className="f5t-clock-left" cx="17" cy="17" r={R} strokeDasharray={`${(full * left).toFixed(1)} ${full.toFixed(1)}`}
            transform="rotate(-90 17 17)" />
        )}
      </svg>
      {closed && <LockIcon size={14} />}
    </span>
  );
}

function Bar({ onOpen, className, children }) {
  return onOpen ? (
    <Pressable className={`f5t-clock is-btn ${className}`.trim()} haptic="tick" aria-haspopup="dialog" onClick={onOpen}>{children}</Pressable>
  ) : (
    <div className={`f5t-clock ${className}`.trim()}>{children}</div>
  );
}

export function VoteClock({ endsAt, closedAt = null, onOpen = null }) {
  const { t, lang } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const clock = voteClock(endsAt, now, CLOCK_SPAN);
  const last24 = Boolean(clock?.last24);
  useEffect(() => {
    if (!endsAt || closedAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), last24 ? 30000 : 60000);
    return () => clearInterval(id);
  }, [endsAt, closedAt, last24]);
  const closed = Boolean(closedAt) || Boolean(clock?.passed);
  const d = endsAt ? new Date(endsAt) : null;
  const fmt = (opts) => { try { return new Intl.DateTimeFormat(dateLocale(lang), opts).format(d); } catch { return ''; } };
  const sameWeek = clock && clock.msLeft < 6 * 24 * 3600000;
  const when = d ? `${sameWeek ? fmt({ weekday: 'long' }) : fmt({ day: 'numeric', month: 'long' })} ${fmt({ hour: '2-digit', minute: '2-digit' })}` : '';
  const parts = leftParts(clock?.msLeft ?? 0);
  const left = parts.unit === 'dh' ? t('f5t.leftDH', { d: parts.d, h: parts.h })
    : parts.unit === 'hm' ? t('f5t.leftHM', { h: parts.h, m: parts.m }) : t('f5t.leftM', { m: parts.m });
  return (
    <Bar onOpen={onOpen} className={`${last24 && !closed ? 'is-near' : ''}${closed ? ' is-closed' : ''}`.trim()}>
      <Ring left={closed ? 0 : (clock?.left ?? 0)} closed={closed} />
      <span className="f5t-clock-t">
        <b>{closed ? t('f4.votesClosed') : t('f5t.closesIn', { left })}</b>
        {!closed && when && <small>{when}</small>}
      </span>
      {onOpen && <span className="f5t-clock-act">{t('f5t.change')}</span>}
    </Bar>
  );
}

/** The owner, before a deadline: the bar asks for one. */
export function VoteClockSet({ onOpen }) {
  const { t } = useI18n();
  return (
    <Bar onOpen={onOpen} className="is-unset">
      <span className="f5t-clock-ring is-unset" aria-hidden="true"><HouseIcon.clock size={20} /></span>
      <span className="f5t-clock-t"><b>{t('f4.setDeadline')}</b></span>
      <span className="f5t-clock-act">{t('fr.set')}</span>
    </Bar>
  );
}

/** Before 086: 080's "Vote by" date, set by the owner, read by the rest. */
export function VoteByBar({ date, onOpen = null }) {
  const { t } = useI18n();
  return (
    <Bar onOpen={onOpen} className="is-unset">
      <span className="f5t-clock-ring is-unset" aria-hidden="true"><HouseIcon.whenDates size={20} /></span>
      <span className="f5t-clock-t"><b className={date ? 'num' : ''}>{date || t('fr.set')}</b><small>{t('fr.voteBy')}</small></span>
      {onOpen && <span className="f5t-clock-act">{t('f5t.change')}</span>}
    </Bar>
  );
}

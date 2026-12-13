import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { LockIcon } from '../../components/Icons.jsx';
import { prefersReducedMotion } from '../../lib/motion.js';
import { dateLocale } from '../parts.jsx';
import { voteClock, CLOCK_SPAN } from './votesIn.js';

/**
 * The VoteClock (K1, Friends round 4, comp v7 V7Waar; owner note 62 h: "a
 * deadline that feels near"). A ring that empties toward the group's
 * deadline (circles.vote_ends_at, migration 086) over its last week, with
 * the deadline said as a time ("Stemmen tot zo 20:00", never "nog 1d 6u").
 * In the last 24 hours it ticks: the ring is read every second and a second
 * mark steps around it; with reduced motion the ring is the end state of
 * each minute and nothing steps. Closed (by the owner or the time): the
 * ring is empty and says so, with the lock.
 *
 * The owner's ring is a button that opens the deadline sheet.
 */
export function VoteClock({ endsAt, closedAt = null, onOpen = null, label = '' }) {
  const { t, lang } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const clock = voteClock(endsAt, now, CLOCK_SPAN);
  const last24 = Boolean(clock?.last24);
  useEffect(() => {
    if (!endsAt || closedAt) return undefined;
    const every = last24 && !prefersReducedMotion() ? 1000 : 60000;
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [endsAt, closedAt, last24]);
  const closed = Boolean(closedAt) || Boolean(clock?.passed);
  const left = closed ? 0 : (clock?.left ?? 0);
  const R = 52;
  const full = 2 * Math.PI * R;
  const d = endsAt ? new Date(endsAt) : null;
  const sameWeek = clock && clock.msLeft < 6 * 24 * 3600000;
  const fmt = (opts) => { try { return new Intl.DateTimeFormat(dateLocale(lang), opts).format(d); } catch { return ''; } };
  const when = d ? (sameWeek
    ? `${fmt({ weekday: 'short' }).replace('.', '')} ${fmt({ hour: '2-digit', minute: '2-digit' })}`
    : `${fmt({ day: 'numeric', month: 'short' }).replace('.', '')} ${fmt({ hour: '2-digit', minute: '2-digit' })}`) : '';
  const sec = new Date(now).getSeconds();
  const ring = (
    <span className={`f4s-clock${last24 && !closed ? ' is-near' : ''}${closed ? ' is-closed' : ''}`}>
      <svg viewBox="0 0 128 128" aria-hidden="true" focusable="false">
        {Array.from({ length: 24 }, (_, i) => (
          <line key={i} className="f4s-clock-tick" x1="64" y1="1.5" x2="64" y2="5" transform={`rotate(${i * 15} 64 64)`} />
        ))}
        <circle className="f4s-clock-track" cx="64" cy="64" r={R} />
        {left > 0 && (
          <circle className="f4s-clock-left" cx="64" cy="64" r={R} strokeDasharray={`${(full * left).toFixed(1)} ${full.toFixed(1)}`}
            transform="rotate(-90 64 64)" />
        )}
        {last24 && !closed && <circle className="f4s-clock-sec" cx="64" cy="3" r="3" transform={`rotate(${sec * 6} 64 64)`} />}
      </svg>
      <span className="f4s-clock-tx">
        {closed ? (
          <><LockIcon size={18} />{' '}<b>{t('f4.votesClosed')}</b></>
        ) : (
          <><small>{t('f4.voteUntil')}</small>{' '}<b className="num">{when}</b></>
        )}
      </span>
    </span>
  );
  // The button is named by the words the clock shows (axe
  // label-content-name-mismatch, verify_vrienden v4: a label beside them
  // read "Stemmen tot20 dec" against them): "Gesloten" when voting is
  // closed, else "Stemmen tot" and the time; an extra label follows them.
  const shown = closed ? t('f4.votesClosed') : `${t('f4.voteUntil')} ${when}`;
  return onOpen ? (
    <Pressable className="f4s-clock-btn" haptic="tick" aria-haspopup="dialog" aria-label={label ? `${shown}, ${label}` : undefined} onClick={onOpen}>{ring}</Pressable>
  ) : (
    <div className="f4s-clock-btn" role="img" aria-label={shown}>{ring}</div>
  );
}

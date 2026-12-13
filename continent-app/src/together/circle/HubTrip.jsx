import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Face } from '../ui/Face.jsx';
import { fmtShort } from '../parts.jsx';

/**
 * "Jullie reis" (K1, Friends round 5, comp v13 B2; owner note 68 b: "waarom
 * direct Waar, waarom geen Wanneer", "maak deze empty state beter, en
 * professioneler"). The group's trip as a ticket that fills as the group
 * decides (ticketSteps, nextStep.js):
 *
 *   the head      the first part still open ("Waar: Nog open", with the
 *                 leading place under it) and a ring for how far the group
 *                 is ("2/4": Wie, Wanneer, Waar and Stijl done)
 *   the stub      after a perforation, the other parts (Wie as faces,
 *                 Wanneer, Waar, Stijl) and Nachten, each filled from what
 *                 is decided, else "Nog open"
 *   one button    to the FIRST open step, worded for it ("Kies samen
 *                 wanneer"); with everything decided, Klaar ("Maak de
 *                 reis" for the owner); once made, the trip plan
 *
 * No price here: a figure waits for a choice (owner note 67 o); Reis and
 * Klaar carry it. The ticket is the sand tile, not a white card (note 69).
 *
 *   ticket       ticketSteps(facts, style)
 *   win          the best window or null; lead, leadName the leading place
 *   whereWord    Waar's tile word (its vote count), or null
 *   styleName    the group style's name, or ''
 *   faces        the joined members ({ id, name, emoji })
 *   isOwner, madeId (a real made trip's plan id, or null)
 *   onOpen(view), onStyle(), onOpenTripPlan(id)
 */
const GO = { who: 'f5h.goWho', when: 'f5h.goWhen', where: 'f5h.goWhere', style: 'f5h.goStyle' };
const LABEL = { who: 'fr.stepWho', when: 'fr.stepWhen', where: 'fr.stepWhere', style: 'f5h.style', nights: 'f5h.nights' };

export function HubTrip({ ticket, win, lead, leadName, whereWord = null, styleName = '', faces, me, isOwner, madeId = null, onOpen, onStyle, onOpenTripPlan }) {
  const { t, lang } = useI18n();
  const done = Object.fromEntries(ticket.parts.map((p) => [p.key, p.done]));
  const open = t('f5h.open');
  const value = {
    who: done.who
      ? <span className="f5-tk-faces">{faces.slice(0, 5).map((p) => <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="xs" />)}<span className="sr-only">{t('f3.hubWhoN', { n: faces.length })}</span></span>
      : null,
    when: win ? fmtShort(win.start, win.end, lang, t('friends.dateJoin')) : null,
    where: done.where && lead ? leadName : null,
    style: styleName || null,
    nights: win?.nights != null ? String(win.nights) : null,
  };
  // The head: the first open part; with none open, where the group goes.
  const first = ticket.parts.find((p) => !p.done)?.key || 'where';
  const rest = ['who', 'when', 'where', 'style', 'nights'].filter((k) => k !== first && (k !== 'style' || 'style' in done));
  const hint = first === 'where' && !done.where && lead && whereWord?.of
    ? t('f5h.leads2', { place: leadName, n: whereWord.voted, m: whereWord.of })
    : '';

  const next = ticket.next;
  let go = '';
  let onGo = () => onOpen(next.view);
  if (GO[next.key]) go = t(GO[next.key]);
  if (next.key === 'style') onGo = () => onStyle?.();
  if (next.key === 'pick') go = isOwner ? t('f4.tMake') : t('f5h.goPick');
  if (next.key === 'made') {
    go = madeId ? t('f5h.openPlan') : t('f5h.goPick');
    if (madeId) onGo = () => onOpenTripPlan?.(madeId);
  }

  const R = 27;
  const full = 2 * Math.PI * R;
  const part = ticket.total ? ticket.done / ticket.total : 0;
  return (
    <section className="f3-hub-sec f5-trip" aria-labelledby="f4-trip-h">
      <div className="f3-hub-lbl"><h2 id="f4-trip-h">{t('f4.trip')}</h2></div>
      <div className="f5-tk">
        <div className="f5-tk-head">
          <div className="f5-tk-first">
            <span className="f5-tk-lbl">{t(LABEL[first])}</span>
            {value[first] && done[first] !== false
              ? <b className="f5-tk-big">{value[first]}</b>
              : <b className="f5-tk-open">{open}</b>}
            {hint && <span className="f5-tk-hint">{hint}</span>}
          </div>
          <svg className="f5-tk-ring" viewBox="0 0 64 64" role="img" aria-label={t('f5h.ring', { n: ticket.done, m: ticket.total })}>
            <circle className="f5-tk-track" cx="32" cy="32" r={R} />
            {part > 0 && (
              <circle className="f5-tk-arc" cx="32" cy="32" r={R} strokeDasharray={`${(full * part).toFixed(1)} ${full.toFixed(1)}`} transform="rotate(-90 32 32)" />
            )}
            <text x="32" y="38" textAnchor="middle" className="f5-tk-ringtx">{`${ticket.done}/${ticket.total}`}</text>
          </svg>
        </div>
        <div className="f5-tk-perf" aria-hidden="true" />
        <dl className="f5-tk-fields">
          {rest.map((k) => (
            <div key={k}>
              <dt className="f5-tk-lbl">{t(LABEL[k])}</dt>
              <dd className={value[k] ? '' : 'is-open'}>{value[k] || open}</dd>
            </div>
          ))}
        </dl>
        <Pressable className="f5-tk-go" haptic="tick" aria-haspopup={next.key === 'style' ? 'dialog' : undefined} onClick={onGo}>
          <span>{go}</span><HouseIcon.arrow size={20} />
        </Pressable>
      </div>
    </section>
  );
}

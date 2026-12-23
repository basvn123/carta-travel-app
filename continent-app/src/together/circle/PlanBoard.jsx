import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { formatMoney } from '../../lib/money.js';
import { fmtShort } from '../parts.jsx';
import { timeLeft } from './nextStep.js';
import table from '../../assets/clay/table.webp';
import calendar from '../../assets/clay/calendar.webp';
import map from '../../assets/clay/map.webp';
import tickets from '../../assets/clay/tickets.webp';
import trunk from '../../assets/clay/trunk.webp';

/**
 * "Jullie plan" (K1, all-tabs polish, owner notes 86 (12) and 87, comp 07 and
 * 08): one brown board instead of five loose tiles and a second ticket. The
 * step that is on is the large cream card: what to do, one button, its clay
 * scene. Every other step is a row: its scene, its name, what is decided, and
 * a tick or a chevron. The bar counts the steps that are done, so the page
 * counts once. Every step opens in any order (owner note 58).
 *
 *   tiles        planTiles() (nextStep.js)
 *   board        planBoard() (nextStep.js): the step that is on, the count,
 *                who it waits on, whether the trip is made
 *   me           your id
 *   place        the leading place's name, or ''
 *   canOpenTrip  the made trip can be opened (else its card opens Klaar)
 *   nameOf(id), listNames(names)  names in the reader's language
 *   onOpen(view), onOpenTrip()
 */
const STEP = {
  circle: { name: 'fr.stepWho', ask: 'f6.qWho', art: table },
  circledates: { name: 'fr.stepWhen', ask: 'f6.qWhen', art: calendar },
  circlevote: { name: 'fr.stepWhere', ask: 'f6.qWhere', art: map },
  circleflights: { name: 'fr.stepTravel', ask: 'f6.qTravel', art: tickets },
  circlepick: { name: 'fr.stepDone', ask: '', art: trunk },
};
/* What the card's button says, by the step's state word; else "Bekijk". */
const GO = {
  'who-invite': 'f4.tInvite',
  'who-n': 'f4.tInvite',
  'when-yours': 'f6.goDates',
  'where-propose': 'f4.tPropose',
  'where-vote': 'f6.goVote',
  'travel-airport': 'f4.tAirport',
  'done-make': 'f4.tMake',
};
const WAY = { train: 'fr.wayTrain', car: 'fr.wayCar' };

export function PlanBoard({ tiles, board, me, place = '', canOpenTrip = false, nameOf, listNames, onOpen, onOpenTrip }) {
  const { t, lang } = useI18n();

  const waitOn = (ids) => {
    // "wacht op jou en Jo": you are named as the object, never "Jij".
    const names = ids.map((id) => (id === me ? t('f5h.waitYou') : nameOf(id))).filter(Boolean);
    return names.length ? t('f5h.waitOn', { names: listNames(names) }) : '';
  };
  const say = (x) => {
    const w = x.word;
    switch (w.kind) {
      case 'who-n': {
        const go = t(w.n === 1 ? 'f6.whoGo1' : 'f6.whoGo', { n: w.n });
        return w.invited ? `${go}, ${t(w.invited === 1 ? 'f6.asked1' : 'f6.asked', { n: w.invited })}` : go;
      }
      case 'who-invite': return t('f4.tInvite');
      case 'when-yours': return t('f4.tYourDates');
      case 'when-win': return fmtShort(w.win.start, w.win.end, lang, t('friends.dateJoin'));
      case 'when-open': return t('f4.tOpen');
      case 'where-propose': return t('f4.tPropose');
      case 'where-vote': return t('f4.tYourVote');
      case 'where-lead': return x.state === 'done' || !w.of ? w.place : t('f5h.leads', { place: w.place, n: w.voted, m: w.of });
      case 'travel-airport': return t('f4.tAirport');
      case 'travel-figure': return formatMoney(w.amount, { precision: 'whole', locale: lang });
      case 'travel-way': return t(WAY[w.way]);
      case 'travel-later': return t('f6.noFlight');
      case 'travel-locked': return t('f5h.after', { step: t(STEP[x.after].name) });
      case 'done-made': return t('f4.tMade');
      case 'done-make': return t('f4.tMake');
      case 'done-owner': return t('f4.tOwner', { name: nameOf(w.ownerId) });
      case 'done-locked': {
        // While it waits on you the card already says so; else it names who is left.
        const wait = w.wait || [];
        return (!wait.includes(me) && waitOn(wait)) || t('f6.makeTrip');
      }
      default: return '';
    }
  };
  const left = (iso) => {
    const l = timeLeft(iso);
    if (!l) return '';
    if (l.kind === 'dh') return t('f5h.leftDH', { d: l.d, h: l.h });
    if (l.kind === 'h') return t('f5h.leftH', { h: l.h });
    return t('f5h.leftM', { m: l.m });
  };
  const chip = (x) => {
    const clock = x.endsAt ? left(x.endsAt) : '';
    return clock ? <span className="fv-chip"><HouseIcon.clock size={14} /><span className="num">{clock}</span></span> : null;
  };

  const now = tiles.find((x) => x.view === board.now);
  const rest = tiles.filter((x) => x !== now);
  const trip = place ? t('f6.tripTo', { place }) : t('f4.trip');
  const toTrip = board.made && canOpenTrip;
  let small = t('f6.turn');
  if (board.made) small = t('f6.made');
  else if (now.word.kind === 'done-owner') small = say(now);
  else if (board.wait.length) small = waitOn(board.wait) || small;

  return (
    <section className="fv-board" aria-labelledby="fv-board-h">
      <div className="fv-board-top">
        <h2 id="fv-board-h">{t('f6.plan')}</h2>
        <span className="fv-segs" role="img" aria-label={t('f5h.ring', { n: board.done, m: board.of })}>
          {tiles.map((x, i) => <i key={x.view} className={i < board.done ? 'is-on' : ''} />)}
        </span>
      </div>
      <div className="fv-board-in">
        <Pressable className="fv-now" haptic="tick" data-view={now.view} data-state={now.state} onClick={() => (toTrip ? onOpenTrip() : onOpen(now.view))}>
          <span className="fv-now-x">
            <small>{small}</small>
            <b>{STEP[now.view].ask ? t(STEP[now.view].ask) : trip}</b>
            <em>{t(toTrip ? 'saved.openTrip' : (!board.made && GO[now.word.kind]) || 'f3.hubSee')}<HouseIcon.arrow size={16} /></em>
          </span>
          <span className="fv-now-pic" aria-hidden="true"><img src={STEP[now.view].art} alt="" width="640" height="640" /></span>
          {chip(now)}
        </Pressable>
        <ul className="fv-rows">
          {rest.map((x) => (
            <li key={x.view}>
              <Pressable className="fv-row" haptic="tick" data-view={x.view} data-state={x.state} onClick={() => onOpen(x.view)}>
                <span className="fv-row-pic" aria-hidden="true"><img src={STEP[x.view].art} alt="" width="640" height="640" /></span>
                <span className="fv-row-tx">
                  <b>{t(STEP[x.view].name)}</b>
                  <span className="fv-row-s">{say(x)}</span>
                  {x.state === 'mine' && <span className="sr-only">, {t('f4.waitsOnYou')}</span>}
                  {x.state === 'done' && <span className="sr-only">, {t('f3.hubSet')}</span>}
                </span>
                {chip(x)}
                {x.state === 'done'
                  ? <span className="fv-tick" aria-hidden="true"><HouseIcon.check size={16} /></span>
                  : <ChevronRightIcon size={18} className="fv-row-go" />}
              </Pressable>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

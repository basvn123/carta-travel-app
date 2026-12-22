import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useTownName } from '../../planner/flow/ticket/useTownName.js';
import { RouteArc } from '../../planner/flow/ticket/FlowTicket.jsx';
import { shortDuration } from '../../planner/finder/finderText.js';
import { formatMoney } from '../../lib/money.js';
import { googleFlightsLink } from '../../lib/transportLinks.js';
import { togetherActions } from '../useTogether.js';
import { planGroupTrip } from '../signals.jsx';
import { firstName } from '../parts.jsx';
import { airportsOf } from '../vrienden.js';
import { Face } from '../ui/Face.jsx';
import { useSend } from '../ui/MiniButton.jsx';
import { useSweptAirports } from './useCircleFares.js';
import { WAYS, setCircleWay } from './circlePlans.js';
import { tripLines } from './groupPricer.js';
import { StyleCover } from '../../browse/styles/StyleCover.jsx';

/**
 * Reis, a circle's fourth step (K1, Friends round 4, comp v7 board V7Reis):
 * the group's trip drawn as Reizen draws one (owner ref
 * `1-reizen-trip-overview.png`).
 *
 *   day pills      the best window's days, the first one lit, and the pin line
 *                  "{place}  {n} nachten". Drawn here, not Reizen's DayStrip:
 *                  its look lives in planner/TripSummary.css.
 *   two tickets    Heenvlucht and Terugvlucht from your airport to the place's,
 *                  drawn as the trip page's (planner/trip/EmptyPass.jsx, comp
 *                  06): the codes with their towns, the dotted arc, one pill.
 *                  "nog niet geboekt" and no times (nothing is booked here).
 *                  The fare the app has is a return fare, so it stands once,
 *                  on the outbound, as "retour vanaf"; the return says it is in
 *                  it. Each ticket links to Google Flights for its day.
 *                  Between them "Stop toevoegen" opens Plan with the group
 *                  (planGroupTrip).
 *   one card       (comp 10, note 86 (11)) Verblijf en eten, the whole land
 *                  part (the place's day price times the nights, the style's
 *                  souvenirs and margin in it), and Stijl van de groep (086
 *                  travel_style), a seam: lane G passes `onStyle`; without it
 *                  the row only shows the name. No total here: Waar's place
 *                  and Klaar carry it.
 *   Jullie vluchten  a round pill to a sheet with everyone's way and fare, your way (080) and
 *                  where you leave from, as the step had them before.
 *
 * With more than one place in play the top three stay as a switch.
 */
const ICON = { plane: HouseIcon.wayFly, train: HouseIcon.wayTrain, car: HouseIcon.wayCar, any: HouseIcon.wayAny };
const WORD = { plane: 'fr.wayPlane', train: 'fr.wayTrain', car: 'fr.wayCar', any: 'fr.wayAny' };
const DAY_MS = 86400000;

/** A town a member typed, in the reader's language ("Brussel" in Dutch). */
function Town({ name }) {
  const { lang } = useI18n();
  // An airport code is no town: it stays as it is.
  return useTownName(/^[A-Z]{3}$/.test(name) ? '' : name, undefined, undefined, lang) || name;
}

function daysOf(start, end) {
  const out = [];
  const a = Date.parse(`${start}T12:00:00Z`);
  const b = Date.parse(`${end}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return out;
  for (let t = a; t <= b && out.length < 62; t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

export function StepTravel({ c, me, top, win, name, destinations, costs, fares, fairestId, plan, onView, onStyle = null }) {
  const { t, lang } = useI18n();
  const [pick, setPick] = useState('');
  const [sheet, setSheet] = useState('');
  const eur = (n) => formatMoney(n, { locale: lang, precision: 'whole' });
  const loc = lang === 'en' ? 'en-GB' : lang;
  const fmt = (iso, opts) => {
    try { return new Intl.DateTimeFormat(loc, { timeZone: 'UTC', ...opts }).format(new Date(`${iso}T12:00:00Z`)).replace('.', ''); } catch { return iso; }
  };

  if (!win) {
    return (
      <StateScreen className="fr-state" picture={{ main: HouseIcon.whenDates, small: HouseIcon.wayFly }} line={t('fr.datesFirstLine')}
        action={{ label: t('vr.datesFirst'), onClick: () => onView('circledates', c.id), haptic: 'tick' }} />
    );
  }
  if (!top.length) {
    return (
      <StateScreen className="fr-state" picture={{ main: HouseIcon.pin, small: HouseIcon.wayFly }} line={t('fr.noPlace')}
        action={{ label: t('fr.proposePlace'), onClick: () => onView('circlevote', c.id), haptic: 'tick' }} />
    );
  }
  const place = top.find((p) => p.id === pick) || top[0];
  const placeName = name(place.destId);
  const d = destinations?.[place.destId] || null;
  const row = fares.rows.find((r) => r.id === place.id) || { fares: {}, mins: {} };
  const mine = c.members.find((m) => m.userId === me) || null;
  const wayOf = (uid) => (plan.ready && plan.ways[uid]) || 'plane';
  const fromOf = (m) => (plan.ready && plan.towns[m.userId]) || m.homeAirport || '';
  // A price only by plane (or any way, where the plane is the priced way);
  // train and car are LATER, so "Nog niet".
  const fareOf = (m) => (m && ['plane', 'any'].includes(wayOf(m.userId)) ? (row.fares[m.userId] ?? null) : null);
  const myFare = fareOf(mine);
  // Lane G: the group pricer's land (from the group's style, the same for all).
  const priced = costs?.get?.(place.destId) || null;
  const dayEur = priced?.dayEur;
  const sum = tripLines({ fare: myFare, dayEur: Number.isFinite(dayEur) ? dayEur : null, day: priced?.day || null, nights: win.nights });
  const chooser = plan.style ? c.members.find((m) => m.userId === c.ownerId) || null : null;
  const days = daysOf(win.start, win.end);
  const nightsText = t(win.nights === 1 ? 'fr.night1' : 'tf.cmp.same.nights', { n: win.nights });
  const home = mine?.homeAirport || '';
  const there = airportsOf(d, place.destId)[0] || '';
  const town = (plan.ready && plan.towns?.[me]) || '';
  const flightOut = googleFlightsLink({ fromIata: home, toIata: there, toCity: d?.city || placeName, date: win.start, returnDate: win.end, lang });
  const flightBack = there ? googleFlightsLink({ fromIata: there, toIata: home, date: win.end, lang }) : null;
  const styleName = plan.style ? (plan.style.nameKey ? t(plan.style.nameKey) : plan.style.name) : '';
  const addStop = () => planGroupTrip(
    { id: c.id, title: c.name || '', members: c.members || [], band: null, kind: 'circle' },
    { destId: String(place.destId), iso2: d?.iso2 || '', name: d?.city || placeName, start: win.start, end: win.end },
  );

  const ticket = (back) => {
    const a = back ? (there || placeName) : (home || '?');
    const b = back ? (home || '?') : (there || placeName);
    const own = town ? <Town name={town} /> : '';
    const link = back ? flightBack : flightOut;
    const id = `fv-tk-${back ? 'b' : 'o'}`;
    // A place without a swept airport stands as its name, so the town under it would say it twice.
    const end = (code, city, isTo) => (
      <span className={`fv-tk-end${isTo ? ' is-to' : ''}${code.length > 3 ? ' is-name' : ''}`}>
        <b>{code}</b>{city && city !== code && <small>{city}</small>}
      </span>
    );
    return (
      <article className="fv-tk" aria-labelledby={id}>
        <header className="fv-tk-head">
          <h3 id={id}>{t(back ? 'f4.inbound' : 'f4.outbound')}</h3>
          <span className="num">{fmt(back ? win.end : win.start, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        </header>
        <div className="fv-tk-leg">
          {end(a, back ? placeName : own, false)}
          <span className="fv-tk-mid"><RouteArc className="fv-tk-arc" /><small>{t('f4.notBooked')}</small></span>
          {end(b, back ? own : placeName, true)}
        </div>
        <footer className="fv-tk-foot">
          {link && (
            <Button variant="primary" href={link} external haptic="tick" iconStart={<HouseIcon.search size={18} />} className="fv-tk-go">
              {t('f4.findFlight')}
            </Button>
          )}
          {back
            ? <span className="fv-tk-fare"><small>{t('f4.inReturn')}</small></span>
            : (
              <span className="fv-tk-fare">
                <small>{t('f4.returnFrom')}</small>
                <b className={`num${myFare == null ? ' is-q' : ''}`}>{myFare != null ? eur(myFare) : t('fr.notYet')}</b>
              </span>
            )}
        </footer>
      </article>
    );
  };

  return (
    <>
      <div className="f4s-days-wrap">
        <ol className="f4s-days" aria-label={t('plan.dateRange', { a: fmt(win.start, { day: 'numeric', month: 'long' }), b: fmt(win.end, { day: 'numeric', month: 'long' }) })}>
          {days.map((iso, i) => (
            <li key={iso} className={`f4s-day${i === 0 ? ' is-first' : ''}`}>
              <small>{fmt(iso, { weekday: 'short' })}</small>
              <b className="num">{fmt(iso, { day: 'numeric' })}</b>
            </li>
          ))}
        </ol>
        <p className="f4s-pin"><HouseIcon.pin size={18} /><b>{placeName}</b><span>{nightsText}</span></p>
      </div>

      {top.length > 1 && (
        <div className="f4s-pick" role="group" aria-label={t('fr.travelPlaces')}>
          {top.map((p) => (
            <Pressable key={p.id} className="f4s-chip" haptic="tick" aria-pressed={p.id === place.id} onClick={() => setPick(p.id)}>
              {name(p.destId)}{fairestId === p.id && <small>{t('vr.fairest')}</small>}
            </Pressable>
          ))}
        </div>
      )}

      <div className="fv-legs">
        {ticket(false)}
        <Pressable className="fv-addstop" haptic="tick" onClick={addStop}>
          <span className="fv-addstop-ic" aria-hidden="true"><HouseIcon.plus size={20} /></span>
          <span>{t('f4.addStop')}</span>
        </Pressable>
        {ticket(true)}
      </div>

      <div className="fv-facts">
        <div className="fv-fact">
          <span className="fv-fact-ic" aria-hidden="true"><HouseIcon.bed size={20} /></span>
          <span className="fv-fact-t"><b>{t('f4.stayFood')}</b><small>{t('f6.stayIn', { nights: nightsText, place: placeName })}</small></span>
          <b className={`fv-fact-fig num${sum.land == null ? ' is-q' : ''}`}>{sum.land != null ? eur(sum.land) : t('fr.notYet')}</b>
        </div>
        {plan.has086 && (() => {
          const inner = (
            <>
              {plan.style
                ? <span className="fv-fact-ic f4g-pic" aria-hidden="true"><StyleCover tone={plan.style.tone} /></span>
                : <span className="fv-fact-ic" aria-hidden="true"><HouseIcon.star size={20} /></span>}
              <span className="fv-fact-t"><b>{t('f5h.styleHead')}</b><small>{styleName || t('f4.styleNone')}</small>
                {chooser && (
                  <span className="f4g-by is-row"><Face id={chooser.userId} me={me} name={chooser.name} emoji={chooser.emoji} size="xs" />
                    {t('f4g.chosenBy', { name: chooser.userId === me ? t('vr.you') : firstName(chooser.name || chooser.handle || '') })}</span>
                )}
              </span>
              {onStyle && <ChevronRightIcon size={18} className="fv-fact-go" />}
            </>
          );
          return onStyle
            ? <Pressable className="fv-fact f4s-style" haptic="tick" onClick={onStyle}>{inner}</Pressable>
            : <div className="fv-fact f4s-style">{inner}</div>;
        })()}
      </div>

      <Pressable className="fv-wide" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet('flights')}>
        <span>{t('f4.yourFlights')}</span>
        <span className="fv-wide-go" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
      </Pressable>

      {sheet === 'flights' && (
        <FlightsSheet c={c} me={me} plan={plan} row={row} wayOf={wayOf} fromOf={fromOf} fareOf={fareOf} eur={eur}
          onLeave={() => setSheet('leave')} onClose={() => setSheet('')} />
      )}
      {sheet === 'leave' && <LeaveSheet c={c} me={me} plan={plan} onClose={() => setSheet('flights')} />}
    </>
  );
}

/** "Jullie vluchten": one row a person (way, time, return fare), your way
 *  (080) and where you leave from; the step's table before round 4. */
function FlightsSheet({ c, me, plan, row, wayOf, fromOf, fareOf, eur, onLeave, onClose }) {
  const { t } = useI18n();
  const [wayState, runWay] = useSend();
  const mine = c.members.find((m) => m.userId === me) || null;
  const joined = c.members.filter((m) => m.status === 'joined')
    .sort((a, b) => (a.userId === me ? -1 : b.userId === me ? 1 : 0));
  const minsOf = (m) => (wayOf(m.userId) === 'plane' ? (row.mins?.[m.userId] ?? null) : null);
  const setWay = (w) => runWay(async () => { await setCircleWay(c.id, me, { way: w }); await plan.reload(); });
  return (
    <SheetShell title={t('f4.yourFlights')} labelId="f4s-flights-h" width={520} className="f4s-flights" onClose={onClose}>
      <section className="fr-ways" aria-label={t('fr.whoHow')}>
        <h3 className="fr-ways-head"><span>{t('fr.whoHow')}</span><span>{t('fr.returnCol')}</span></h3>
        <ul>
          {joined.map((m) => {
            const way = wayOf(m.userId);
            const Icon = ICON[way] || HouseIcon.wayFly;
            const fare = fareOf(m);
            const mins = minsOf(m);
            return (
              <li key={m.userId} className="fr-way-row">
                <Face id={m.userId} me={me} name={m.name} emoji={m.emoji} size="tally" />
                <span className="fr-way-who"><b>{m.userId === me ? t('vr.you') : firstName(m.name)}</b><small>{fromOf(m) ? <Town name={fromOf(m)} /> : t('vr.noAirport')}</small></span>
                <span className="fr-way-how">
                  <Icon size={18} />
                  <span><b>{t(WORD[way] || 'fr.wayPlane')}</b>{Number.isFinite(mins) && mins > 0 && <small className="num">{shortDuration(t, mins)}</small>}</span>
                </span>
                <b className={`fr-way-fare num${fare == null ? ' is-q' : ''}`}>{fare != null ? eur(fare) : t('fr.notYet')}</b>
              </li>
            );
          })}
        </ul>
      </section>

      {plan.ready && (
        <section className="fr-yourway" aria-labelledby="fr-yourway-h">
          <h3 className="fr-fsect-h" id="fr-yourway-h">{t('fr.yourWay')}</h3>
          <div className="fr-yourway-c">
            {WAYS.map((w) => {
              const Icon = ICON[w];
              return (
                <Pressable key={w} className="fr-way-chip" haptic="tick" aria-pressed={wayOf(me) === w && Boolean(plan.ways[me])}
                  disabled={wayState === 'working'} onClick={() => setWay(w)}>
                  <Icon size={18} />{t(WORD[w])}
                </Pressable>
              );
            })}
          </div>
          {wayState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
        </section>
      )}

      <Pressable className="fr-leave" haptic="tick" aria-haspopup="dialog" onClick={onLeave}>
        <span className="fr-leave-ic" aria-hidden="true"><HouseIcon.pin size={20} /></span>
        <span className="fr-leave-tx"><b>{t('fr.leaveFrom')}</b><small>{mine && fromOf(mine) ? <Town name={fromOf(mine)} /> : t('vr.noAirport')}</small></span>
        <span className="fr-leave-end">{t('fr.change')}<HouseIcon.next size={14} /></span>
      </Pressable>
    </SheetShell>
  );
}

/** "Je vertrekt vanaf": today's airport list (same setCircleAirport); with 080 also your town. */
function LeaveSheet({ c, me, plan, onClose }) {
  const { t } = useI18n();
  const list = useSweptAirports(true);
  const mine = c.members.find((m) => m.userId === me)?.homeAirport || '';
  const [town, setTown] = useState(plan.towns?.[me] || '');
  const [state, run] = useSend();
  const save = () => run(async () => { await setCircleWay(c.id, me, { town }); await plan.reload(); });
  return (
    <SheetShell title={t('fr.leaveFrom')} labelId="fr-leave-h" width={440} className="fr-limit" onClose={onClose}>
      <label className="fr-field is-row">
        <span className="fr-field-at">{t('vr.homeAirport')}</span>
        <select value={mine} onChange={(e) => togetherActions.setCircleAirport(c.id, e.target.value).catch(() => {})}>
          <option value="">{t('vr.noAirport')}</option>
          {[...new Set([mine, ...list].filter(Boolean))].map((code) => <option key={code} value={code}>{code}</option>)}
        </select>
      </label>
      {plan.ready && (
        <>
          <label className="fr-field fr-town">
            <span className="sr-only">{t('fr.yourTown')}</span>
            <input type="text" maxLength={80} autoComplete="address-level2" value={town} placeholder={t('fr.yourTown')} onChange={(e) => setTown(e.target.value)} />
          </label>
          <Button variant="primary" go block haptic="confirm" loading={state === 'working'} state={state === 'failed' ? 'failed' : state === 'done' ? 'done' : null} onClick={save}>
            {state === 'failed' ? t('fr.tryAgain') : t('tg.save')}
          </Button>
          {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
        </>
      )}
    </SheetShell>
  );
}

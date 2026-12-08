import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { StrokeText } from '../../planner/flow/PlanStage.jsx';
import { shortDuration } from '../../planner/finder/finderText.js';
import { formatMoney } from '../../lib/money.js';
import { togetherActions } from '../useTogether.js';
import { firstName } from '../parts.jsx';
import { placeOf } from '../vrienden.js';
import { Face } from '../ui/Face.jsx';
import { useSend } from '../ui/MiniButton.jsx';
import { useSweptAirports } from './useCircleFares.js';
import { WAYS, setCircleWay } from './circlePlans.js';

/**
 * Step 4 of a circle, Travel (K1, reel tabs v2, checkpoint E,
 * `friends-circle-4-travel.png`): "To {place}" for the place in the lead
 * (or the one picked among the top three), the fan of lines from where each
 * person starts to the place, then one row a person: face, name, where from,
 * the way and the flight's length, the return fare from their own airport as
 * the app has it today, "Not yet" where there is none. "You leave from"
 * opens today's airport list (moved here from When).
 *
 * A way and a town per person are migration 080 (`plan.ready`): before the
 * probe says yes everyone is drawn by plane from their airport and "Your way"
 * is not drawn. Train and car carry no price (LATER): "Not yet", never a
 * figure. "2 seats free" is not drawn (LATER).
 */
const ICON = { plane: HouseIcon.wayFly, train: HouseIcon.wayTrain, car: HouseIcon.wayCar, any: HouseIcon.wayAny };
const WORD = { plane: 'fr.wayPlane', train: 'fr.wayTrain', car: 'fr.wayCar', any: 'fr.wayAny' };

export function StepTravel({ c, me, top, win, name, destinations, fares, fairestId, plan, onView }) {
  const { t, lang } = useI18n();
  const [pick, setPick] = useState('');
  const [sheet, setSheet] = useState(false);
  const [wayState, runWay] = useSend();
  const eur = (n) => formatMoney(n, { locale: lang, precision: 'whole' });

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
  const { photo } = placeOf(destinations, [place.destId]);
  const row = fares.rows.find((r) => r.id === place.id) || { fares: {}, mins: {} };
  const joined = c.members.filter((m) => m.status === 'joined')
    .sort((a, b) => (a.userId === me ? -1 : b.userId === me ? 1 : 0));
  const wayOf = (uid) => (plan.ready && plan.ways[uid]) || 'plane';
  const fromOf = (m) => (plan.ready && plan.towns[m.userId]) || m.homeAirport || '';
  // A price only by plane (or any way, where the plane is the priced way);
  // train and car are LATER, so "Not yet".
  const fareOf = (m) => (['plane', 'any'].includes(wayOf(m.userId)) ? (row.fares[m.userId] ?? null) : null);
  const minsOf = (m) => (wayOf(m.userId) === 'plane' ? (row.mins?.[m.userId] ?? null) : null);
  const people = joined.map((m) => ({ m, way: wayOf(m.userId), from: fromOf(m), fare: fareOf(m), mins: minsOf(m) }));

  // The fan: one line a start and way (a town or an airport), solid with a fare.
  const starts = [];
  for (const p of people) {
    const key = `${p.from || '?'}:${p.way}`;
    let s = starts.find((x) => x.key === key);
    if (!s) { s = { key, from: p.from, people: [], ways: new Set(), priced: false }; starts.push(s); }
    s.people.push(p.m);
    s.ways.add(p.way);
    if (p.fare != null) s.priced = true;
  }
  const fan = starts.slice(0, 4);
  const yAt = (i) => (fan.length === 1 ? 50 : 14 + (i * 72) / (fan.length - 1));
  const mine = c.members.find((m) => m.userId === me) || null;

  const setWay = (w) => runWay(async () => { await setCircleWay(c.id, me, { way: w }); await plan.reload(); });

  return (
    <>
      <h2 className="fr-where-h fr-travel-h"><StrokeText text={t('fr.toPlace', { place: placeName })} /></h2>
      {top.length > 1 && (
        <div className="fr-travel-pick" role="group" aria-label={t('fr.travelPlaces')}>
          {top.map((p) => (
            <Pressable key={p.id} className="fr-quiet-pill" haptic="tick" aria-pressed={p.id === place.id} onClick={() => setPick(p.id)}>
              {name(p.destId)}{fairestId === p.id && <small>{t('vr.fairest')}</small>}
            </Pressable>
          ))}
        </div>
      )}
      <div className="fr-fan" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {fan.map((s, i) => (
            <path key={s.key} className={s.priced ? 'fr-fan-l' : 'fr-fan-l is-q'} d={`M 30 ${yAt(i)} C 55 ${yAt(i)}, 65 50, 80 50`} />
          ))}
        </svg>
        {fan.map((s, i) => {
          const w = [...s.ways][0];
          const Mark = ICON[w] || HouseIcon.wayFly;
          return (
            <React.Fragment key={s.key}>
              <span className="fr-fan-tn" style={{ '--y': `${yAt(i)}%` }}>
                <span className="fr-fan-faces">
                  {s.people.slice(0, 3).map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name} emoji={m.emoji} size="xs" />)}
                </span>
                <b>{s.from || t('fr.notYet')}</b>
              </span>
              <span className={`fr-fan-mk${s.priced ? '' : ' is-q'}`} style={{ '--y': `${0.72 * yAt(i) + 14}%` }}><Mark size={16} /></span>
            </React.Fragment>
          );
        })}
        <span className="fr-fan-dst">
          <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="fr-fan-pic" maxWidth={320} sizes="92px" ratio={[1, 1]} />
          <b>{placeName}</b>
        </span>
      </div>

      <section className="fr-ways" aria-labelledby="fr-ways-h">
        <h3 className="fr-ways-head" id="fr-ways-h"><span>{t('fr.whoHow')}</span><span>{t('fr.returnCol')}</span></h3>
        <ul>
          {people.map(({ m, way, from, fare, mins }) => {
            const Icon = ICON[way] || HouseIcon.wayFly;
            return (
              <li key={m.userId} className="fr-way-row">
                <Face id={m.userId} me={me} name={m.name} emoji={m.emoji} size="tally" />
                <span className="fr-way-who"><b>{m.userId === me ? t('vr.you') : firstName(m.name)}</b><small>{from || t('vr.noAirport')}</small></span>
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

      <Pressable className="fr-leave" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet(true)}>
        <span className="fr-leave-ic" aria-hidden="true"><HouseIcon.pin size={20} /></span>
        <span className="fr-leave-tx"><b>{t('fr.leaveFrom')}</b><small>{(mine && fromOf(mine)) || t('vr.noAirport')}</small></span>
        <span className="fr-leave-end">{t('fr.change')}<HouseIcon.next size={14} /></span>
      </Pressable>
      {sheet && <LeaveSheet c={c} me={me} plan={plan} onClose={() => setSheet(false)} />}
    </>
  );
}

/** "You leave from": today's airport list (same setCircleAirport); with 080 also your town. */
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

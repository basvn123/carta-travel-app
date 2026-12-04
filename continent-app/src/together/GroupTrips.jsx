import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button, Chip } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { ChevronRightIcon } from '../components/Icons.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { StateScreen } from '../components/StatePicture.jsx';
import { SheetShell } from '../browse/SheetShell.jsx';
import { StrokeText } from '../planner/flow/PlanStage.jsx';
import { countWord } from '../planner/finder/finderText.js';
import { formatMoney } from '../lib/money.js';
import { priceRequest, priceDay } from '../lib/price/index.js';
import { nightsBetween } from '../lib/tripDates.js';
import { tally, leader, fitsBand, tripTotal } from './groupBand.js';
import { useTogether, togetherActions } from './useTogether.js';
import { firstName, fmtShort, nameOf } from './parts.jsx';
import { placeOf } from './vrienden.js';
import { GroupCosts } from './SettleUp.jsx';
import { planGroupTrip } from './signals.jsx';
import { Face } from './ui/Face.jsx';
import { MiniButton, useSend } from './ui/MiniButton.jsx';
import { UndoLine } from './ui/UndoLine.jsx';
import { usePending } from './usePending.js';
import { CircleRoute, GROUP_ROUTE } from './circle/CircleRoute.jsx';
import { ProposeSheet } from './circle/StepWhere.jsx';

/**
 * Group trips (T931, migration 055): a few accepted friends decide one trip.
 * When and Where are two polls, one vote each, every option priced by
 * Viantra's own price model (lib/price/, the traveller's settings) as a TRIP
 * TOTAL a person: the day price at the leading place or dates times that
 * window's nights (T938, the owner: "focus on the total trip budget"). It is
 * the bed and the food and drink; getting there is left out because every
 * member leaves from their own home, and the figure says so. Each member may
 * set a private maximum for the whole trip; the band that fits everyone
 * comes back from the server as one number (group_trip_band), and the page
 * never sees another member's value. Shared costs and Settle up live in
 * SettleUp.jsx (T940, migration 058).
 *
 * K1 (reel tabs v2, decision 2): a group trip walks the circle's route line
 * in four steps, each one view so every address opens the same place:
 *
 *   group       Who: the ring of faces, My limit and the group's band;
 *               an invitation's "I am in" and "Not for me"
 *   groupwhen   When: the date options, one vote each, Add dates
 *   groupwhere  Where: a photo per place, one vote each, Add a place
 *   groupdone   Done: the leading place and dates, Book for n, Plan it,
 *               the shared costs
 *
 * It has no fare data, so there is no Travel step.
 */

const money = (n) => formatMoney(n, { precision: 'whole' });

/** Day price a person at one place, for a window when there is one, from
 *  the price engine (lib/price/) with the traveller's own settings. The
 *  page multiplies it by the window's nights (tripTotal). */
function usePricer(destinations, choices) {
  return useMemo(() => {
    const reqs = new Map();
    const reqFor = (start, end) => {
      const key = start && end ? `${start}:${end}` : '-';
      if (!reqs.has(key)) {
        reqs.set(key, start && end
          ? priceRequest({ choices, departDate: start, returnDate: end, ownDates: true })
          : priceRequest({ choices }));
      }
      return reqs.get(key);
    };
    // Each figure is worked out once per place and window: the engine repairs
    // a place against the whole catalogue, which is not free.
    const memo = new Map();
    return (destId, start = null, end = null) => {
      const key = `${destId}|${start}|${end}`;
      if (memo.has(key)) return memo.get(key);
      const d = destinations?.[destId];
      let v = null;
      if (d) {
        try { v = priceDay(d, reqFor(start, end), destinations)?.dayEur; } catch { v = null; }
      }
      const out = Number.isFinite(v) ? v : null;
      memo.set(key, out);
      return out;
    };
  }, [destinations, choices]);
}

export function GroupView({ groupId, step = 'group', onView, headRef, destinations, choices, onOpenTripPlan, onSettle }) {
  const { t, lang } = useI18n();
  const s = useTogether();
  const g = s.groups.find((x) => x.id === groupId);
  const price = usePricer(destinations, choices);
  const [fail, setFail] = useState('');
  const [adding, setAdding] = useState('');
  const [bookState, runBook] = useSend();
  const pending = usePending();
  // Back: from Who to Friends, from any other step to Who (as a circle).
  const onBack = () => onView(step === 'group' ? 'home' : 'group', step === 'group' ? '' : groupId);

  if (!g) {
    return (
      <CircleRoute c={{ id: groupId, name: t('tg.groupTrips'), members: [] }} step={step} route={GROUP_ROUTE} className="fr-gtrip"
        onView={onView} headRef={headRef} onBack={onBack}>
        <StateScreen className="fr-state" picture={{ main: HouseIcon.whoGroup }} line={t('tg.groupGone')} />
      </CircleRoute>
    );
  }
  const me = s.userId;
  const failed = () => setFail(t('fr.failLine'));
  const whenT = tally(g.options.filter((o) => o.kind === 'when'), g.votes, me);
  const whereT = tally(g.options.filter((o) => o.kind === 'where'), g.votes, me);
  const lead = {
    where: leader(whereT, (o) => price(o.destId)),
    when: leader(whenT),
  };
  const placeId = lead.where?.destId || null;
  // Every figure is a trip total a person: the day price at those dates
  // times that window's nights. A place is priced over the leading dates; a
  // window at the leading place. Without the other half there is no total.
  const totalAt = (destId, w) => (destId && w ? tripTotal(price(destId, w.start, w.end), nightsBetween(w.start, w.end)) : null);
  const joined = g.members.filter((m) => m.status === 'joined');
  const isOwner = g.ownerId === me;
  const open = !g.bookedPlanId;
  // A vote shows at once in the store; a failed one says so under the list.
  const vote = (kind, o) => { setFail(''); togetherActions.vote(g.id, kind, o.mine ? null : o.id).catch(failed); };
  const totalLine = (p) => {
    if (!Number.isFinite(p)) return t('fr.notYet');
    return fitsBand(p, g.band) === false ? t('tg2.tripOver', { price: money(p) }) : t('tg2.forTrip', { price: money(p) });
  };
  const voterFaces = (ids) => ids.map((u) => {
    const m = g.members.find((x) => x.userId === u);
    return <Face key={u} id={u} me={me} name={m?.name || ''} emoji={m?.emoji} size="tally" />;
  });

  let body;
  if (step === 'groupwhen') {
    body = (
      <>
        <h2 className="fr-when-h"><StrokeText text={t('fr.gWhenQ')} /></h2>
        {whenT.length ? (
          <ul className="fr-gopts" aria-label={t('tg.when')}>
            {whenT.map((o) => {
              const p = totalAt(placeId, o);
              const nights = nightsBetween(o.start, o.end);
              return (
                <li key={o.id}>
                  <Pressable className="fr-gopt" haptic="tick" aria-pressed={Boolean(o.mine)} disabled={!open} onClick={() => vote('when', o)}>
                    <span className="fr-gopt-tx">
                      <b className="num">{fmtShort(o.start, o.end, lang, t('friends.dateJoin'))}</b>
                      <small>{Number.isFinite(p) ? totalLine(p) : t('tg.nightsN', { n: nights })}</small>
                    </span>
                    {lead.when?.id === o.id && <span className="fr-gopt-lead">{t('vr.leads')}</span>}
                    <span className="fr-gopt-f" aria-hidden="true">{voterFaces(o.voters)}</span>
                    <span className="fr-gopt-ck" aria-hidden="true">{o.mine && <HouseIcon.check size={16} />}</span>
                    <span className="sr-only">{o.voters.map((u) => firstName(nameOf(g.members.find((m) => m.userId === u) || {}))).join(', ')}</span>
                  </Pressable>
                </li>
              );
            })}
          </ul>
        ) : (
          <StateScreen className="fr-state" picture={{ main: HouseIcon.whenDates, small: HouseIcon.plus }} line={t('fr.gNoDates')}
            action={open ? { label: t('tg.addDates'), onClick: () => setAdding('when'), haptic: 'tick' } : null} />
        )}
        {open && whenT.length > 0 && adding !== 'when' && (
          <div className="fr-where-acts">
            <Pressable className="fr-quiet-pill" haptic="tick" onClick={() => setAdding('when')}>
              <HouseIcon.plus size={18} />{t('tg.addDates')}
            </Pressable>
          </div>
        )}
        {open && adding === 'when' && <AddDates g={g} onDone={() => setAdding('')} />}
      </>
    );
  } else if (step === 'groupwhere') {
    body = (
      <>
        <h2 className="fr-where-h"><StrokeText text={t('fr.whereQ')} /></h2>
        {whereT.length ? whereT.map((o) => {
          const d = destinations?.[o.destId] || null;
          const { photo } = placeOf(destinations, [o.destId]);
          const place = d?.city || o.destId;
          const p = totalAt(o.destId, lead.when);
          return (
            <article key={o.id} className="fr-place" aria-labelledby={`fr-gp-${o.id}`}>
              <div className="fr-place-ph">
                <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="fr-place-img"
                  maxWidth={1280} sizes="(min-width: 769px) 640px, 92vw" ratio={[16, 9]} />
                {lead.where?.id === o.id && <span className="fr-place-chip">{t('vr.leads')}</span>}
                <span className="fr-place-t">
                  {d?.country && <small>{d.country}</small>}
                  <b id={`fr-gp-${o.id}`}>{place}</b>
                </span>
              </div>
              <div className="fr-tly">
                <span className="fr-tly-f" aria-hidden="true">{voterFaces(o.voters)}</span>
                <b className="num">{t('fr.nFor', { n: o.voters.length })}</b>
              </div>
              <div className="fr-place-row">
                <span className="fr-fig">
                  <b className="num">{Number.isFinite(p) ? money(p) : t('fr.notYet')}</b>
                  <span>{Number.isFinite(p) && fitsBand(p, g.band) === false ? t('fr.gOver') : t('fr.gEachBedFood')}</span>
                </span>
                <span className="fr-vote">
                  <Pressable className="fr-for" haptic="tick" aria-pressed={Boolean(o.mine)} disabled={!open}
                    aria-label={t('fr.forPlace', { place })} onClick={() => vote('where', o)}>
                    <HouseIcon.check size={18} /><span aria-hidden="true">{t('fr.for')}</span>
                  </Pressable>
                </span>
              </div>
            </article>
          );
        }) : (
          <StateScreen className="fr-state" picture={{ main: HouseIcon.pin, small: HouseIcon.plus }} line={t('fr.noPlace')}
            action={open ? { label: t('tg.addPlace'), onClick: () => setAdding('where'), haptic: 'tick' } : null} />
        )}
        {open && whereT.length > 0 && (
          <div className="fr-where-acts">
            <Pressable className="fr-quiet-pill" haptic="tick" aria-haspopup="dialog" onClick={() => setAdding('where')}>
              <HouseIcon.plus size={18} />{t('tg.addPlace')}
            </Pressable>
          </div>
        )}
        {adding === 'where' && (
          <ProposeSheet destinations={destinations} title={t('tg.addPlace')} taken={whereT.map((o) => o.destId)}
            add={(destId) => togetherActions.addOption(g.id, { kind: 'where', destId })} onClose={() => setAdding('')} />
        )}
      </>
    );
  } else if (step === 'groupdone') {
    const d = placeId ? destinations?.[placeId] : null;
    if (!d || !lead.when) {
      body = (
        <StateScreen className="fr-state" picture={{ main: lead.when ? HouseIcon.pin : HouseIcon.whenDates, small: HouseIcon.check }} line={t('fr.gFirstLine')}
          action={{ label: t(lead.when ? 'fr.gToWhere' : 'fr.gToWhen'), onClick: () => onView(lead.when ? 'groupwhere' : 'groupwhen', g.id), haptic: 'tick' }} />
      );
    } else {
      const { photo } = placeOf(destinations, [placeId]);
      const total = totalAt(placeId, lead.when);
      const nights = nightsBetween(lead.when.start, lead.when.end);
      // Book for n, then the trip it made (as before: Open trip once booked).
      const book = () => runBook(() => togetherActions.book(g, {
        destId: placeId, city: d.city, country: d.country, start: lead.when.start, end: lead.when.end,
      }));
      body = (
        <>
          <div className="fr-place-ph fr-done-ph">
            <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d.city} iso2={d.iso2} className="fr-place-img"
              maxWidth={1280} sizes="(min-width: 769px) 640px, 92vw" ratio={[4, 5]} />
            <span className="fr-place-t">
              {d.country && <small>{d.country}</small>}
              <b>{d.city}</b>
            </span>
          </div>
          <dl className="fr-sum3">
            <div>
              <dt className="sr-only">{t('fr.stepWhen')}</dt>
              <dd><b className="num">{fmtShort(lead.when.start, lead.when.end, lang, t('friends.dateJoin'))}</b>
                <small>{t('tg.nightsN', { n: nights })}</small></dd>
            </div>
            <div className="is-who">
              <dt className="sr-only">{t('fr.stepWho')}</dt>
              <dd><span className="fr-sum3-f" aria-hidden="true">
                {joined.map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name} emoji={m.emoji} size="s" />)}
              </span>
                <small>{joined.length === g.members.length ? t('fr.allNIn', { n: countWord(t, joined.length) }) : t('fr.nOfMIn', { n: joined.length, m: g.members.length })}</small></dd>
            </div>
            <div className="is-eur">
              <dt className="sr-only">{t('tg2.aPersonTrip')}</dt>
              <dd><b className="num">{Number.isFinite(total) ? money(total) : t('fr.notYet')}</b>
                <small>{Number.isFinite(total) && fitsBand(total, g.band) === false ? t('fr.gOver') : t('fr.gEachBedFood')}</small></dd>
            </div>
          </dl>
          <ol className="fr-nxs">
            {/* G12 L15 seam: the leading place and dates priced as whole
                trips in Plan, the group's band as a guide. */}
            {open && (
              <li className="is-cur">
                <Pressable className="fr-nx" haptic="tick" onClick={() => planGroupTrip(g, {
                  destId: placeId, iso2: d.iso2 || '', name: d.city || '',
                  start: lead.when.start, end: lead.when.end,
                })}>
                  <i aria-hidden="true" />
                  <span className="fr-nx-t"><b>{t('tg.planIt')}</b><small>{t('fr.nxPlanLine')}</small></span>
                  <span className="fr-nx-end">{t('fr.nxOpen')}<ChevronRightIcon size={14} /></span>
                </Pressable>
              </li>
            )}
            {onSettle && <GroupCosts g={g} onOpen={onSettle} />}
          </ol>
          {g.bookedPlanId ? (
            <div className="fr-circle-foot fr-done-foot">
              <Button variant="primary" go block haptic="tick" onClick={() => onOpenTripPlan?.(g.bookedPlanId)}>{t('saved.openTrip')}</Button>
            </div>
          ) : isOwner ? (
            <div className="fr-circle-foot fr-done-foot">
              <Button variant="primary" go block haptic="confirm" className="fr-gbook" loading={bookState === 'working'}
                state={bookState === 'failed' ? 'failed' : null} onClick={book}>
                {bookState === 'failed' ? t('fr.tryAgain') : t('tg.bookFor', { n: joined.length })}
              </Button>
              {bookState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
            </div>
          ) : null}
        </>
      );
    }
  } else {
    body = <GroupWho g={g} me={me} pending={pending} onGone={() => onView('home')} />;
  }

  return (
    <CircleRoute c={{ id: g.id, name: g.title, members: g.members }} step={step} route={GROUP_ROUTE} className="fr-gtrip"
      onView={onView} headRef={headRef} onBack={onBack}>
      {body}
      {fail && <p className="fr-line-fail" role="alert">{fail}</p>}
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
    </CircleRoute>
  );
}

/** Who: the ring of faces (joined ticked, invited open), My limit and the
 *  group's band as two facts; an invitation's "I am in" and "Not for me". */
function GroupWho({ g, me, pending, onGone }) {
  const { t } = useI18n();
  const [sheet, setSheet] = useState(false);
  const limitRef = useRef(null);
  const [joinState, runJoin] = useSend();
  const mine = g.members.find((m) => m.userId === me) || null;
  const people = [...(mine ? [mine] : []), ...g.members.filter((m) => m.userId !== me)];
  const n = people.length;
  const inN = people.filter((m) => m.status === 'joined').length;
  const joined = mine?.status === 'joined';
  const invited = mine?.status === 'invited';
  const owner = g.members.find((m) => m.userId === g.ownerId) || null;
  const band = g.band || {};
  // "Not for me" leaves after the undo line (a delayed commit, as a circle).
  const decline = () => pending.hold(`group:${g.id}`, () => togetherActions.respondGroup(g.id, false).then(() => onGone?.()),
    t('fr.declinedInvite', { name: owner ? firstName(owner.name) : g.title }), t('fr.failLine'));
  return (
    <>
      <div className="fr-who" style={{ '--who-n': n }}>
        <span className="fr-who-line" aria-hidden="true" />
        <p className="fr-who-ctr">
          <b className="num">{inN}</b>
          <span>{t('fr.ofIn', { total: n })}</span>
        </p>
        <ul className="fr-who-l" aria-label={t('fr.stepWho')}>
          {people.map((m, i) => {
            const a = (i / Math.max(n, 1)) * 2 * Math.PI - Math.PI / 2;
            const at = { left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 40 * Math.sin(a)}%` };
            const st = m.status === 'joined' ? 'in' : 'open';
            return (
              <li key={m.userId} className={`fr-who-p is-${st}`} style={at}>
                <span className="fr-who-face">
                  <Face id={m.userId} me={me} name={m.name} emoji={m.emoji} size="m" state={st === 'open' ? 'open' : ''} />
                  {st === 'in' && <span className="fr-who-mark is-in" aria-hidden="true"><HouseIcon.check size={12} /></span>}
                </span>
                <b>{m.userId === me ? t('tg.you') : firstName(m.name)}</b>
                <span className="sr-only">{st === 'in' ? t('fr.whoIn') : t('fr.whoAsked')}</span>
              </li>
            );
          })}
        </ul>
      </div>

      {joined && (
        <div className="fr-facts">
          <Pressable ref={limitRef} className="fr-fact is-btn" haptic="tick" aria-haspopup="dialog" onClick={() => setSheet(true)}>
            <i aria-hidden="true"><HouseIcon.coin size={20} /></i>
            <small>{t('fr.myLimit')}</small>
            <b className="num">{Number.isFinite(g.myBudget) ? money(g.myBudget) : t('fr.set')}</b>
          </Pressable>
          <span className="fr-fact">
            <i aria-hidden="true"><HouseIcon.whoGroup size={20} /></i>
            <small>{t('fr.gBand')}</small>
            <b className="num">{band.ready ? money(band.top) : t('tg.budgetsSet', { n: band.set || 0, m: 3 })}</b>
          </span>
        </div>
      )}
      {joined && <p className="fr-youin" role="status"><HouseIcon.check size={16} /><span>{t('fr.youIn')}</span></p>}

      {invited && (
        <div className="fr-circle-foot fr-join">
          <p className="fr-youin" role="status">{t('fr.circleAsks', { name: owner ? firstName(owner.name) : g.title })}</p>
          <Button variant="primary" go block haptic="confirm" loading={joinState === 'working'} state={joinState === 'failed' ? 'failed' : null}
            onClick={() => runJoin(() => togetherActions.respondGroup(g.id, true))}>
            {joinState === 'failed' ? t('fr.tryAgain') : t('fr.iAmIn')}
          </Button>
          <span className="fr-join-q">
            <Pressable className="fr-quiet-btn" haptic="tick" onClick={decline}>{t('fr.notForMe')}</Pressable>
          </span>
          {joinState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
        </div>
      )}
      {sheet && <BudgetSheet g={g} onClose={() => { setSheet(false); limitRef.current?.focus?.(); }} />}
    </>
  );
}

/** My limit for a group trip: today's field (setBudget), private to you. */
function BudgetSheet({ g, onClose }) {
  const { t } = useI18n();
  const [value, setValue] = useState(Number.isFinite(g.myBudget) ? String(g.myBudget) : '');
  const [error, setError] = useState('');
  const [state, run, reset] = useSend();
  const save = async (e) => {
    e?.preventDefault?.();
    const v = Math.round(Number(value.replace(/[^0-9]/g, '')));
    if (!(v >= 1 && v <= 99999)) { setError(t('fr.limitBad')); return; }
    setError('');
    if (!(await run(() => togetherActions.setBudget(g.id, v)))) setError(t('fr.failLine'));
  };
  return (
    <SheetShell title={t('fr.myLimit')} labelId="fr-glimit-h" width={440} className="fr-limit" onClose={onClose}>
      <form className="fr-pay" onSubmit={save} noValidate>
        <p className="fr-limit-l" id="fr-glimit-d">{t('fr.limitLine')}</p>
        <div className="fr-field">
          <label className="sr-only" htmlFor="fr-glimit-in">{t('tg2.yourMaxTrip')}</label>
          <input id="fr-glimit-in" type="text" inputMode="numeric" value={value} maxLength={6} placeholder={money(500)}
            aria-describedby="fr-glimit-d" aria-invalid={error ? true : undefined}
            onChange={(e) => { setValue(e.target.value); setError(''); if (state) reset(); }} />
          <MiniButton state={state} doneLabel={t('fr.saved')} haptic="confirm" onClick={save}>{t('tg.save')}</MiniButton>
        </div>
        {error && <p className="fr-line-fail" role="alert">{error}</p>}
      </form>
    </SheetShell>
  );
}

/** Add dates to the When poll: two days and Add (addOption, same call). */
function AddDates({ g, onDone }) {
  const { t } = useI18n();
  const [w, setW] = useState({ start: '', end: '' });
  const [state, run] = useSend();
  const ok = w.start && w.end > w.start;
  const add = async (e) => {
    e?.preventDefault?.();
    if (!ok) return;
    if (await run(() => togetherActions.addOption(g.id, { kind: 'when', start: w.start, end: w.end }))) onDone();
  };
  return (
    <form className="fr-gadd" onSubmit={add}>
      <label className="fr-field">
        <span className="fr-gadd-l">{t('tg.from')}</span>
        <input type="date" autoFocus value={w.start} onChange={(e) => setW((x) => ({ ...x, start: e.target.value }))} />
      </label>
      <label className="fr-field">
        <span className="fr-gadd-l">{t('tg.until')}</span>
        <input type="date" value={w.end} min={w.start || undefined} onChange={(e) => setW((x) => ({ ...x, end: e.target.value }))} />
      </label>
      <MiniButton state={state} doneLabel={t('fr.saved')} haptic="confirm" disabled={!ok} onClick={add}>{t('tg.addDates')}</MiniButton>
      {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
    </form>
  );
}

/** A new group trip: a title and the friends to ask. */
export function NewGroup({ back, headRef, onCreated }) {
  const { t } = useI18n();
  const s = useTogether();
  const friends = s.links.filter((l) => l.kind === 'friend');
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toggle = (id) => setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const create = async (e) => {
    e.preventDefault();
    if (!title.trim() || !picked.size) return;
    setBusy(true);
    try { onCreated(await togetherActions.createGroup(title.trim(), [...picked])); } catch { setError(t('friends.unavailable')); } finally { setBusy(false); }
  };
  return (
    <div className="tg-page">
      <div className="tg-head is-sub">{back}<h1 className="tg-h1" ref={headRef} tabIndex={-1} data-focus-quiet="">{t('tg.newGroup')}</h1></div>
      <form className="tg-new" onSubmit={create}>
        <label className="tg-hand">
          <span className="tg-label">{t('tg.groupName')}</span>
          <input type="text" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="tg-pick" role="group" aria-label={t('friends.title')}>
          {friends.map((l) => (
            <Chip key={l.userId} selected={picked.has(l.userId)} onClick={() => toggle(l.userId)}>{nameOf(l)}</Chip>
          ))}
        </div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div><Button type="submit" variant="primary" loading={busy} disabled={!title.trim() || !picked.size}>{t('tg.create')}</Button></div>
      </form>
    </div>
  );
}

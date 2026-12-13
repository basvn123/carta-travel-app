import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CameraIcon } from '../../components/Icons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { Button } from '../../components/ui/index.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { useMedia } from '../../browse/settings/settingsBits.jsx';
import { formatMoney } from '../../lib/money.js';
import { circleLink } from '../../auth/circles.js';
import { rankProposals } from '../../lib/circles/rank.js';
import { bestWindow } from '../../lib/circles/window.js';
import { useTogether } from '../useTogether.js';
import { usePlaceNames } from '../PlaceName.jsx';
import { placeOf, airportsOf } from '../vrienden.js';
import { firstName, fmtShort, dateLocale } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { SubHead } from '../ui/SubHead.jsx';
import { PaperHorizon, horizonOf } from '../ui/PaperHorizon.jsx';
import { useCircleDecided } from './circleDecided.js';
import { paidBars, tripsOf, tripFigure } from './hubFacts.js';
import { useCircleCover, useHubLedger, readCover } from './hubData.js';
import { useCircleFares } from './useCircleFares.js';
import { useCirclePlan } from './circlePlans.js';
import { useGroupPricer } from './useGroupPricer.js';
import { leadOf } from './whereView.js';
import { planFacts, planTiles, planStep, ticketSteps } from './nextStep.js';
import { CircleCosts } from './CircleCosts.jsx';
import { PlanTiles } from './PlanTiles.jsx';
import { HubTrip } from './HubTrip.jsx';
import { HubStyle } from './HubStyle.jsx';
import { GroupStylePage } from './GroupStylePage.jsx';
import { ChatGlyph, ReceiptGlyph } from './hubGlyphs.jsx';
import { usePhotoTop } from './photoTop.js';
import { styleName as styleNameOf } from '../../browse/styles/styleBits.jsx';
import '../../styles/92-friends-r4-hub.css';
import '../../styles/95-friends-r5-hub.css';

/**
 * A group's page (K1, Friends round 5, comp v13 boards B1 and B2; owner
 * notes 67 c to 67 n, 68 a, 68 b and 69). A trip in the making, top to
 * bottom on the sand:
 *
 *   the photo      to the very top edge, under the status bar (the top
 *                  inset; photoTop.js tints an iPhone browser's own strip);
 *                  the group's own photo (085), else the leading place's,
 *                  else the drawn paper horizon. Back, Foto (a camera) and
 *                  "..." on it; the name, the faces and "<n> mensen" under it
 *   two buttons    Vraag mee (opens Wie, where the group asks people along)
 *                  and Chat with its unread count (props.onOpenChat, lane C)
 *   Plan een reis  "stap x van 5", a five part bar and the tile grid
 *                  (PlanTiles: Wie and Wanneer, Waar wide, Reis and Klaar;
 *                  a locked step already shows what comes). Each tile opens
 *                  its step; the one that waits on you wears the terracotta
 *                  edge (round 4's NextDock line merged into the tiles)
 *   Stijl          the group's style, its Akkoord (HubStyle, 086)
 *   Jullie reis    a ticket that fills as the group decides, its one button
 *                  to the first open step (HubTrip)
 *   Kosten         compact: the figure or "Nog geen kosten", your balance,
 *                  and the add row (CircleCosts embed="add")
 *   Jullie reizen  the group's trips, coming and earlier, with their facts
 *   Samen bewaard  the places the group proposed, as photos
 *
 * No row scrolls sideways at any width (owner note 67 c). From 1024 px the
 * photo stands on the left with the two buttons and the style beside it.
 */

function money(cents) {
  return formatMoney((Number(cents) || 0) / 100, { precision: 'cents' });
}

function listNames(names, lang) {
  try { return new Intl.ListFormat(dateLocale(lang), { type: 'conjunction' }).format(names); } catch { return names.join(', '); }
}

function monthOf(iso, lang) {
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(dateLocale(lang), { month: 'long', timeZone: 'UTC' }).format(d);
}

/* The photo: an own photo, a catalogue place's licensed photo, or the paper horizon. */
function coverImage(cover, destinations, fallbackId) {
  if (cover.photo) return { own: cover.photo };
  const id = cover.place || fallbackId;
  const d = id ? destinations?.[id] : null;
  return d?.image?.url ? { dest: d } : null;
}
function Cover({ img, variant, className }) {
  if (img?.own) return <img className={className} src={img.own} alt="" />;
  if (img?.dest) {
    const d = img.dest;
    return <HeroImage url={d.image.url} image={d.image} city={d.city} iso2={d.iso2} className={className} maxWidth={1600} sizes="(min-width: 1024px) 60vw, 100vw" />;
  }
  return <PaperHorizon variant={variant} className={className} />;
}

/* "€ 1.284,60" with the cents small, as Reizen's Kosten draws a total. */
function BigMoney({ cents }) {
  const text = money(cents);
  const m = /^(.*\d)([.,]\d{2})(\D*)$/.exec(text);
  return m
    ? <span className="f3-hub-fig num">{m[1]}<small>{m[2]}</small>{m[3]}</span>
    : <span className="f3-hub-fig num">{text}</span>;
}

export function CircleHub({ circleId, onView, headRef, destinations, costs = null, onOpenTripPlan, onOpenChat = null, chatUnread = 0 }) {
  const { t, lang } = useI18n();
  const s = useTogether();
  const c = s.circles.find((x) => x.id === circleId) || null;
  const me = s.userId;
  const ledger = useHubLedger(c);
  const cover = useCircleCover(c ? c.id : '');
  const decided = useCircleDecided(c ? c.id : '');
  const joined = useMemo(() => (c ? c.members.filter((m) => m.status === 'joined') : []), [c]);
  const ids = useMemo(() => joined.map((m) => m.userId), [joined]);
  const ranked = useMemo(() => (c ? rankProposals(c.proposals, c.votes, { me }) : []), [c, me]);
  const win = useMemo(() => (c ? bestWindow(c.availability, ids, { minNights: 1 }) : null), [c, ids]);
  // Lane G: the land part from the group's style (086), the same for every member.
  const plan = useCirclePlan(c ? c.id : '', me);
  // The leading place as the steps read it: the owner's pick among a tie first (086).
  const lead = useMemo(() => leadOf(ranked, plan.chosenId), [ranked, plan.chosenId]);
  const leadList = useMemo(() => (lead ? [lead] : []), [lead]);
  // Your own fare to the leading place, for Reis's word once Waar stands (lazy: only once a place and days stand).
  const fares = useCircleFares(c, win, leadList, destinations, Boolean(lead && win));
  const groupCosts = useGroupPricer(c, plan, win, destinations, costs);
  const name = usePlaceNames(destinations, [...(c ? c.proposals.map((p) => p.destId) : []), ...ledger.trips.map((x) => x.place)]);
  const wide = useMedia('(min-width: 1024px)');
  const [menu, setMenu] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [note, setNote] = useState('');
  const moreRef = useRef(null);
  const fotoRef = useRef(null);
  const back = () => onView('home');
  const firstPlace = c ? (lead || c.proposals[0])?.destId || null : null;
  const img = c ? coverImage(cover, destinations, firstPlace) : null;
  usePhotoTop(Boolean(img));

  if (!c) {
    return (
      <div className="tg-page vr-page fr-page fr-sub-page f3-hub">
        <div className="vr-wash" aria-hidden="true" />
        <SubHead headRef={headRef} title={t('vr.circleGone')} onBack={back} />
      </div>
    );
  }

  const nameOf = (uid) => {
    if (uid === me) return t('vr.you');
    const m = c.members.find((x) => x.userId === uid);
    return firstName(m?.name || m?.handle || '');
  };
  const person = (uid) => {
    const m = c.members.find((x) => x.userId === uid);
    return m ? { id: uid, name: nameOf(uid), face: m.name || m.handle || '', emoji: m.emoji || '' } : null;
  };
  const isMember = c.ownerId === me || c.myStatus === 'joined';
  const isOwner = c.ownerId === me;

  /* ---- Kosten: the figure, your balance, who paid what (desktop) */
  const people = joined.map((m) => ({ id: m.userId, name: nameOf(m.userId), face: m.name || m.handle }));
  for (const uid of Object.keys(ledger.paidBy || {})) {
    if (!people.some((p) => p.id === uid)) {
      const m = c.members.find((x) => x.userId === uid);
      people.push({ id: uid, name: nameOf(uid), face: m?.name || '', gone: !m });
    }
  }
  const bars = paidBars(people, ledger.paidBy).sort((a, b) => b.cents - a.cents);
  const bal = Math.round(Number(ledger.myBalanceCents) || 0);
  const showCosts = ledger.ready && !ledger.missing;
  const anyCost = ledger.totalCents > 0;

  /* ---- Plan een reis and Jullie reis */
  const leadName = lead ? name(lead.destId) : '';
  const leadPhoto = lead ? placeOf(destinations, [lead.destId]).photo?.image || null : null;
  const myFare = fares.rows[0]?.fares?.[me];
  const priced = lead ? groupCosts?.get?.(lead.destId) : null;
  const dayEur = priced?.dayEur;
  const figure = lead && win ? tripFigure({ fare: Number.isFinite(myFare) ? myFare : null, dayEur: Number.isFinite(dayEur) ? dayEur : null, day: priced?.day || null, nights: win.nights }) : null;
  // 086's deadline and closing live on the plan; the store's circle may not carry them.
  const withClock = { ...c, voteEndsAt: plan.voteEndsAt || c.voteEndsAt || null, votesClosedAt: plan.votesClosedAt || c.votesClosedAt || null };
  const facts = planFacts(withClock, me, { lead, leadName, win, decided: Boolean(decided.planId), chosen: Boolean(plan.chosenId), figure });
  const tiles = planTiles(facts);
  const step = planStep(tiles);
  const oks = plan.styleOks || {};
  const agreedN = plan.style ? joined.filter((m) => m.userId === c.ownerId || oks[m.userId] === plan.styleRev).length : 0;
  const ticket = ticketSteps(facts, { has: plan.has086, set: Boolean(plan.style), agreed: agreedN, of: joined.length });
  const meMember = c.members.find((m) => m.userId === me) || null;
  const codes = lead ? { from: meMember?.homeAirport || '', to: airportsOf(destinations?.[lead.destId], lead.destId)[0] || '' } : null;
  const faceOf = (m) => ({ id: m.userId, name: m.name || m.handle || '', emoji: m.emoji || '' });
  const invited = c.members.filter((m) => m.status === 'invited');
  const faces = { joined: joined.map(faceOf), invited: invited.map(faceOf) };
  const headCount = joined.length + invited.length;

  /* ---- Jullie reizen */
  const today = new Date().toISOString().slice(0, 10);
  const trips = tripsOf(ledger.trips, today);
  const thisYear = today.slice(0, 4);
  const tripPhoto = (x) => x.photo || placeOf(destinations, [x.place])?.photo?.image || null;
  const j = t('friends.dateJoin');

  /* ---- Samen bewaard */
  const saved = [...c.proposals].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

  const shareCircle = async () => {
    setMenu(false);
    const url = circleLink(c.id, c.inviteToken);
    try {
      if (navigator.share) { await navigator.share({ title: c.name, url }); return; }
      await navigator.clipboard.writeText(url);
      setNote(t('share.copied'));
    } catch (err) { if (err?.name !== 'AbortError') setNote(t('share.copyFailed')); }
  };
  const madeId = decided.planId && decided.planId !== 'mp-circle' ? decided.planId : null;
  const openStep = (view) => onView(view, c.id);
  const unread = Math.max(0, Math.round(Number(chatUnread) || 0));

  const buttons = (
    <div className="f5-acts">
      <Pressable className="f5-act" haptic="tick" onClick={() => openStep('circle')}>
        <HouseIcon.invite size={22} /><span>{t('f5h.askAlong')}</span>
      </Pressable>
      {typeof onOpenChat === 'function' && (
        <Pressable className="f5-act" haptic="tick" onClick={() => onOpenChat()}>
          <ChatGlyph size={22} /><span>{t('f5h.chat')}</span>
          {unread > 0 && <span className="f5-badge num">{unread > 99 ? '99+' : unread}<span className="sr-only">, {t('f5h.unread', { n: unread })}</span></span>}
        </Pressable>
      )}
    </div>
  );
  const styleBlock = (
    <HubStyle c={c} me={me} plan={plan} nameOf={nameOf} onOpen={() => setStyleOpen(true)} onNote={setNote} />
  );

  return (
    <div className={`tg-page vr-page fr-page fr-sub-page f3-hub f4-hub f5-hub${img ? '' : ' is-paper'}`}>
      <div className="f4-top">
        <header className="f3-hub-hero">
          <Cover img={img} variant={horizonOf(c.id)} className="f3-hub-img" />
          {img && <span className="f3-hub-scrim" aria-hidden="true" />}
          <div className="f3-hub-bar">
            <Pressable className="f4-glass f4-back" haptic="tick" onClick={back}>
              <HouseIcon.back size={20} /><span className="f4-back-w">{t('fr.groups')}</span>
            </Pressable>
            <span className="f3-hub-gap" />
            {cover.ready && isMember && (
              <Pressable ref={fotoRef} className="f4-glass f3-hub-foto" haptic="tick" aria-haspopup="dialog" onClick={() => setCoverOpen(true)}>
                <CameraIcon size={19} /><span>{t(img ? 'f3.hubPhoto' : 'f4.pickPhoto')}</span>
              </Pressable>
            )}
            <Pressable ref={moreRef} className="f4-glass f4-disc" haptic="tick" aria-label={t('tg.more')} aria-haspopup="menu" onClick={() => setMenu(true)}>
              <HouseIcon.more size={20} />
            </Pressable>
          </div>
          <div className="f3-hub-id">
            <h1 className="f3-hub-name" ref={headRef} tabIndex={-1} data-focus-quiet="">{c.name}</h1>
            <div className="f3-hub-who">
              <span className="f3-hub-faces" aria-hidden="true">
                {joined.slice(0, 4).map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name || m.handle} size="s" />)}
                {invited.slice(0, Math.max(0, 5 - Math.min(4, joined.length))).map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name || m.handle} size="s" state="open" />)}
              </span>
              <span className="f3-hub-names">{t(headCount === 1 ? 'f5h.people1' : 'f5h.people', { n: headCount })}</span>
            </div>
          </div>
        </header>
        <div className="f4-side">
          {buttons}
          {wide && styleBlock}
        </div>
      </div>

      <section className="f3-hub-sec f4-plan f5-plan" aria-labelledby="f3-hub-plan-h">
        <div className="f3-hub-lbl">
          <h2 id="f3-hub-plan-h">{t('f3.hubPlan')}</h2>
          <span className="f5-stepof">{t('f5h.stepOf', { x: step.at, n: step.of })}</span>
        </div>
        <span className="f5-bar" aria-hidden="true">
          {tiles.map((x, i) => <i key={x.view} className={i < step.at ? 'is-on' : ''} />)}
        </span>
        <PlanTiles tiles={tiles} faces={faces} me={me} photo={leadPhoto} codes={codes} person={person} nameOf={nameOf}
          listNames={(names) => listNames(names, lang)} onOpen={openStep} />
      </section>

      {!wide && styleBlock}

      <div className="f5-lower">
        <HubTrip ticket={ticket} win={win} lead={lead} leadName={leadName} whereWord={{ voted: facts.joined.length - facts.noVotes.length, of: facts.joined.length }}
          styleName={plan.style ? styleNameOf(t, plan.style) : ''} faces={faces.joined} me={me} isOwner={isOwner} madeId={madeId}
          onOpen={openStep} onStyle={() => setStyleOpen(true)} onOpenTripPlan={onOpenTripPlan} />

        {showCosts && (
          <section className="f3-hub-sec f5-costs" aria-labelledby="f3-hub-costs-h">
            <div className="f3-hub-lbl"><h2 id="f3-hub-costs-h">{t('f3.hubCosts')}</h2></div>
            <div className="f5-costs-card">
              <Pressable className="f5-costs-top" haptic="tick" onClick={() => openStep('circlecosts')}>
                <span className="f5-costs-ic" aria-hidden="true"><ReceiptGlyph size={24} /></span>
                <span className="f5-costs-tx">
                  {anyCost
                    ? <><BigMoney cents={ledger.totalCents} /><span className="f3-hub-sub">{t('f3.hubPaidTogether')}</span></>
                    : <b>{t('cst.none')}</b>}
                </span>
                {bal !== 0 && (
                  <span className={`f3-hub-bal ${bal > 0 ? 'is-plus' : 'is-minus'}`}>
                    {t(bal > 0 ? 'f3.hubBalPlus' : 'f3.hubBalMinus', { amount: money(Math.abs(bal)) })}
                  </span>
                )}
                {/* The name is what it shows, then where it leads (axe label-content-name-mismatch). */}
                <span className="sr-only">{t('f3.hubOpenCosts')}</span>
              </Pressable>
              {wide && anyCost && (
                <Pressable className="f4-paid" haptic="tick" onClick={() => openStep('circlecosts')}>
                  {bars.map((b) => (
                    <span key={b.id} className="f4-paid-p">
                      <Face id={b.id} me={me} name={b.face || b.name} size="xs" />
                      <b className="num">{money(b.cents).replace(/[.,]00(?=\D*$)/, '')}</b>
                      <span className="sr-only">{b.name}</span>
                    </span>
                  ))}
                  <span className="sr-only">{t('f3.hubOpenCosts')}</span>
                </Pressable>
              )}
              <CircleCosts c={c} embed="add" destinations={destinations} />
            </div>
          </section>
        )}
        {/* While the ledger loads, Kosten's place is held, so nothing under it jumps (verify_vrienden v4). */}
        {!ledger.ready && !ledger.missing && <div className="f3-hub-sec f5-costs-hold" aria-hidden="true" />}
      </div>

      {trips.length > 0 && (
        <section className="f3-hub-sec" aria-labelledby="f3-hub-trips-h">
          <div className="f3-hub-lbl"><h2 id="f3-hub-trips-h">{t('f3.hubTrips')}</h2></div>
          <div className="f3-hub-trips">
            {trips.map((x) => {
              const ph = tripPhoto(x);
              const year = String(x.start || '').slice(0, 4);
              const chip = x.earlier && year && year !== thisYear ? year : monthOf(x.start, lang);
              const nights = x.nights == null ? '' : t(x.nights === 1 ? 'fr.night1' : 'tg.nightsN', { n: x.nights });
              // With costs the line is what a trip cost each (board D4: "4 nachten, 412 elk");
              // without, its dates, so a trip that is still coming reads as when.
              const facts2 = x.perPersonCents != null
                ? [nights, t('f3.hubEach', { amount: money(x.perPersonCents) })].filter(Boolean).join(', ')
                : [fmtShort(x.start, x.end, lang, j), nights].filter(Boolean).join(', ');
              const place = x.name || name(x.place, x.city) || '';
              return (
                <Pressable key={x.groupId || x.planId} className="f3-hub-trip" haptic="tick" disabled={!x.planId}
                  onClick={() => { if (x.planId) onOpenTripPlan?.(x.planId); }}>
                  <span className="f3-hub-trip-ph">
                    {ph?.url ? <HeroImage url={ph.url} image={ph} className="f3-hub-trip-img" maxWidth={480} sizes="45vw" /> : <PaperHorizon variant={horizonOf(x.groupId || x.planId)} className="f3-hub-trip-img" />}
                    {chip && <span className="f3-hub-chip">{chip}</span>}
                  </span>
                  <b>{place}</b>
                  {facts2 && <span className="f3-hub-sub">{facts2}</span>}
                </Pressable>
              );
            })}
          </div>
        </section>
      )}

      {saved.length > 0 && (
        <section className="f3-hub-sec" aria-labelledby="f3-hub-saved-h">
          <div className="f3-hub-lbl">
            <h2 id="f3-hub-saved-h">{t('f3.hubSaved')}</h2>
            {saved.length > 3 && (
              <Pressable className="f3-hub-more" haptic="tick" onClick={() => openStep('circlevote')}>{t('f3.hubAll', { n: saved.length })}</Pressable>
            )}
          </div>
          <div className="f3-hub-saved">
            {saved.slice(0, 3).map((p) => {
              const { photo } = placeOf(destinations, [p.destId]);
              return (
                <Pressable key={p.id} className="f3-hub-place" haptic="tick" onClick={() => openStep('circlevote')}>
                  <span className="f3-hub-place-ph">
                    {photo?.image?.url
                      ? <HeroImage url={photo.image.url} image={photo.image} className="f3-hub-place-img" maxWidth={640} sizes="(min-width: 1024px) 200px, 45vw" ratio={[1, 1]} />
                      : <PaperHorizon variant={horizonOf(p.id)} className="f3-hub-place-img" />}
                    <Face id={p.createdBy} me={me} name={nameOf(p.createdBy)} size="xs" className="f3-hub-by" />
                  </span>
                  <b>{name(p.destId)}</b>
                </Pressable>
              );
            })}
          </div>
        </section>
      )}

      <span className="vr-live" role="status" aria-live="polite">{note}</span>
      {menu && (
        <MenuSheet title={c.name} labelId="f3-hub-menu-h" onClose={() => { setMenu(false); moreRef.current?.focus?.(); }}>
          <MenuRow icon={<HouseIcon.share size={20} />} onClick={shareCircle}>{t('vr.shareCircle')}</MenuRow>
          {cover.ready && isMember && (
            <MenuRow icon={<HouseIcon.picture size={20} />} onClick={() => { setMenu(false); setCoverOpen(true); }}>{t('f3.hubPhotoTitle')}</MenuRow>
          )}
          {madeId && <MenuRow icon={<HouseIcon.route size={20} />} onClick={() => { setMenu(false); onOpenTripPlan?.(madeId); }}>{t('saved.openTrip')}</MenuRow>}
        </MenuSheet>
      )}
      {coverOpen && (
        <CoverSheet c={c} cover={cover} destinations={destinations} name={name} trips={trips} anchorRef={fotoRef}
          onClose={() => { setCoverOpen(false); fotoRef.current?.focus?.(); }} onNote={setNote} />
      )}
      {styleOpen && plan.has086 && (
        <GroupStylePage c={c} me={me} plan={plan} win={win} lead={lead} placeName={leadName}
          destinations={destinations} onClose={() => setStyleOpen(false)} />
      )}
    </div>
  );
}

/**
 * The group's photo (comp board E3): "Eigen foto", then the photos of the
 * places the group proposed or travelled to; the chosen one ringed and
 * ticked; "Kies deze foto" saves it for everyone in the group.
 */
function CoverSheet({ c, cover, destinations, name, trips, anchorRef, onClose, onNote }) {
  const { t } = useI18n();
  const fileRef = useRef(null);
  const ids = [...new Set([...c.proposals.map((p) => p.destId), ...trips.map((x) => x.place)].filter((id) => destinations?.[id]?.image?.url))];
  const start = cover.photo ? { photo: cover.photo } : cover.place ? { place: cover.place } : { place: ids[0] || null };
  const [pick, setPick] = useState(start);
  const [own, setOwn] = useState(cover.photo || null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const onFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const data = await readCover(f);
    if (!data) { setErr(t('f3.hubPhotoBad')); return; }
    setErr('');
    setOwn(data);
    setPick({ photo: data });
  };
  const save = async () => {
    if (busy || (!pick.place && !pick.photo)) return;
    setBusy(true);
    const ok = await cover.choose({ place: pick.place || null, photo: pick.photo || null });
    setBusy(false);
    if (ok) onClose(); else { onNote(t('fr.failLine')); setErr(t('fr.failLine')); }
  };
  return (
    <SheetShell title={t('f3.hubPhotoTitle')} labelId="f3-cover-h" width={480} className="f3-cover" onClose={onClose} anchorRef={anchorRef}>
      <div className="f3-cover-grid">
        <Pressable className={`f3-cover-tile f3-cover-own${pick.photo ? ' is-on' : ''}`} haptic="tick" aria-pressed={Boolean(pick.photo)}
          onClick={() => { if (own) setPick({ photo: own }); else fileRef.current?.click(); }}>
          <span className="f3-cover-ph">
            {own ? <img src={own} alt="" /> : <span className="f3-cover-up"><HouseIcon.upload size={26} /></span>}
            {pick.photo && <i className="f3-cover-tick" aria-hidden="true"><HouseIcon.check size={12} /></i>}
          </span>
          <b>{t('f3.hubPhotoOwn')}</b>
        </Pressable>
        {ids.map((id) => {
          const d = destinations[id];
          const on = pick.place === id;
          return (
            <Pressable key={id} className={`f3-cover-tile${on ? ' is-on' : ''}`} haptic="tick" aria-pressed={on} onClick={() => setPick({ place: id })}>
              <span className="f3-cover-ph">
                <HeroImage url={d.image.url} image={d.image} className="f3-cover-img" maxWidth={320} sizes="30vw" ratio={[4, 5]} />
                {on && <i className="f3-cover-tick" aria-hidden="true"><HouseIcon.check size={12} /></i>}
              </span>
              <b>{name(id)}</b>
            </Pressable>
          );
        })}
      </div>
      {own && (
        <Pressable className="f3-cover-again" haptic="tick" onClick={() => fileRef.current?.click()}>
          <HouseIcon.upload size={18} /><span>{t('f3.hubPhotoOther')}</span>
        </Pressable>
      )}
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile} />
      {err && <p className="f3-cover-err" role="alert">{err}</p>}
      <Button variant="primary" go block className="f3-cover-go" haptic="confirm" disabled={busy || (!pick.place && !pick.photo)} onClick={save}>
        {t('f3.hubPhotoChoose')}
      </Button>
    </SheetShell>
  );
}

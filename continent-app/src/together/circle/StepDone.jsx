import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { LockIcon } from '../../components/Icons.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { formatMoney } from '../../lib/money.js';
import { prefersReducedMotion, tokenMs } from '../../lib/motion.js';
import { countWord } from '../../planner/finder/finderText.js';
import { togetherActions } from '../useTogether.js';
import { planGroupTrip } from '../signals.jsx';
import { placeOf, drawAllowed } from '../vrienden.js';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { allIn } from './whereView.js';
import { tripChoicesOf } from './groupPricer.js';
import { votesIn } from './votesIn.js';
import { circleCostsGroup } from './circlePlans.js';
import { setCircleDecided } from './circleDecided.js';
import { MissingVotesSheet } from './MissingVotesSheet.jsx';
import { ChatGlyph, ReceiptGlyph } from './hubGlyphs.jsx';
import { usePhotoStrip } from '../ui/usePhotoStrip.js';
import { fallbackSrc } from '../../lib/heroImage.js';
import '../../styles/95-friends-r5-hub.css';

const BookSheet = lazy(() => import('./BookSheet.jsx'));

/**
 * Step 5 of a group, Klaar (K1, Friends round 4, comp v7 V7Klaar; owner
 * note 62 j), and the decided moment.
 *
 * Klaar: the leading place as a stamp, its days and who is in, what it costs
 * each, then the owner's "Maak de reis". The pill opens only when the vote is
 * in (votesIn.js): every joined member voted, or voting is closed (the owner
 * closed it, or the deadline passed; migration 086). Until then the stamp
 * wears its postmark lock, the pill wears a lock, and a tap opens
 * MissingVotesSheet with the faces of who still owes, "Vraag ze" and, for
 * the owner, "Stemmen sluiten". A member who is not the owner reads who
 * makes the trip, and can open the same sheet to ask the others.
 *
 * Besloten (round 5, comp v13 H; owner notes 67 m and 68 c): once the trip
 * is made, the pill's circle floods the screen in terracotta (`--dur-flood`)
 * and recedes off Besloten. With 081 the made trip is stored on the circle,
 * so Besloten stands after a reload too; a member who opens it for the first
 * time on this device sees the flood once too (never on a deep link's first
 * paint, never with reduced motion: then it is the end state). The flood is
 * portalled to the body: the panel carries a transform, which made a fixed
 * layer inside it fixed to the panel's scrolled content, off screen (67 m).
 *   the photo        to the top edge, back to the group's page, "...", the
 *                    BESLOTEN stamp, the place, the days and the faces
 *   Open het reisplan  the made trip (a real plan)
 *   four sand tiles, an icon and a name, no subline (68 c):
 *     Plan de dagen  Plan opens with the circle's answers
 *     Kosten         shares the costs (080 `circle_costs_group`), else the group's Kosten page
 *     Boek je vlucht My trips' Add a booking sheet, on the made trip
 *     Chat           the group's chat with its unread count (onOpenChat, lane C)
 */
const MOCK_PLAN = 'mp-circle';
const SEEN_KEY = 'viantra.r5.decidedSeen';
const seenAll = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { return []; } };
const markSeen = (id) => { try { const a = seenAll(); if (!a.includes(id)) localStorage.setItem(SEEN_KEY, JSON.stringify([...a, id].slice(-50))); } catch { /* private mode */ } };

export function StepDone({ c, me, lead, name, win, joined, destinations, costs, avgFor, isOwner, plan, decided = null, madeId = null, onView, onOpenTripPlan, onNote, onMade, onOpenChat = null, chatUnread = 0 }) {
  const { t, lang } = useI18n();
  const [phase, setPhase] = useState(decided?.planId ? 'decided' : '');
  const [made, setMade] = useState(decided?.planId || null);
  const [flood, setFlood] = useState(false);
  const [menu, setMenu] = useState(false);
  const [costState, setCostState] = useState('');
  const [book, setBook] = useState(false);
  const [missing, setMissing] = useState(false);
  const makeRef = useRef(null);
  const moreRef = useRef(null);
  const headRef = useRef(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  // The flood, once: it grows from the pill's place, then recedes off Besloten.
  const playFlood = () => {
    if (prefersReducedMotion()) return;
    clearTimeout(timer.current);
    setFlood(true);
    timer.current = setTimeout(() => setFlood(false), tokenMs('--dur-flood', 550) + tokenMs('--dur-3', 320) + 60);
  };
  // Arrival: the first Besloten this device shows for the circle floods once,
  // never on a deep link's first paint (drawAllowed) and never twice.
  const arrive = () => {
    if (!c?.id) return;
    const seen = seenAll().includes(c.id);
    markSeen(c.id);
    if (!seen && drawAllowed()) playFlood();
  };
  useEffect(() => {
    if (decided?.planId && !made) { setMade(decided.planId); setPhase('decided'); arrive(); }
  }, [decided?.planId]); // eslint-disable-line react-hooks/exhaustive-deps -- once the stored trip arrives
  useEffect(() => {
    if (phase === 'decided' && decided?.planId && made === decided.planId) arrive();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- a circle that opens on Besloten
  // Besloten's photo runs to the top: the status bar strip wears its own top tone while it shows.
  const heroRef = useRef(null);
  const heroUrl = lead ? placeOf(destinations, [lead.destId]).photo?.image?.url || '' : '';
  const tone = usePhotoStrip(heroUrl ? fallbackSrc(heroUrl, 120) : '', heroRef, phase === 'decided');
  // StepPage's own head steps aside for the photo; the place's name takes the focus.
  useEffect(() => {
    if (phase !== 'decided') return;
    // Besloten starts at its photo, not where Make the trip stood (the page was scrolled to the pill).
    const scroller = headRef.current?.closest('.tg-panel');
    if (scroller) scroller.scrollTop = 0;
    const a = document.activeElement;
    if (!a || a === document.body || a.closest?.('.f4s-head')) headRef.current?.focus?.({ preventScroll: true });
  }, [phase]);

  if (!lead) {
    return (
      <StateScreen className="fr-state" picture={{ main: HouseIcon.pin, small: HouseIcon.check }} line={t('fr.noPlace')}
        action={{ label: t('fr.stepWhere'), onClick: () => onView('circlevote', c.id), haptic: 'tick' }} />
    );
  }
  if (!win) {
    return (
      <StateScreen className="fr-state" picture={{ main: HouseIcon.whenDates, small: HouseIcon.check }} line={t('fr.datesFirstLine')}
        action={{ label: t('vr.datesFirst'), onClick: () => onView('circledates', c.id), haptic: 'tick' }} />
    );
  }

  const place = name(lead.destId);
  const d = destinations?.[lead.destId] || null;
  const { photo } = placeOf(destinations, [lead.destId]);
  const money = (v) => formatMoney(v, { locale: lang, precision: 'whole' });
  const dayEur = costs?.get?.(lead.destId)?.dayEur;
  const each = allIn({ fare: avgFor(lead.id), dayEur: Number.isFinite(dayEur) ? dayEur : null, nights: win.nights });
  const day = (iso, opts) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { timeZone: 'UTC', ...opts }).format(new Date(`${iso}T12:00:00Z`));
  const oneMonth = win.start.slice(0, 7) === win.end.slice(0, 7);
  const nightsText = t(win.nights === 1 ? 'fr.night1' : 'tf.cmp.same.nights', { n: win.nights });
  const span = oneMonth
    ? t('plan.dateRange', { a: day(win.start, { day: 'numeric' }), b: day(win.end, { day: 'numeric' }) })
    : t('plan.dateRange', { a: day(win.start, { day: 'numeric', month: 'short' }), b: day(win.end, { day: 'numeric', month: 'short' }) });
  const month = day(win.start, { month: 'long' });
  const fullSpan = oneMonth ? `${span} ${month}` : span;
  const n = joined.length;
  const everyone = n === c.members.length;
  const stored = made || madeId;
  const realPlan = stored && stored !== MOCK_PLAN;
  // Before 080 is read (plan.ready false) the gate counts votes alone.
  const gate = votesIn({ members: c.members, votes: c.votes, closedAt: plan.votesClosedAt, endsAt: plan.voteEndsAt });
  const owner = c.members.find((m) => m.userId === c.ownerId) || null;

  const make = async () => {
    if (!gate.open) { setMissing(true); return; }
    setPhase('working');
    try {
      // Lane G: the trip carries the group's style (party, bed, table, extras, way, label).
      const choices = plan.has086 ? tripChoicesOf(plan.style, joined.length, { circleId: c.id, groupName: c.name }) : null;
      const planId = await togetherActions.makeCircleTrip(c, { destId: lead.destId, city: d?.city || place, country: d?.country || '', start: win.start, end: win.end, choices });
      setMade(planId || MOCK_PLAN);
      onMade?.(planId || MOCK_PLAN);
      // 081: remember the made trip on the circle; a failed write only means
      // step 5 shows again after a reload, so the moment goes on.
      if (decided?.ready) { try { await setCircleDecided(c.id, planId || MOCK_PLAN); } catch { /* shown again as step 5 */ } }
      onNote(t('vr.madeTrip'));
      markSeen(c.id);
      setPhase('decided');
      playFlood();
    } catch {
      setPhase('failed');
    }
  };
  // Plan opens with the circle's answers (place, dates, who goes), as the Plan door's circle card does.
  const planDays = () => planGroupTrip(
    { id: c.id, title: c.name, members: c.members, band: null, kind: 'circle' },
    { destId: String(lead.destId), iso2: d?.iso2 || '', name: place, start: win.start, end: win.end },
  );
  const shareCosts = async () => {
    setCostState('working');
    try {
      await circleCostsGroup(c.id, stored);
      setCostState('done');
      if (realPlan) onOpenTripPlan?.({ id: stored, tab: 'costs' });
    } catch {
      setCostState('failed');
    }
  };

  const faces = (size) => joined.map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name} emoji={m.emoji} size={size} />);

  // The flood sits on the body, over everything: the panel's transform would
  // pin a fixed layer to its scrolled content (owner note 67 m).
  const floodLayer = flood && typeof document !== 'undefined'
    ? createPortal(<div className="fr-flood f5-flood" aria-hidden="true" />, document.body)
    : null;

  if (phase === 'decided') {
    const unread = Math.max(0, Math.round(Number(chatUnread) || 0));
    const toHub = () => onView('circlehub', c.id);
    const costsTile = plan.ready
      ? {
        key: 'costs', icon: <ReceiptGlyph size={24} />, title: t('f3.hubCosts'), busy: costState === 'working',
        mark: costState === 'working' ? <span className="fr-mini-spin" /> : costState === 'done' ? <HouseIcon.check size={16} /> : null,
        onClick: costState === 'working' ? undefined : shareCosts,
      }
      : { key: 'costs', icon: <ReceiptGlyph size={24} />, title: t('f3.hubCosts'), onClick: () => onView('circlecosts', c.id) };
    const tiles = [
      { key: 'plan', icon: <HouseIcon.calendar size={24} />, title: t('f5h.planDays'), onClick: planDays },
      costsTile,
      { key: 'book', icon: <HouseIcon.flight size={24} />, title: t('f5h.bookFlight'), onClick: () => setBook(true), dialog: true },
      ...(typeof onOpenChat === 'function'
        ? [{ key: 'chat', icon: <ChatGlyph size={24} />, title: t('f5h.chat'), onClick: () => onOpenChat(), badge: unread }]
        : []),
    ];
    return (
      <>
        <section className={`f5-dec${flood ? ' is-arriving' : ''}`} aria-labelledby="f5-dec-h">
          <header className="f5-dec-hero" ref={heroRef} style={tone ? { '--fv-tone': tone } : undefined}>
            <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="f5-dec-img"
              maxWidth={1600} sizes="(min-width: 1024px) 60vw, 100vw" ratio={[390, 400]} />
            <span className="f5-dec-scrim" aria-hidden="true" />
            <div className="f5-dec-bar">
              <Pressable className="f4-glass f4-disc" haptic="tick" aria-label={t('f4.backTo', { name: c.name })} onClick={toHub}>
                <HouseIcon.back size={20} />
              </Pressable>
              <span className="f3-hub-gap" />
              <Pressable ref={moreRef} className="f4-glass f4-disc" haptic="tick" aria-label={t('tg.more')} aria-haspopup="menu" onClick={() => setMenu(true)}>
                <HouseIcon.more size={20} />
              </Pressable>
            </div>
            <span className="f5-stamp" aria-hidden="true">{t('fr.decided')}</span>
            <div className="f5-dec-id">
              <h1 className="f5-dec-name" id="f5-dec-h" ref={headRef} tabIndex={-1} data-focus-quiet="">
                <span className="sr-only">{t('fr.decided')}: </span>{place}
              </h1>
              <p className="f5-dec-line">
                <span className="num">{fullSpan}</span>
                <span className="f5-dec-faces" aria-hidden="true">{faces('s')}</span>
                <span className="sr-only">{everyone ? t('fr.allNIn', { n: countWord(t, n) }) : t('fr.nOfMIn', { n, m: c.members.length })}</span>
              </p>
            </div>
          </header>
          {realPlan && (
            <Pressable className="f5-dec-go" haptic="tick" onClick={() => onOpenTripPlan?.(stored)}>
              <HouseIcon.ticket size={22} /><span>{t('f5h.openPlan')}</span>
            </Pressable>
          )}
          <ul className="f5-dec-tiles">
            {tiles.map((x) => (
              <li key={x.key}>
                <Pressable className={`f5-dt is-${x.key}`} haptic="tick" aria-busy={x.busy || undefined} aria-haspopup={x.dialog ? 'dialog' : undefined} onClick={x.onClick}>
                  <span className="f5-dt-d" aria-hidden="true">{x.mark || x.icon}</span>
                  <b>{x.title}</b>
                  {x.badge > 0 && <span className="f5-badge num">{x.badge > 99 ? '99+' : x.badge}<span className="sr-only">, {t('f5h.unread', { n: x.badge })}</span></span>}
                </Pressable>
              </li>
            ))}
          </ul>
          {costState === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
        </section>
        {menu && (
          <MenuSheet title={place} labelId="f5-dec-menu-h" onClose={() => { setMenu(false); moreRef.current?.focus?.(); }}>
            <MenuRow icon={<HouseIcon.people size={20} />} onClick={() => { setMenu(false); toHub(); }}>{t('f5h.overview')}</MenuRow>
            {realPlan && <MenuRow icon={<HouseIcon.route size={20} />} onClick={() => { setMenu(false); onOpenTripPlan?.(stored); }}>{t('saved.openTrip')}</MenuRow>}
          </MenuSheet>
        )}
        {book && (
          <Suspense fallback={null}>
            <BookSheet plans={[{ id: stored, title: c.name, start: win.start, end: win.end, party: 1,
              stops: [{ id: String(lead.destId), city: d?.city || place, country: d?.country || '', arrive: win.start, nights: win.nights }] }]}
              planId={stored} costs={costs} onClose={() => setBook(false)}
              onTypeIn={(id) => { setBook(false); if (id && id !== MOCK_PLAN) onOpenTripPlan?.(id); }} />
          </Suspense>
        )}
        {floodLayer}
      </>
    );
  }

  const locked = !gate.open;
  return (
    <>
      <div className={`f4s-stamp${locked ? ' is-locked' : ''}`}>
        <span className="f4s-stamp-paper">
          <HeroImage url={photo?.image?.url || null} image={photo?.image} city={d?.city} iso2={d?.iso2} className="f4s-stamp-img"
            maxWidth={640} sizes="220px" ratio={[4, 5]} />
        </span>
        <span className="f4s-stamp-mark" aria-hidden="true">{locked ? <LockIcon size={34} /> : <HouseIcon.check size={34} />}</span>
      </div>
      <h2 className="f4s-done-place">{place}</h2>
      <dl className="f4s-done-facts">
        <div>
          <dt className="sr-only">{t('fr.stepWhen')}</dt>
          <dd><b className="num">{fullSpan}</b><small>{nightsText}</small></dd>
        </div>
        <div>
          <dt className="sr-only">{t('fr.stepWho')}</dt>
          <dd><span className="f4s-done-faces" aria-hidden="true">{faces('xs')}</span>
            <small>{everyone ? t('fr.allNIn', { n: countWord(t, n) }) : t('fr.nOfMIn', { n, m: c.members.length })}</small></dd>
        </div>
        <div>
          <dt className="sr-only">{t('fr.costsEach')}</dt>
          <dd><b className="num">{each.total != null ? t('fr.about', { price: money(each.total) }) : t('fr.notYet')}</b>
            <small>{t(each.complete ? 'fr.eachAllIn' : 'fr.eachSoFar')}</small></dd>
        </div>
      </dl>
      {locked && <p className="f4s-done-wait" role="status">{t(gate.owing.length === 1 ? 'f4.oweOne' : 'f4.oweMany', { n: gate.owing.length })}</p>}
      <div className="fr-circle-foot f4s-foot">
        {isOwner ? (
          <Button ref={makeRef} variant="primary" go={!locked} block haptic={locked ? 'tick' : 'confirm'}
            className={`fr-make${locked ? ' is-locked' : ''}`} aria-haspopup={locked ? 'dialog' : undefined}
            iconStart={locked ? <LockIcon size={20} /> : null}
            loading={phase === 'working'} state={phase === 'failed' ? 'failed' : null} onClick={make}>
            {phase === 'failed' ? t('fr.tryAgain') : t('vr.makeTrip')}
          </Button>
        ) : (
          <>
            <p className="f4s-done-who">{t('f4.ownerMakes', { name: owner ? firstName(owner.name) : c.name })}</p>
            {locked && (
              <Button ref={makeRef} variant="secondary" block haptic="tick" className="f4s-soft" aria-haspopup="dialog" onClick={() => setMissing(true)}>
                {t('f4.whoOwes')}
              </Button>
            )}
          </>
        )}
        {phase === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
      </div>
      {floodLayer}
      {missing && (
        <MissingVotesSheet c={c} me={me} owing={gate.owing} isOwner={isOwner} canClose={plan.has086}
          onVote={() => { setMissing(false); onView('circlevote', c.id); }}
          onClosed={async () => { await plan.reload(); setMissing(false); }}
          onClose={() => { setMissing(false); makeRef.current?.focus?.(); }} />
      )}
    </>
  );
}

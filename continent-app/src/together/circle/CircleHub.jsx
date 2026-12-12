import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { Button } from '../../components/ui/index.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { MenuSheet, MenuRow } from '../../auth/mytrips/MenuSheet.jsx';
import { formatMoney } from '../../lib/money.js';
import { circleLink } from '../../auth/circles.js';
import { rankProposals } from '../../lib/circles/rank.js';
import { bestWindow } from '../../lib/circles/window.js';
import { useTogether } from '../useTogether.js';
import { usePlaceNames } from '../PlaceName.jsx';
import { placeOf } from '../vrienden.js';
import { firstName, fmtShort, dateLocale } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { SubHead } from '../ui/SubHead.jsx';
import { useCircleDecided } from './circleDecided.js';
import { stepStates, datesLine, paidBars, tripsOf } from './hubFacts.js';
import { useCircleCover, useHubLedger, readCover } from './hubData.js';
import { askAddOnOpen } from './circleLedger.js';

/**
 * A group's page (K1, Friends round 3, comp v6 board D4; owner notes 57 and
 * 58): a kring opens here, not on step 1. Top to bottom, all on the sand:
 *
 *   the photo     the group's own (085: a place or a photo a member chose),
 *                 else the first proposed place's; name, faces, + to add
 *   Kosten        who paid what as bars above the faces, the total, your
 *                 balance (green or red, with its sign and word); opens the
 *                 group's Kosten (circlecosts, lane 3). Hidden until the
 *                 kring's ledger is there (080 and 084, or the mock).
 *   Plan een reis the five steps, each opening in any order, and Wie kan
 *                 wanneer under them: who has not given dates, with Herinner
 *   Jullie reizen the group's trips, coming and earlier, with their facts
 *   Samen bewaard the places the group proposed, as photos
 *
 * Every step view stays as it was (CircleView); Back from Who comes here.
 */

const STEP_KEYS = { circle: 'fr.stepWho', circledates: 'fr.stepWhen', circlevote: 'fr.stepWhere', circleflights: 'fr.stepTravel', circlepick: 'fr.stepDone' };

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

/* The photo: an own photo, a catalogue place's licensed photo, or the drawn ground. */
function Cover({ cover, destinations, fallbackId, className }) {
  if (cover.photo) return <img className={className} src={cover.photo} alt="" />;
  const id = cover.place || fallbackId;
  const d = id ? destinations?.[id] : null;
  if (d?.image?.url) {
    return <HeroImage url={d.image.url} image={d.image} city={d.city} iso2={d.iso2} className={className} maxWidth={1200} sizes="100vw" />;
  }
  return <span className={`${className} f3-hub-ground`} aria-hidden="true" />;
}

export function CircleHub({ circleId, onView, headRef, destinations, onOpenTripPlan }) {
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
  const name = usePlaceNames(destinations, [...(c ? c.proposals.map((p) => p.destId) : []), ...ledger.trips.map((x) => x.place)]);
  const [menu, setMenu] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [note, setNote] = useState('');
  const moreRef = useRef(null);
  const fotoRef = useRef(null);
  const back = () => onView('home');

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
  const lead = ranked[0] || null;
  const firstPlace = (lead || c.proposals[0])?.destId || null;
  const isMember = c.ownerId === me || c.myStatus === 'joined';

  /* ---- Kosten: who paid what */
  const people = joined.map((m) => ({ id: m.userId, name: nameOf(m.userId) }));
  for (const uid of Object.keys(ledger.paidBy || {})) {
    if (!people.some((p) => p.id === uid)) {
      const m = c.members.find((x) => x.userId === uid);
      people.push({ id: uid, name: nameOf(uid), gone: !m });
    }
  }
  const bars = paidBars(people, ledger.paidBy).sort((a, b) => b.cents - a.cents);
  const bal = Math.round(Number(ledger.myBalanceCents) || 0);
  const showCosts = ledger.ready && !ledger.missing;

  /* ---- Plan een reis */
  const steps = stepStates({ joined: joined.length, win, lead: lead ? name(lead.destId) : '', decided: Boolean(decided.planId) });
  const word = (view) => {
    if (view === 'circle') return t('f3.hubWhoN', { n: joined.length });
    if (view === 'circledates') return win ? monthOf(win.start, lang) : t('f3.hubOpen');
    if (view === 'circlevote') return lead ? name(lead.destId) : t('f3.hubOpen');
    if (view === 'circleflights') return decided.planId ? t('f3.hubSet') : t('f3.hubOpen');
    return decided.planId ? t('f3.hubMade') : '';
  };
  const dl = datesLine(c.members, c.availability, me);
  const j = t('friends.dateJoin');
  const remind = async () => {
    const url = circleLink(c.id, c.inviteToken);
    const text = t('f3.hubRemindText', { name: c.name });
    try {
      if (navigator.share) { await navigator.share({ title: c.name, text, url }); return; }
      await navigator.clipboard.writeText(url ? `${text} ${url}` : text);
      setNote(t('share.copied'));
    } catch (err) { if (err?.name !== 'AbortError') setNote(t('share.copyFailed')); }
  };
  let datesRow = null;
  if (dl.meMissing) {
    datesRow = { line: t('f3.hubDatesMe'), act: t('f3.hubDatesGive'), onAct: () => onView('circledates', c.id) };
  } else if (dl.others.length) {
    const names = listNames(dl.others.map((m) => nameOf(m.userId)), lang);
    datesRow = { line: t(dl.others.length === 1 ? 'f3.hubDatesOne' : 'f3.hubDatesMany', { names }), act: t('f3.hubRemind'), onAct: remind };
  } else if (dl.everyone && win) {
    datesRow = { line: t('f3.hubDatesFree', { dates: fmtShort(win.start, win.end, lang, j) }), act: t('f3.hubSee'), onAct: () => onView('circledates', c.id) };
  }

  /* ---- Jullie reizen */
  const today = new Date().toISOString().slice(0, 10);
  const trips = tripsOf(ledger.trips, today);
  const thisYear = today.slice(0, 4);
  const tripPhoto = (x) => x.photo || placeOf(destinations, [x.place])?.photo?.image || null;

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
  const whoLine = listNames(joined.map((m) => nameOf(m.userId)), lang);

  return (
    <div className="tg-page vr-page fr-page fr-sub-page f3-hub">
      <header className="f3-hub-hero">
        <Cover cover={cover} destinations={destinations} fallbackId={firstPlace} className="f3-hub-img" />
        <span className="f3-hub-scrim" aria-hidden="true" />
        <div className="f3-hub-bar">
          <Pressable className="fr-disc f3-hub-disc" haptic="tick" aria-label={t('tg.title')} onClick={back}>
            <HouseIcon.back size={20} />
          </Pressable>
          <span className="f3-hub-gap" />
          {cover.ready && isMember && (
            <Pressable ref={fotoRef} className="f3-hub-foto" haptic="tick" aria-haspopup="dialog" onClick={() => setCoverOpen(true)}>
              <HouseIcon.picture size={18} /><span>{t('f3.hubPhoto')}</span>
            </Pressable>
          )}
          <Pressable ref={moreRef} className="fr-disc f3-hub-disc" haptic="tick" aria-label={t('tg.more')} aria-haspopup="menu" onClick={() => setMenu(true)}>
            <HouseIcon.more size={20} />
          </Pressable>
        </div>
        <div className="f3-hub-id">
          <h1 className="f3-hub-name" ref={headRef} tabIndex={-1} data-focus-quiet="">{c.name}</h1>
          <div className="f3-hub-who">
            <span className="f3-hub-faces" aria-hidden="true">
              {joined.slice(0, 5).map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name || m.handle} size="s" />)}
            </span>
            <span className="f3-hub-names">{whoLine}</span>
            <Pressable className="f3-hub-add" haptic="tick" aria-label={t('f3.hubAddPerson')} onClick={() => onView('circle', c.id)}>
              <HouseIcon.plus size={18} />
            </Pressable>
          </div>
        </div>
      </header>

      {showCosts && (
        <section className="f3-hub-sec f3-hub-costs" aria-labelledby="f3-hub-costs-h">
          <div className="f3-hub-lbl">
            <h2 id="f3-hub-costs-h">{t('f3.hubCosts')}</h2>
            {bal !== 0 && (
              <span className={`f3-hub-bal ${bal > 0 ? 'is-plus' : 'is-minus'}`}>
                {t(bal > 0 ? 'f3.hubBalPlus' : 'f3.hubBalMinus', { amount: money(Math.abs(bal)) })}
              </span>
            )}
          </div>
          <div className="f3-hub-sum">
            <Pressable className="f3-hub-total" haptic="tick" onClick={() => onView('circlecosts', c.id)}>
              <span className="f3-hub-fig num">{money(ledger.totalCents)}</span>
              <span className="f3-hub-sub">{t('f3.hubPaidTogether')}</span>
            </Pressable>
            <Pressable className="f3-hub-plus" haptic="tick" aria-label={t('f3.hubAddCost')} onClick={() => { askAddOnOpen(); onView('circlecosts', c.id); }}>
              <HouseIcon.plus size={22} />
            </Pressable>
          </div>
          {ledger.totalCents > 0 && <Pressable className="f3-hub-bars" haptic="tick" aria-label={t('f3.hubOpenCosts')} onClick={() => onView('circlecosts', c.id)}
            style={{ '--f3-cols': Math.max(1, bars.length) }}>
            <span className="f3-hub-cols" aria-hidden="true">
              {bars.map((b) => (
                <span key={b.id} className="f3-hub-col">
                  <b className="num">{money(b.cents).replace(/[.,]00(?=\D*$)/, '')}</b>
                  <i className={b.id === me ? 'is-me' : ''} style={{ '--f3-h': b.share }} />
                </span>
              ))}
            </span>
            <span className="f3-hub-people">
              {bars.map((b) => (
                <span key={b.id} className="f3-hub-person">
                  <Face id={b.id} me={me} name={b.name} size="s" />
                  <span>{b.name}</span>
                </span>
              ))}
            </span>
          </Pressable>}
        </section>
      )}

      <section className="f3-hub-sec" aria-labelledby="f3-hub-plan-h">
        <div className="f3-hub-lbl"><h2 id="f3-hub-plan-h">{t('f3.hubPlan')}</h2></div>
        <ol className="f3-hub-steps">
          {steps.map((st) => (
            <li key={st.view} className={`is-${st.state}`}>
              <Pressable className="f3-hub-step" haptic="tick" onClick={() => onView(st.view, c.id)}>
                <i aria-hidden="true">{st.state === 'done' && <HouseIcon.check size={10} />}</i>
                <b>{t(STEP_KEYS[st.view])}</b>
                <span>{word(st.view) || ' '}</span>
              </Pressable>
            </li>
          ))}
        </ol>
        {datesRow && (
          <div className="f3-hub-dates">
            <HouseIcon.calendar size={18} />
            <span>{datesRow.line}</span>
            <Pressable className="f3-hub-act" haptic="tick" onClick={datesRow.onAct}>{datesRow.act}</Pressable>
          </div>
        )}
      </section>

      {trips.length > 0 && (
        <section className="f3-hub-sec" aria-labelledby="f3-hub-trips-h">
          <div className="f3-hub-lbl"><h2 id="f3-hub-trips-h">{t('f3.hubTrips')}</h2></div>
          <div className="f3-hub-trips">
            {trips.map((x) => {
              const img = tripPhoto(x);
              const year = String(x.start || '').slice(0, 4);
              const chip = x.earlier && year && year !== thisYear ? year : monthOf(x.start, lang);
              const nights = x.nights == null ? '' : t(x.nights === 1 ? 'fr.night1' : 'tg.nightsN', { n: x.nights });
              // With costs the line is what a trip cost each (board D4: "4 nachten, 412 elk");
              // without, its dates, so a trip that is still coming reads as when.
              const facts = x.perPersonCents != null
                ? [nights, t('f3.hubEach', { amount: money(x.perPersonCents) })].filter(Boolean).join(', ')
                : [fmtShort(x.start, x.end, lang, j), nights].filter(Boolean).join(', ');
              const place = x.name || name(x.place, x.city) || '';
              return (
                <Pressable key={x.groupId || x.planId} className="f3-hub-trip" haptic="tick" disabled={!x.planId}
                  onClick={() => { if (x.planId) onOpenTripPlan?.(x.planId); }}>
                  <span className="f3-hub-trip-ph">
                    {img?.url ? <HeroImage url={img.url} image={img} className="f3-hub-trip-img" maxWidth={480} sizes="45vw" /> : <span className="f3-hub-trip-img f3-hub-ground" aria-hidden="true" />}
                    {chip && <span className="f3-hub-chip">{chip}</span>}
                  </span>
                  <b>{place}</b>
                  {facts && <span className="f3-hub-sub">{facts}</span>}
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
              <Pressable className="f3-hub-more" haptic="tick" onClick={() => onView('circlevote', c.id)}>{t('f3.hubAll', { n: saved.length })}</Pressable>
            )}
          </div>
          <div className="f3-hub-saved">
            {saved.slice(0, 3).map((p) => {
              const { photo } = placeOf(destinations, [p.destId]);
              return (
                <Pressable key={p.id} className="f3-hub-place" haptic="tick" onClick={() => onView('circlevote', c.id)}>
                  <span className="f3-hub-place-ph">
                    {photo?.image?.url
                      ? <HeroImage url={photo.image.url} image={photo.image} className="f3-hub-place-img" maxWidth={320} sizes="30vw" ratio={[1, 1]} />
                      : <span className="f3-hub-place-img f3-hub-ground" aria-hidden="true" />}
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

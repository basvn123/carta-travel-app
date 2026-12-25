import React from 'react';
import { createPortal } from 'react-dom';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { useI18n } from '../../i18n/index.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { radioGroupKeyDown, useRovingRadios } from '../../components/ui/radioGroup.js';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { useDialogExit } from '../../lib/motion.js';
import { styleDayEur } from '../../lib/price/styleDay.js';
import { useStaysVersion } from '../../lib/staysData.js';
import { StyleCover } from '../../browse/styles/StyleCover.jsx';
import { CardFace } from '../../browse/styles/StyleCards.jsx';
import { normalizeStyle } from '../../lib/travelStyles.js';
import { StyleWizard } from '../../browse/styles/StyleWizard.jsx';
import { firstName } from '../parts.jsx';
import { Face } from '../ui/Face.jsx';
import { setCircleStyle, okCircleStyle } from './circlePlans.js';
import { groupDayEur, groupStyleOf } from './groupPricer.js';
import '../../styles/79-style-studio.css';
import '../../styles/79-style-page.css';
import '../../styles/94-friends-r4-style.css';

/**
 * "Reisstijl voor <groep>" (K1, Friends round 4, lane G; decision-b.md
 * sections 4 and 7.3; comp v8 boards V8GroepStijl and V8GroepStijlLid). A
 * full page on the sand, opened from the Reis step's style row. The group
 * holds one style (086 circles.travel_style): only its priced fields, so
 * every member reads the same land figure (groupPricer.js).
 *
 *   the owner    their own styles as compact cover cards, each priced for
 *                the group (the headcount, at the leading place and the best
 *                window when there are both); "Nieuwe stijl voor de groep"
 *                opens the studio's wizard in group mode (Wie locked to the
 *                headcount, Smaak skipped); "Bewaar voor de groep" saves the
 *                pick (setCircleStyle), which clears every Akkoord
 *   a member     the group's style read-only with "Gekozen door <naam>", an
 *                Akkoord button (okCircleStyle at the style's rev) and the
 *                faces that agreed, "n van m akkoord"
 *
 * Klaar never waits on the Akkoord (note 64): it is a signal, not a gate.
 * The caller mounts this only when 086 is live (plan.has086).
 */
export function GroupStylePage({ c, me, plan, win, lead, placeName = '', destinations, onClose }) {
  const { t, lang } = useI18n();
  const app = useSettings();
  const ts = app?.travelStyles || null;
  const isOwner = c.ownerId === me;
  const joined = c.members.filter((m) => m.status === 'joined');
  const head = joined.length;
  const [view, setView] = React.useState('page');
  const [pick, setPick] = React.useState('');
  const [state, setState] = React.useState('');
  const [status, setStatus] = React.useState('');

  const panelRef = React.useRef(null);
  const escRef = React.useRef(null);
  const exit = useDialogExit(onClose);
  useFocusTrap(panelRef, () => { if (!escRef.current?.()) exit.close(); });
  React.useLayoutEffect(() => { panelRef.current?.scrollTo?.(0, 0); }, [view]);
  React.useEffect(() => {
    if (!status) return undefined;
    const id = setTimeout(() => setStatus(''), 4000);
    return () => clearTimeout(id);
  }, [status]);

  const month = win?.start
    ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { month: 'long', timeZone: 'UTC' }).format(new Date(`${win.start}T12:00:00Z`))
    : '';
  // A style's day for the group: at the leading place and the window when
  // there are both, else the catalogue's middle place (the studio's figure).
  const staysVersion = useStaysVersion();
  const dayFor = React.useCallback((style) => {
    const g = groupStyleOf(style, head);
    if (!g || !destinations) return null;
    // groupDayEur is the figure Plan's style card prints for the trip too.
    if (lead?.destId) return groupDayEur(style, head, { destId: lead.destId, win }, destinations);
    const v = styleDayEur(g, destinations);
    return Number.isFinite(v) ? v : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- staysVersion: the beds both figures read
  }, [head, lead?.destId, win, destinations, staysVersion]);
  const own = React.useMemo(() => (isOwner ? ts?.list || [] : []), [isOwner, ts?.list]);
  const figures = React.useMemo(() => new Map(own.map((s) => [s.id, dayFor(s)])), [own, dayFor]);
  const groupFig = React.useMemo(() => (plan.style ? dayFor(plan.style) : null), [plan.style, dayFor]);

  const title = t('f4g.title', { name: c.name });
  const perDay = lead?.destId && month ? t('f4g.perDayAt', { place: placeName, month }) : t('f4g.perDay');
  const nameOf = (uid) => {
    if (uid === me) return t('vr.you');
    const m = c.members.find((x) => x.userId === uid);
    return firstName(m?.name || m?.handle || '');
  };
  const owner = c.members.find((m) => m.userId === c.ownerId) || null;

  const saveStyle = async (style) => {
    if (!style || state === 'working') return;
    setState('working');
    try {
      await setCircleStyle(c.id, groupStyleOf(style, head));
      await plan.reload();
      setState('');
      setPick('');
      setStatus(t('f4g.saved', { name: c.name }));
    } catch {
      setState('failed');
    }
  };
  const agree = async () => {
    if (state === 'working') return;
    setState('working');
    try {
      await okCircleStyle(c.id, plan.styleRev);
      await plan.reload();
      setState('');
      setStatus(t('f4g.agreedNow'));
    } catch (err) {
      // The owner picked again meanwhile: read the new style, ask again.
      if (err?.code === 'stale') { await plan.reload(); setState('stale'); return; }
      setState('failed');
    }
  };

  if (view === 'wizard' && ts) {
    return createPortal(
      <div ref={panelRef} className={`sst-page is-wizard f4g-page${exit.leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sst-title">
        <LazyMotion features={domAnimation} strict>
          <MotionConfig reducedMotion="user">
            <StyleWizard
              ts={ts}
              style={null}
              startStep="name"
              destinations={destinations}
              meta={app?.data?.meta}
              escRef={escRef}
              mode="group"
              headcount={head}
              onSubmit={(draft) => { setView('page'); saveStyle(draft); }}
              onBack={() => setView('page')}
              onClose={() => setView('page')}
              onDone={() => setView('page')}
            />
          </MotionConfig>
        </LazyMotion>
      </div>,
      document.body,
    );
  }

  const oks = plan.styleOks || {};
  // The owner chose it, so the owner agrees; the others by their own row.
  const agreed = plan.style ? joined.filter((m) => m.userId === c.ownerId || oks[m.userId] === plan.styleRev) : [];
  const iAgreed = agreed.some((m) => m.userId === me);
  const picked = own.find((s) => s.id === pick) || null;

  const band = (
    <div className="f4g-band">
      <StyleCover kind="group" />
      <span className="f4g-band-scrim" aria-hidden="true" />
      <ul className="f4g-faces" aria-label={t('f4g.whoGoes')}>
        {joined.slice(0, 6).map((m) => (
          <li key={m.userId} className="f4g-face">
            <Face id={m.userId} me={me} name={m.name} emoji={m.emoji} size="l" />
            <b>{nameOf(m.userId)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
  const agreeLine = plan.style && (
    <div className="f4g-oks">
      <span className="f4g-oks-faces" aria-hidden="true">
        {agreed.slice(0, 6).map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name} emoji={m.emoji} size="s" />)}
      </span>
      <span className="f4g-oks-tx">{t('f4g.agreedCount', { n: agreed.length, m: head })}</span>
    </div>
  );

  return createPortal(
    <div ref={panelRef} className={`sst-page f4g-page${exit.leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sst-title">
      <div className="f4g-wrap">
        <header className="f4g-bar">
          <IconButton className="stp-disc" label={t('f4.backTo', { name: c.name })} onClick={exit.close}>
            <HouseIcon.back size={22} />
          </IconButton>
          <h1 className="f4g-title" id="sst-title">{title}</h1>
        </header>
        {band}
        <p className="f4g-same"><HouseIcon.people size={20} />{t(head === 1 ? 'f4g.sameForAll1' : 'f4g.sameForAll', { n: head })}</p>

        {isOwner ? (
          <>
            {plan.style && (
              <section className="f4g-now" aria-labelledby="f4g-now-h">
                <h2 className="f4g-lbl" id="f4g-now-h">{t('f4.groupStyle')}</h2>
                <GroupCard style={plan.style} t={t} fig={groupFig} />
                {agreeLine}
              </section>
            )}
            <div className="f4g-head">
              <h2 className="f4g-lbl" id="f4g-pick-h">{t('f4g.pickHead')}</h2>
              <span className="f4g-per">{perDay}</span>
            </div>
            {own.length > 0 && (
              <MiniCards list={own} pick={pick} onPick={setPick} figures={figures} head={head} t={t} labelId="f4g-pick-h" />
            )}
            {ts && (
              <Pressable className="f4g-new" haptic="tick" onClick={() => setView('wizard')}>
                <span className="f4g-new-ic" aria-hidden="true"><HouseIcon.plus size={20} /></span>
                <b>{t('f4g.newForGroup')}</b>
                <HouseIcon.arrow size={20} className="f4g-new-go" />
              </Pressable>
            )}
            {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
            <div className="f4g-foot">
              <Button variant="primary" block haptic="confirm" disabled={!picked} loading={state === 'working'}
                onClick={() => saveStyle(picked)}>
                {t('f4g.saveForGroup')}
              </Button>
            </div>
          </>
        ) : (
          <>
            {plan.style ? (
              <section className="f4g-now" aria-labelledby="f4g-now-h">
                <h2 className="f4g-lbl" id="f4g-now-h">{t('f4.groupStyle')}</h2>
                <GroupCard style={plan.style} t={t} fig={groupFig} per={perDay} />
                {owner && (
                  <p className="f4g-by">
                    <Face id={owner.userId} me={me} name={owner.name} emoji={owner.emoji} size="s" />
                    {t('f4g.chosenBy', { name: nameOf(owner.userId) })}
                  </p>
                )}
                {agreeLine}
                {state === 'stale' && <p className="f4g-note" role="status">{t('f4g.stale', { name: nameOf(c.ownerId) })}</p>}
                {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
              </section>
            ) : (
              <p className="f4g-note">{t('f4g.notYet', { name: owner ? nameOf(owner.userId) : '' })}</p>
            )}
            {plan.style && (
              <div className="f4g-foot">
                {iAgreed ? (
                  <p className="f4g-done"><HouseIcon.check size={20} />{t('f4g.agreed')}</p>
                ) : (
                  <Button variant="primary" block haptic="confirm" loading={state === 'working'} onClick={agree}>{t('f4g.agree')}</Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <p className="sst-status" role="status">{status ? <span className="sst-status-line">{status}</span> : null}</p>
    </div>,
    document.body,
  );
}

/** The group's style, big: lane S's card face (cover, name, facts, the day
 *  for the group), not a radio: the group has one style. The face's look is
 *  the studio's, so a redesign of the cards reaches this page by itself. */
function GroupCard({ style, t, fig, per = '' }) {
  return (
    <div className="f4g-card-slot">
      <div className="stp-card f4g-card">
        <div className="stp-card-hit f4g-card-face">
          <CardFace s={normalizeStyle(style)} t={t} fig={fig} />
        </div>
      </div>
      {per && <p className="f4g-per is-under">{per}</p>}
    </div>
  );
}

/** The owner's styles as cover cards, one radio each, each face lane S's
 *  CardFace with the style as the group would have it (the headcount). */
function MiniCards({ list, pick, onPick, figures, head, t, labelId }) {
  const ref = React.useRef(null);
  useRovingRadios(ref);
  return (
    <div ref={ref} role="radiogroup" aria-labelledby={labelId} className="f4g-minis"
      onKeyDown={(e) => { if (e.target.getAttribute('role') === 'radio') radioGroupKeyDown(e); }}>
      {list.map((s) => {
        const on = s.id === pick;
        return (
          <div key={s.id} className={`stp-card f4g-mini${on ? ' is-on' : ''}`}>
            <Pressable role="radio" aria-checked={on} className="stp-card-hit" haptic="tick" onClick={() => onPick(s.id)}>
              <CardFace s={normalizeStyle({ ...groupStyleOf(s, head), id: s.id })} t={t} fig={figures.get(s.id) ?? null} />
              {on && <span className="f4g-tick" aria-hidden="true"><HouseIcon.check size={16} /></span>}
            </Pressable>
          </div>
        );
      })}
    </div>
  );
}

import React, { useMemo } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { useWhereabouts } from '../../lib/useWhereabouts.js';
import { StyleCover } from '../../browse/styles/StyleCover.jsx';
import { useBcp47, useMonths } from './flowHooks.js';
import { stepAnswer } from './stepText.js';
import { TRIPS_STEP } from './draftSteps.js';
import { whenShort } from './ticket/ticketText.js';
import { useStartLabel, useTownName } from './ticket/useTownName.js';

/** Each step's sign on its circle. */
const ICON = {
  tell: 'note', booked: 'ticket', who: 'people', ages: 'people', when: 'calendar', from: 'pin',
  sleep: 'bed', priority: 'star', way: 'route', airports: 'flight', nowWhere: 'pin', nowUntil: 'calendar', [TRIPS_STEP]: 'map',
};

/**
 * The step circles of a draft (K1 Plan round 2, c04, comp v4 final-11), as
 * the Reizen trip card's step circles: a done step with a tick, the step you
 * are on in a terracotta ring with "Hier ben je", the steps to come quiet.
 *
 *   steps     draftSteps(...) ([{ id, state }])
 *   settings  the draft's settings, for each done step's short answer
 */
export function StepCircles({ steps, settings }) {
  const { t, lang } = useI18n();
  const months = useMonths();
  const bcp47 = useBcp47();
  const value = (id) => {
    if (id === 'when') return whenShort(settings.when, { t, locale: bcp47, monthName: (m) => months.find((x) => x.m === m)?.label || '' });
    if (id === 'who') {
      const n = settings.party.adults + settings.party.kids + settings.party.babies;
      return n === 1 ? t('pf.r2.person1') : t('pf.r2.persons', { n });
    }
    if (id === 'booked' && !settings.answered.includes('booked')) return '';
    if (id === TRIPS_STEP) return '';
    return stepAnswer(t, id, settings, { locale: lang });
  };
  return (
    <ol className="r2-steps">
      {steps.map((x) => {
        const Icon = HouseIcon[ICON[x.id]] || HouseIcon.check;
        const label = x.id === TRIPS_STEP ? t('pf.r2.step.trips') : x.id === 'from' ? t('pf.r2.step.from') : t(`pf.step.${x.id}`);
        const line = x.state === 'now' ? t('pf.r2.here') : x.state === 'todo' ? t('pf.r2.open') : value(x.id) || t('pf.r2.done');
        return (
          <li key={x.id} className={`r2-step is-${x.state}`} aria-current={x.state === 'now' ? 'step' : undefined}>
            <span className="r2-step-c" aria-hidden="true">
              <Icon size={22} />
              {x.state === 'done' && <span className="r2-step-ok"><HouseIcon.check size={12} /></span>}
            </span>
            <b className="r2-step-k">{label}</b>
            <span className="r2-step-v">{line}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * "Je was bezig met een plan" (K1 Plan round 2, c04, d04, comp v4 final-11
 * and f-resume): a door taken while a draft waits shows the draft as a
 * Reizen trip card with its step circles, then "Ga verder" (its step, the
 * ticket filled) or "Nieuw plan" (the draft stays under In planning).
 *
 *   draft   { settings, steps, meta } (PlanFlow's waitingDraft)
 */
export function ResumeSheet({ draft, onContinue, onNew, onClose }) {
  const { t, lang } = useI18n();
  const app = useSettings();
  const destinations = useFirstRun()?.data?.destinations || null;
  const where = useWhereabouts();
  const months = useMonths();
  const bcp47 = useBcp47();
  const s = draft.settings;
  const places = (s.places || []).filter((p) => p?.name);
  const photo = useMemo(() => {
    for (const p of places) { const u = destinations?.[p.id]?.image?.url; if (u) return u; }
    // The draft's cover, else the start's own photo (Plan home's hero for that start).
    return draft.meta?.cover || (where.id ? destinations?.[where.id]?.image?.url : '') || '';
  }, [places, destinations, draft.meta?.cover, where.id]);
  const style = s.style ? (app?.travelStyles?.list || []).find((x) => x.id === s.style) || null : null;
  const own = s.from?.name ? s.from : null;
  const ownName = useTownName(own?.name || '', own?.lat, own?.lng ?? own?.lon, lang);
  const start = useStartLabel(lang);
  const from = own ? ownName : start;
  const when = whenShort(s.when, { t, locale: bcp47, monthName: (m) => months.find((x) => x.m === m)?.label || '' });
  const name = (s.trip?.name || '').trim() || places.slice(0, 2).map((p) => p.name).join(', ') || t('pf.home.newTripName');
  const n = s.party.adults + s.party.kids + s.party.babies;
  const line = [from ? t('pf.r2.fromX', { from }) : '', s.answered.includes('when') ? when : ''].filter(Boolean).join(', ');
  return (
    <SheetShell title={t('pf.r2.resumeTitle')} onClose={onClose} width={440} className="pf-settings pkd r2-resume">
      <div className={`r2-rcard${photo ? '' : ' is-art'}`}>
        {photo ? <img src={photo} alt="" loading="lazy" decoding="async" /> : <span className="r2-rcard-art" aria-hidden="true"><StyleCover style={style} tone={style?.tone} /></span>}
        <span className="r2-rcard-words">
          {line && <span className="r2-rcard-line">{line}</span>}
          <b className="r2-rcard-name">{name}</b>
          <i className="r2-rcard-who">{n === 1 ? t('pf.r2.goes1') : t('pf.r2.goesN', { n })}</i>
        </span>
      </div>
      <StepCircles steps={draft.steps} settings={s} />
      <div className="r2-resume-btns">
        <Pressable className="r2-cta" haptic="confirm" onClick={onContinue} data-foot="main">
          <span>{t('pf.r2.continue')}</span>
          <span className="r2-cta-go" aria-hidden="true"><HouseIcon.arrow size={22} /></span>
        </Pressable>
        <Pressable className="r2-sec" haptic="tick" onClick={onNew}>{t('pf.r2.newPlan')}</Pressable>
      </div>
    </SheetShell>
  );
}

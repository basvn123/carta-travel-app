import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { tabHref } from '../../../lib/urlState.js';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { CheckIcon, CloudIcon } from '../../../components/Icons.jsx';
import { useBcp47 } from '../flowHooks.js';
import { TripCover } from './Postcard.jsx';
import { TripMore } from './TripMore.jsx';
import { draftFacts } from './tripsModel.js';
import { editedText, whenFact } from './tripText.js';
import { door } from './door.js';
import { tripsStore } from '../../tripsStore.js';
import { placeOf } from '../flowMemory.js';
import { draftOf, TRIPS_STEP } from '../draftSteps.js';
import { StepCircles } from '../ResumeSheet.jsx';
import '../../../styles/99-plan-r2-sheet.css';
import { peopleValue } from '../tripSettingsText.js';

const RING_R = 21;
const RING_C = 2 * Math.PI * RING_R;

/** The ring: how many of the three facts stand. */
function Ring({ done, label }) {
  return (
    <span className="ptr-ring" role="img" aria-label={label}>
      <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" focusable="false">
        <circle className="ptr-ring-track" cx="26" cy="26" r={RING_R} />
        {done > 0 && <circle className="ptr-ring-fill" cx="26" cy="26" r={RING_R} strokeDasharray={`${(RING_C * done) / 3} ${RING_C}`} />}
      </svg>
      <b aria-hidden="true">{done}/3</b>
    </span>
  );
}

/** One fact: its icon and word, then the value, or "Choose" in terracotta while open. */
function Fact({ icon, label, value, set }) {
  const { t } = useI18n();
  return (
    <span className={`ptr-fact${set ? ' is-set' : ''}`}>
      <span className="ptr-fact-k">{set ? <CheckIcon size={14} /> : icon}{label}</span>
      <span className="ptr-fact-v">{set ? value : t('pf.home.fact.pick')}</span>
    </span>
  );
}

/**
 * A trip being planned (K1, Plan round 1, owner note 71d, comp v1 state 0):
 * one sand card with its cover, its name and when it was edited, a ring
 * for how much is chosen (nights, where, when), the three facts, one button
 * to the next open choice (it opens the trip) and More (round 1b: a sheet
 * with Keep planning, Delete, and the empty drafts when there are any).
 */
export function DraftCard({ trip, onOpen, onDelete, clearCount = 0, onClear = null }) {
  const { t, lang } = useI18n();
  const bcp47 = useBcp47();
  const f = draftFacts(trip);
  const edited = editedText(t, trip.updatedAt, lang);
  const where = trip.where || (trip.stopCount > 0 ? t(trip.stopCount === 1 ? 'pf.home.fact.placesOne' : 'pf.home.fact.placesMany', { n: trip.stopCount }) : '');
  // K1 Plan round 2 (comp final-11, bugs 7 and 9): a device draft shows its
  // steps as the circles of the resume sheet (draftSteps), and its button
  // names the step it opens. A trip with no settings on the device (an
  // account plan) keeps the ring and the three facts.
  const draft = React.useMemo(
    () => (trip.device ? draftOf(tripsStore.settingsOf(trip.id), placeOf(trip.id)) : null),
    [trip.id, trip.device, trip.updatedAt], // eslint-disable-line react-hooks/exhaustive-deps -- the stored draft changes with updatedAt
  );
  // Bug 9: a place understood from the words names the draft while it has
  // no stops and no name of its own ("Kopenhagen", not "Nieuwe reis").
  const places = draft && !trip.stopCount && !draft.settings.trip.name
    ? draft.settings.places.map((x) => x.name).filter(Boolean).slice(0, 2).join(', ') : '';
  const name = places || trip.name;
  const steps = draft?.steps?.length ? draft.steps : null;
  const nextLabel = steps
    ? t('ps.r2.goOn', { step: draft.next === TRIPS_STEP ? t('pf.r2.step.trips') : t(`pf.step.${draft.next}`) })
    : t(`pf.home.next.${f.next}`);
  if (steps) {
    // The comp's card (final-11): the photo carries the name, with where it
    // starts and the nights over it and who goes under; the circles; one go pill.
    const ds = draft.settings;
    const sub = [ds.from?.name ? t('ps.r2.fromPlace', { place: ds.from.name }) : '', trip.nights > 0 ? t('pf.nightsN', { n: trip.nights }) : '']
      .filter(Boolean).join(', ');
    return (
      <li className="ptr-draft ps2-draft">
        <a className="ps2-dc" href={tabHref('trip')} onClick={door(onOpen)}>
          <span className="ps2-dc-pic" aria-hidden="true"><TripCover trip={trip} bcp47={bcp47} sizes="(min-width: 1024px) 640px, 100vw" ratio={[2, 1]} maxWidth={1280} /></span>
          <span className="ps2-dc-tx">
            {(sub || edited) && <small>{sub || edited}</small>}
            <b>{name}{trip.account && <CloudIcon size={16} className="ptr-draft-cloud" />}</b>
            <em>{peopleValue(t, ds.party)}</em>
          </span>
        </a>
        <StepCircles steps={steps} settings={ds} />
        <span className="ps2-dc-acts">
          <a className="ps2-dc-go" href={tabHref('trip')} onClick={door(onOpen)}>
            <span>{nextLabel}</span>
            <span className="ps2-dc-disc" aria-hidden="true"><HouseIcon.arrow size={22} /></span>
          </a>
          {onDelete && (
            <TripMore trip={trip} sub={edited} onOpen={onOpen} onDelete={onDelete} tone="plain"
              clearCount={clearCount} onClear={onClear} />
          )}
        </span>
      </li>
    );
  }
  return (
    <li className="ptr-draft">
      <a className="ptr-draft-top" href={tabHref('trip')} onClick={door(onOpen)}>
        <span className="ptr-draft-cv"><TripCover trip={trip} bcp47={bcp47} sizes="78px" small /></span>
        <span className="ptr-draft-txt">
          <span className="ptr-draft-name">
            {name}
            {trip.account && <CloudIcon size={14} className="ptr-draft-cloud" />}
          </span>
          {edited && <span className="ptr-draft-ed">{edited}</span>}
        </span>
        <Ring done={f.done} label={t('pf.home.fact.done', { n: f.done })} />
      </a>
      <span className="ptr-facts">
        <Fact icon={<HouseIcon.moon size={14} />} label={t('pf.home.fact.nights')} value={trip.nights} set={f.nights} />
        <Fact icon={<HouseIcon.pinSolid size={14} />} label={t('pf.home.fact.where')} value={where} set={f.where} />
        <Fact icon={<HouseIcon.calendar size={14} />} label={t('pf.home.fact.when')} value={whenFact(trip, bcp47)} set={f.when} />
      </span>
      <span className="ptr-draft-acts">
        <a className="ptr-draft-go" href={tabHref('trip')} onClick={door(onOpen)}>
          <span>{nextLabel}</span>
          <HouseIcon.arrow size={18} />
        </a>
        {onDelete && (
          <TripMore trip={trip} sub={edited} onOpen={onOpen} onDelete={onDelete} tone="plain"
            clearCount={clearCount} onClear={onClear} />
        )}
      </span>
    </li>
  );
}

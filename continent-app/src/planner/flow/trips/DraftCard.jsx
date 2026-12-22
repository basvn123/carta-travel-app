import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { tabHref } from '../../../lib/urlState.js';
import { useFirstRun } from '../../../lib/firstRunContext.js';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { CloudIcon } from '../../../components/Icons.jsx';
import { useBcp47 } from '../flowHooks.js';
import { TripCover } from './Scene.jsx';
import { TripMore } from './TripMore.jsx';
import { draftFacts } from './tripsModel.js';
import { editedText, nightsText, whenFact } from './tripText.js';
import { door } from './door.js';
import { tripsStore } from '../../tripsStore.js';
import { placeOf } from '../flowMemory.js';
import { draftOf, draftTrail, TRIPS_STEP } from '../draftSteps.js';
import { useFromName } from '../ticket/useTownName.js';
import { peopleValue } from '../tripSettingsText.js';
import '../../../styles/99-polish-p.css';

const ICON = { booked: 'ticket', who: 'people', when: 'calendar', from: 'pin', [TRIPS_STEP]: 'map', where: 'pin', nights: 'moon' };
/** The clay scene of each step: the card shows the one that comes next. */
const STEP_SCENE = { booked: 'tickets', who: 'table', when: 'calendar', from: 'map', [TRIPS_STEP]: 'trunk' };
/** The scene of a draft that keeps only facts (an account plan), by its next open choice. */
const FACT_SCENE = { where: 'map', when: 'calendar', nights: 'trunk', go: 'trunk' };

/** The steps on one line: a tick once done, a terracotta ring where the draft stands. */
function Trail({ steps }) {
  const { t } = useI18n();
  return (
    <ol className="ptr-trail">
      {steps.map((x) => {
        const Icon = HouseIcon[ICON[x.id]] || HouseIcon.check;
        return (
          <li key={x.id} className={`is-${x.state}`} aria-current={x.state === 'now' ? 'step' : undefined}>
            <span className="ptr-trail-c" aria-hidden="true">{x.state === 'done' ? <HouseIcon.check size={16} /> : <Icon size={16} />}</span>
            <span>{x.label}</span>
            {x.value ? <span className="ptr-trail-v">{x.value}</span>
              : <span className="sr-only">{t(x.state === 'done' ? 'pf.r2.done' : x.state === 'now' ? 'pf.r2.here' : 'pf.r2.open')}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * A trip being planned (K1, the all-tabs polish round, owner note 86 (5),
 * comp final-02): one card that always fits the screen. The clay scene of
 * the step that comes next (its own photo once it has a real place), the
 * name with where it starts and who goes, More, the steps on one line, all
 * in view, and one button that names the step it opens. A device draft
 * walks the five steps of draftTrail (Leeftijden count under Wie, a
 * fine-tune question under Reizen); a trip with no settings on this device
 * (an account plan) shows its three facts (where, when, nights) the same way.
 */
export function DraftCard({ trip, onOpen, onDelete, clearCount = 0, onClear = null }) {
  const { t, lang } = useI18n();
  const bcp47 = useBcp47();
  const destinations = useFirstRun()?.data?.destinations || null;
  const edited = editedText(t, trip.updatedAt, lang);
  const draft = React.useMemo(
    () => (trip.device ? draftOf(tripsStore.settingsOf(trip.id), placeOf(trip.id)) : null),
    [trip.id, trip.device, trip.updatedAt], // eslint-disable-line react-hooks/exhaustive-deps -- the stored draft changes with updatedAt
  );
  const ds = draft?.steps?.length ? draft.settings : null;
  const from = useFromName(ds?.from, lang);

  const card = { name: trip.name, cover: trip.cover, sub: '', scene: '', steps: [], next: '' };
  if (ds) {
    // Bug 9: a place understood from the words names the draft while it has
    // no stops and no name of its own ("Kopenhagen", not "Nieuwe reis"),
    // and lends it its photo.
    const said = !trip.stopCount ? ds.places.filter((x) => x?.name) : [];
    if (said.length && !ds.trip.name) card.name = said.map((x) => x.name).slice(0, 2).join(', ');
    card.cover ||= said.map((x) => destinations?.[x.id]?.image?.url).find(Boolean) || '';
    card.sub = [from ? t('ps.r2.fromPlace', { place: from }) : '', peopleValue(t, ds.party), nightsText(t, { ...trip, name: card.name })].filter(Boolean).map((x) => x.replaceAll(' ', '\u00a0')).join(', ');
    const label = (id) => (id === TRIPS_STEP ? t('pf.r2.step.tripsShort') : id === 'from' ? t('pf.r2.step.from') : t(`pf.step.${id}`));
    card.steps = draftTrail(ds, draft.next).map((x) => ({ ...x, label: label(x.id) }));
    const now = card.steps.find((x) => x.state === 'now');
    card.scene = STEP_SCENE[now.id];
    // A draft that waits on the traveller's own words opens there, so its button says so.
    card.next = t('ps.r2.goOn', { step: draft.next === 'tell' ? t('pf.step.tell') : now.label });
  } else {
    const f = draftFacts(trip);
    const where = trip.where || (trip.stopCount > 0 ? t(trip.stopCount === 1 ? 'pf.home.fact.placesOne' : 'pf.home.fact.placesMany', { n: trip.stopCount }) : '');
    const fact = (id, set, value) => ({ id, state: set ? 'done' : f.next === id ? 'now' : 'todo', label: t(`pf.home.fact.${id}`), value: set ? value : '' });
    card.sub = edited;
    card.steps = [fact('where', f.where, where), fact('when', f.when, whenFact(trip, bcp47)), fact('nights', f.nights, trip.nights)];
    card.scene = FACT_SCENE[f.next];
    card.next = t(`pf.home.next.${f.next}`);
  }

  return (
    <li className="ptr-draft">
      <a className="ptr-draft-top" href={tabHref('trip')} onClick={door(onOpen)}>
        <span className="ptr-draft-cv"><TripCover trip={card} sizes="123px" scene={card.scene} /></span>
        <span className="ptr-draft-txt">
          <span className="ptr-draft-name">
            {card.name}
            {trip.account && <CloudIcon size={16} className="ptr-draft-cloud" />}
          </span>
          {card.sub && <span className="ptr-draft-sub">{card.sub}</span>}
        </span>
      </a>
      <Trail steps={card.steps} />
      <a className="ptr-draft-go" href={tabHref('trip')} onClick={door(onOpen)}>
        <span>{card.next}</span>
        <span className="ptr-draft-disc" aria-hidden="true"><HouseIcon.arrow size={18} /></span>
      </a>
      {onDelete && (
        <TripMore trip={trip} sub={edited} onOpen={onOpen} onDelete={onDelete} tone="plain"
          clearCount={clearCount} onClear={onClear} />
      )}
    </li>
  );
}

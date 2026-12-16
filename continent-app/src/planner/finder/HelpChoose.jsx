import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { QUESTIONS } from '../flow/questions.js';
import { QuestionBody } from '../flow/QuestionScreen.jsx';
import { StepNextContext } from '../flow/stepNext.js';
import { guideQuestions } from '../flow/flowGraph.js';
import { helpSteps, helpNext } from './helpSteps.js';
import '../../styles/99-plan-r2-list.css';

/**
 * Help me kiezen (K1 Plan round 2, c03, a13, comp v4 final-08): the help-me-
 * choose questions as a side path, a sheet over the trips. One question at a
 * time with its own answers (photo tiles where the question has pictures), a
 * bar whose length never changes, "Overslaan" and "Volgende". The answers are
 * held in the sheet and saved once at the end (or when it closes), so the
 * trips under it are priced again only once and come back in the new order.
 * It always walks the same list from its first question, whatever door
 * opened it (bug 20); back from the first question is the list.
 *
 *   settings, save(next)   the trip's answers and their store
 *   onClose()              back to the trips
 *   onFlights(settings)    "Flights first" was chosen (g:how): its screen
 */
export function HelpChoose({ settings, save, onClose, onFlights = null }) {
  const { t } = useI18n();
  // The walk is fixed when the sheet opens, so the bar keeps its length.
  const steps = useMemo(() => helpSteps(guideQuestions(settings)), []); // eslint-disable-line react-hooks/exhaustive-deps -- fixed for this walk
  const [at, setAt] = useState(0);
  const [draft, setDraft] = useState(settings);
  const changed = useRef(false);
  const id = steps[at];

  const finish = (s) => {
    if (changed.current) save(s);
    if (s.door === 'flight' && onFlights) onFlights(s);
    else onClose();
  };
  const go = (s) => {
    const next = helpNext(steps, at, guideQuestions(s));
    if (next < 0) finish(s);
    else setAt(next);
  };
  const commit = (s) => { changed.current = true; setDraft(s); go(s); };
  const last = helpNext(steps, at, guideQuestions(draft)) < 0;
  const foot = {
    main: last ? 'show' : 'next',
    label: last ? t('tf.r2.help.done') : t('tf.r2.help.next'),
    quiet: { label: t('tf.r2.help.skip'), withAnswer: false, onClick: () => go(draft) },
  };
  const close = () => { if (changed.current) save(draft); onClose(); };

  return (
    <SheetShell title={t('tf.r2.help')} onClose={close} width={480} className="pf-settings r2h">
      <div className="r2h-bar" role="img" aria-label={t('tf.r2.help.step', { x: at + 1, n: steps.length })}>
        {steps.map((s, i) => <i key={s} className={i <= at ? 'is-on' : undefined} />)}
      </div>
      {id && (
        <div className="pf-q r2h-body" key={id}>
          <h3 className="r2h-q">{t(QUESTIONS[id]?.titleKey || 'pf.sheet')}</h3>
          <StepNextContext.Provider value={foot}>
            <QuestionBody id={id} settings={draft} showHelp={false} commit={commit} />
          </StepNextContext.Provider>
        </div>
      )}
    </SheetShell>
  );
}

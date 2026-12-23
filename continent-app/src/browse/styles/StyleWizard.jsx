import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
// Capitalised so the linter sees the JSX use (`<Motion.div>`).
import { m as Motion } from 'motion/react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { ArrowRightIcon } from '../../components/Icons.jsx';
import { offeredStayTiers } from '../../lib/runtime_pricing.js';
import { scrollBehavior } from '../../lib/motion.js';
import { SPRING } from '../home/motionKit.jsx';
import { styleName } from './styleBits.jsx';
import { CardFace } from './StyleCards.jsx';
import {
  ExtrasScreen, ResultScreen, ScreenTitle, StayScreen, TasteScreen, TasteTop, WayScreen, WhoScreen,
} from './StyleSteps.jsx';
import {
  GROUP_SCREENS, SCREENS, STEPS, applyTemplate, draftChanged, draftToSave, screenOf, withAnswered,
} from './studioSteps.js';

/** The G12 steps each screen holds, for "seen" (withAnswered). */
const STEPS_OF = {
  who: ['name'], stay: ['spend'], way: ['way', 'priority', 'around'], extras: [],
  taste: ['shapes', 'likes', 'avoid', 'place', 'days'], result: [],
};
/** The moment after the last screen where the figure arrives (comp v9 E). */
const RESULT = 'result';

/**
 * The create or edit wizard (G12; K1 round 4, decision-b.md section 2,
 * comp v8): five screens with named waymarks (Wie, Slapen en eten,
 * Onderweg, Extra's, Smaak). The draft lives here; nothing reaches the
 * store, and so no price, until a save (`ts.createFrom(draft)` for a new
 * style, `ts.commit(id, draft)` for an edit). Closing a changed draft asks
 * first, in place.
 *
 * Comp v9 (owner notes 65 and 66): no price while choosing. The bar has
 * the close (left), the name and "Bewaar" (right; in a new style from
 * screen 2, so the template's answers can be kept early); the foot holds
 * only a round back and one Volgende. After the last screen comes the
 * result: the card with the day figure, its four part tiles and the facts,
 * and "Bewaar stijl". Overslaan on Smaak goes to the result with the taste
 * left unanswered. In an edit the waymarks are buttons to any screen. From
 * 1024 px the questions sit left and the style's card right.
 *
 * Group mode (lane G): `mode="group"` drops Smaak, locks Wie to the group's
 * `headcount`, and `onSubmit(draft)` replaces the store's save; the result
 * saves for the group the same way.
 */
export function StyleWizard({
  ts, style, startStep, destinations, meta, escRef, onBack, onClose, onDone,
  mode = 'own', headcount = 0, onSubmit = null,
}) {
  const { t } = useI18n();
  const group = mode === 'group';
  const screens = group ? GROUP_SCREENS : SCREENS;
  const edit = Boolean(style);
  const [start] = React.useState(() => {
    const d = edit ? structuredClone(style) : ts.emptyDraft();
    return group && headcount > 0 ? { ...d, who: { kind: 'group', adults: headcount, kids: 0, babies: 0 } } : d;
  });
  const [draft, setDraft] = React.useState(start);
  // The steps the traveller answered; a template picked later on Wie fills
  // only the others. An edit starts with every step answered.
  const [touched, setTouched] = React.useState(() => new Set(edit ? STEPS : []));
  const [screen, setScreen] = React.useState(() => screenOf(startStep, screens));
  const flow = [...screens, RESULT];
  // G12: the steps passed with Volgende (or saved on), so an empty likes or
  // avoid list saves as the traveller's "no preference" (withAnswered).
  const seen = React.useRef(new Set());
  const [dir, setDir] = React.useState(1);
  const [asking, setAsking] = React.useState(null); // the leave waiting on "Discard changes?"
  // Whether the traveller has moved between screens: the first arrives
  // still, every later one slides in from the side it came from.
  const [moved, setMoved] = React.useState(false);
  const stayTiers = React.useMemo(() => offeredStayTiers(meta), [meta]);
  const idx = flow.indexOf(screen);
  const atResult = screen === RESULT;
  const changed = draftChanged(draft, start);
  const rootRef = React.useRef(null);

  const set = (stepId, next) => {
    setDraft(next);
    setTouched((s) => (s.has(stepId) ? s : new Set([...s, stepId])));
  };
  // `pass` false is Overslaan: the screen is left without its steps
  // counting as answered.
  const go = (to, { pass = true } = {}) => {
    const j = flow.indexOf(to);
    if (j < 0 || j === idx) return;
    if (j > idx && pass) STEPS_OF[screen].forEach((s) => seen.current.add(s));
    setMoved(true);
    setDir(j > idx ? 1 : -1);
    setScreen(to);
    rootRef.current?.closest('.sst-page')?.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  const leave = (how) => {
    if (changed) { setAsking(how); return; }
    (how === 'close' ? onClose : onBack)();
  };
  const back = () => (idx === 0 ? leave('back') : go(flow[idx - 1]));
  const save = () => {
    const here = STEPS_OF[screen];
    const out = withAnswered(draftToSave(draft), new Set([...seen.current, ...here]));
    if (onSubmit) { onSubmit(out); return; }
    if (edit) {
      ts.commit(style.id, out);
      onDone(style.id, out, 'saved');
    } else {
      const id = ts.createFrom(out);
      onDone(id, out, 'created');
    }
  };

  // Escape: the discard question answers "keep editing"; otherwise it is
  // the close, which asks when the draft changed.
  React.useEffect(() => {
    escRef.current = () => {
      if (asking) { setAsking(null); return true; }
      if (changed) { setAsking('close'); return true; }
      return false;
    };
    return () => { escRef.current = null; };
  }, [escRef, asking, changed]);

  const keepRef = React.useRef(null);
  React.useEffect(() => { if (asking) keepRef.current?.focus(); }, [asking]);

  // The screen's heading takes focus when a screen arrives, and when the
  // wizard opens anywhere but a desktop's first screen (that one focuses
  // the name field).
  const [deskName] = React.useState(() => !edit && screen === 'who'
    && typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 769px) and (pointer: fine)').matches));
  const focusTitle = moved || !deskName;

  let body;
  if (screen === 'who') {
    body = (
      <WhoScreen
        draft={draft}
        set={set}
        group={group}
        autoName={!edit && !moved}
        onWho={(kind) => {
          setDraft(applyTemplate(draft, ts.draftFromTemplate(kind), touched));
          setTouched((s) => new Set([...s, 'name']));
        }}
      />
    );
  } else if (screen === 'stay') {
    body = <StayScreen draft={draft} set={set} stayTiers={stayTiers} />;
  } else if (screen === 'way') {
    body = <WayScreen draft={draft} set={set} />;
  } else if (screen === 'extras') {
    body = <ExtrasScreen draft={draft} set={set} />;
  } else if (screen === 'taste') {
    body = <TasteScreen draft={draft} set={set} />;
  } else {
    body = <ResultScreen draft={draft} destinations={destinations} focus={moved} />;
  }

  const name = styleName(t, draftToSave(draft));
  const canSave = edit || group || idx >= 1;

  return (
    <div className="stp-wz" ref={rootRef}>
      <header className="stp-wbar">
        <IconButton className="stp-disc" label={t('studio.close')} onClick={() => leave('close')}>
          <HouseIcon.close size={22} />
        </IconButton>
        <h1 className="stp-wbar-title" id="sst-title">
          <span className="stp-kicker">{t('studio.kicker')}</span>
          <span className="stp-wbar-name">{name}</span>
        </h1>
        {canSave ? (
          <Button variant="secondary" className="stp-keep" onClick={save} haptic="confirm">{t('studio.saveShort')}</Button>
        ) : <span className="stp-keep-room" aria-hidden="true" />}
      </header>

      <ol className={`stp-marks${edit ? ' is-edit' : ''}`} style={{ '--stp-n': screens.length }}>
        {screens.map((s, j) => {
          const state = j < idx ? 'is-done' : j === idx ? 'is-now' : 'is-rest';
          const dot = (
            <>
              <span className="stp-mark-dot" aria-hidden="true">{j < idx && <HouseIcon.check size={14} />}</span>
              <span className="stp-mark-word">{t(`studio.w.${s}`)}</span>
            </>
          );
          return (
            <li key={s} className={`stp-mark ${state}`}>
              {edit ? (
                <Pressable className="stp-mark-hit" aria-current={j === idx ? 'step' : undefined}
                  aria-label={t('studio.goTo', { step: t(`studio.w.${s}`) })} onClick={() => go(s)}>
                  {dot}
                </Pressable>
              ) : (
                <span className="stp-mark-hit" aria-hidden="true">{dot}</span>
              )}
            </li>
          );
        })}
      </ol>
      {!edit && !atResult && <p className="sr-only">{t('studio.stepAria', { n: idx + 1, total: screens.length, part: t(`studio.w.${screen}`) })}</p>}

      <div className={`stp-wz-grid${atResult ? ' is-result' : ''}`}>
        <div className="stp-wz-main">
          <Motion.div
            key={screen}
            className={`stp-screen is-${screen}`}
            initial={moved ? { opacity: 0, x: dir * 24 } : false}
            animate={{ opacity: 1, x: 0 }}
            transition={SPRING.surface}
          >
            {screen === 'taste'
              ? <TasteTop focus={focusTitle} onSkip={!edit ? () => go(RESULT, { pass: false }) : null} />
              : atResult ? null : <ScreenTitle focus={focusTitle}>{t(`studio.w.${screen}`)}</ScreenTitle>}
            {body}
          </Motion.div>
        </div>

        <aside className="stp-wz-side">
          {!atResult && (
            <div className="stp-preview" aria-hidden="true">
              <span className="stp-card is-still"><span className="stp-card-hit"><CardFace s={draft} t={t} /></span></span>
            </div>
          )}
          <div className="stp-foot">
            {asking ? (
              <div className="stp-discard" role="group" aria-labelledby="stp-discard-ask">
                <p className="stp-discard-ask" id="stp-discard-ask">{t('studio.discardAsk')}</p>
                <span className="stp-btns">
                  <Button ref={keepRef} variant="secondary" onClick={() => setAsking(null)}>{t('studio.keepEditing')}</Button>
                  <Button variant="danger" onClick={() => { const how = asking; setAsking(null); (how === 'close' ? onClose : onBack)(); }}>{t('studio.discard')}</Button>
                </span>
              </div>
            ) : (
              <span className="stp-btns is-dock">
                <IconButton className="stp-back" label={idx === 0 ? t('studio.backToStyles') : t('studio.back')} onClick={back}>
                  <HouseIcon.prev size={24} />
                </IconButton>
                {atResult ? (
                  <Button variant="primary" className="stp-go" onClick={save} haptic="confirm">{t('studio.saveResult')}</Button>
                ) : (
                  <Button variant="primary" className="stp-go" iconEnd={<ArrowRightIcon size={20} />} onClick={() => go(flow[idx + 1])}>
                    {t('studio.next')}
                  </Button>
                )}
              </span>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { StyleCover } from '../../../browse/styles/StyleCover.jsx';
import { styleName } from '../../../browse/styles/styleBits.jsx';
import { openStudio } from '../../../browse/styles/studioDoors.js';
import { useStartLabel, useTownName } from './useTownName.js';
import { StyleStack } from '../home/StyleStack.jsx';
import { useHoldApp } from '../StyleBar.jsx';
import { holdForTrip } from '../styleSeed.js';
import { useBcp47, useMonths } from '../flowHooks.js';
import { FlowTicket } from './FlowTicket.jsx';
import { whenShort } from './ticketText.js';

/** Which part of the ticket a question is (the step you are on lifts). */
const NOW_OF = { from: 'from', when: 'when', who: 'who', ages: 'who' };

/**
 * The ticket at the top of every question (K1 Plan round 2, c02, comp v4
 * final-00 to 05, owner notes 81 and 83): Van and Naar on the route arc, the
 * trip's style as the stack mark, Wanneer and Wie as pills. The step you are
 * on lifts (cream and a terracotta ring); a tap on a part goes to its step.
 * The style mark opens the style stack, where a pick is for this trip.
 *
 *   settings   the trip's settings (Tell passes its live, read ones)
 *   screen     the question on screen
 *   onGo(id)   go to that step ('from', 'when', 'who', 'tell')
 */
export function QuestionTicket({ settings, screen, onGo, save = null }) {
  const { t, lang } = useI18n();
  const app = useSettings();
  const hold = useHoldApp();
  const months = useMonths();
  const bcp47 = useBcp47();
  const ts = app?.travelStyles || null;
  const [stack, setStack] = useState(false);
  const markRef = useRef(null);
  const st = settings.style ? (ts?.list || []).find((x) => x.id === settings.style) || null : null;

  const own = settings.from?.name ? settings.from : null;
  const ownName = useTownName(own?.name || '', own?.lat, own?.lng ?? own?.lon, lang);
  const start = useStartLabel(lang);
  const from = own ? ownName : start;
  const to = (settings.places || []).filter((p) => p?.name).slice(0, 2).map((p) => p.name).join(', ');
  const when = useMemo(() => whenShort(settings.when, {
    t, locale: bcp47, monthName: (m) => months.find((x) => x.m === m)?.label || '',
  }), [settings.when, t, bcp47, months]);
  const n = (settings.party.adults || 0) + (settings.party.kids || 0) + (settings.party.babies || 0);
  const who = n === 1 ? t('pf.r2.person1') : t('pf.r2.persons', { n });

  const pickStyle = (id) => {
    if (!save) return;
    const next = holdForTrip(settings, 'style', id, hold);
    if (next !== settings) save(next);
  };
  const onStyle = ts ? () => (ts.list?.length ? setStack(true) : openStudio(ts)) : null;

  return (
    <>
      <FlowTicket
        className="r2q-ticket"
        from={from}
        to={to || t('pf.r2.anywhere')}
        onFrom={screen === 'from' ? null : () => onGo('from')}
        onTo={screen === 'tell' ? null : () => onGo('tell')}
        now={NOW_OF[screen] || null}
        style={ts ? {
          cover: st ? <StyleCover style={st} tone={st.tone} /> : null,
          name: st ? styleName(t, st) : t('pf.style.none'),
          onClick: onStyle,
        } : null}
        pills={[
          { key: 'when', icon: 'calendar', text: when || t('pf.r2.whenOpen'), open: !when, onClick: screen === 'when' ? null : () => onGo('when'), label: `${t('pf.step.when')}: ${when || t('pf.r2.whenOpen')}` },
          { key: 'who', icon: 'people', text: who, onClick: screen === 'who' ? null : () => onGo('who'), label: `${t('pf.step.who')}: ${who}` },
        ]}
        markRef={markRef}
      />
      {stack && ts && (
        <StyleStack ts={ts} activeId={settings.style || ''} onPick={pickStyle}
          onClose={() => { setStack(false); markRef.current?.focus?.(); }} />
      )}
    </>
  );
}

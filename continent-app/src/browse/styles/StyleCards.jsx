import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { formatMoney } from '../../lib/money.js';
import { partyText } from '../../lib/party.js';
import { radioGroupKeyDown, useRovingRadios } from '../../components/ui/radioGroup.js';
import { styleName } from './styleBits.jsx';
import { StyleCover } from './StyleCover.jsx';

/**
 * The travel style cards (G12; K1 round 4, comp v8): one radio per style,
 * each a big card with its own drawn cover in its tone, so arrow keys move
 * between styles and a tap or Space switches every price at once.
 *
 *   <StyleCards list={ts.list} activeId={ts.activeId} onPick={ts.switchTo}
 *     label="Your travel styles" figures={useStyleFigures(ts.list, dests)} />
 *
 * Props
 *   list, activeId, onPick(id)   the styles, the one in use, the switch
 *   label                         the radiogroup's accessible name
 *   figures                       Map id -> day euros (useStyleFigures); a
 *                                 style with no figure shows none, never a guess
 *   aside(style)                  a node on the card, outside the radio (the
 *                                 "..." button); never nested in it
 *   below(style)                  a node under the card (the held strip)
 *   fresh                         the id of a style just made: it rises in
 *                                 and its figure counts up once
 *
 * On the card: the name, three facts as icon and word (who, the bed, the
 * way there) and the day figure as the loudest thing; the card in use has
 * the terracotta ring and "In gebruik".
 */
export function StyleCards({ list, activeId, onPick, label, figures = null, aside = null, below = null, fresh = '' }) {
  const { t } = useI18n();
  const ref = React.useRef(null);
  useRovingRadios(ref);
  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label={label}
      className="stp-cards"
      onKeyDown={(e) => { if (e.target.getAttribute('role') === 'radio') radioGroupKeyDown(e); }}
    >
      {list.map((s) => (
        <div key={s.id} className="stp-card-slot">
          <StyleCard
            s={s}
            t={t}
            on={s.id === activeId}
            fig={figures?.get(s.id) ?? null}
            fresh={fresh === s.id}
            onPick={onPick}
            aside={aside ? aside(s) : null}
          />
          {below ? below(s) : null}
        </div>
      ))}
    </div>
  );
}

const WAY_GLYPH = { plane: HouseIcon.flight, train: HouseIcon.train, bus: HouseIcon.bus, car: HouseIcon.car, any: HouseIcon.route };

/** The style's meta items: who comes, where it sleeps, the way there. */
// eslint-disable-next-line react-refresh/only-export-components -- shared with the studio's tests and the filter line
export function styleMeta(t, s) {
  const way = WAY_GLYPH[s.way] ? s.way : 'any';
  return [
    { key: 'who', Icon: HouseIcon.people, text: partyText(t, { adults: s.who.adults, children: s.who.kids, babies: s.who.babies }) },
    { key: 'bed', Icon: HouseIcon.bed, text: t(`stay.${s.stay}`) },
    { key: 'way', Icon: WAY_GLYPH[way], text: t(`way.${way}`) },
  ];
}

/**
 * A card's face (comp v9, owner note 65): the clay cover as a band with the
 * name top left and the day figure bottom left, both on the cover's empty
 * side so they never cross its objects; "In gebruik" above the name; the
 * facts as icon and word in a row under the band, on the card's ground.
 * Drawn by the radio card, the wizard's preview and the group page (lane G).
 */
export function CardFace({ s, t, on = false, fig = null, shown = null }) {
  const name = styleName(t, s);
  const ghost = fig != null ? formatMoney(fig, { precision: 'whole' }) : '';
  const price = fig != null ? formatMoney(shown ?? fig, { precision: 'whole' }) : '';
  return (
    <>
      <span className="stp-card-art">
        <StyleCover style={s} tone={s.tone} />
        <span className="stp-card-top">
          {on && (
            <span className="stp-inuse">
              <span className="stp-inuse-tick" aria-hidden="true"><HouseIcon.check size={12} /></span>
              {t('studio.inUse')}
            </span>
          )}
          <span className="stp-card-name">{name}</span>
        </span>
        {fig != null && (
          <span className="stp-card-fig">
            <span className="stp-card-ghost" aria-hidden="true">{ghost}</span>
            <span className="stp-card-val">{price}</span>
            <span className="sr-only">{t('studio.perDayPerson')}</span>
          </span>
        )}
      </span>
      <span className="stp-card-facts">
        {styleMeta(t, s).map(({ key, Icon, text }) => (
          <span key={key} className="stp-card-fact"><Icon size={18} />{text}</span>
        ))}
      </span>
    </>
  );
}

function StyleCard({ s, t, on, fig, fresh, onPick, aside }) {
  const shown = useCountUp(fig, fresh);
  return (
    <div className={`stp-card${on ? ' is-on' : ''}${fresh ? ' is-fresh' : ''}`}>
      <Pressable
        role="radio"
        aria-checked={on}
        className="stp-card-hit"
        data-sid={s.id}
        haptic={on ? null : 'tick'}
        onClick={() => { if (!on) onPick(s.id); }}
      >
        <CardFace s={s} t={t} on={on} fig={fig} shown={shown} />
      </Pressable>
      {aside}
    </div>
  );
}

const prefersLess = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** A figure that counts up once from a third of its value (a style just
 *  made, the wizard's result), on the house settle curve's length; the end
 *  value at once under reduced motion or when there is nothing to count. */
// eslint-disable-next-line react-refresh/only-export-components -- shared with the wizard's result
export function useCountUp(value, run) {
  // Under reduced motion the first frame is already the end value: no
  // partial figure, not even for one paint.
  const [shown, setShown] = React.useState(() => (run && value != null && !prefersLess() ? value / 3 : null));
  React.useEffect(() => {
    if (!run || value == null) { setShown(null); return undefined; }
    if (prefersLess()) { setShown(null); return undefined; }
    const from = value / 3;
    const ms = 640;
    let raf = 0;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      const ease = 1 - (1 - k) ** 3;
      setShown(k >= 1 ? null : from + (value - from) * ease);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [run, value]);
  return shown;
}

import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import '../../../styles/99-plan-r2-ticket.css';

/**
 * K1 Plan round 2 (owner notes 80 to 84, comp v4 "Viantra, Plan ronde 2"):
 * the shared parts of the ticket that runs through the whole Plan flow.
 *
 *   RouteArc   the dotted arc between Van and Naar. Its two ends are drawn in
 *              HTML, never inside the stretched drawing, so they stay round
 *              (note 83: "it feels cut off").
 *   StyleMark  the style as a little stack of cards: the style's own cover on
 *              the front card, or a plus when there is none (note 81 a). The
 *              same mark on Plan home, in the flow and on the trips list.
 *   FlowTicket the ticket at the top of every question (variant "full") and,
 *              on one line, over the trips (variant "line"). It shows the
 *              answers so far; a part with a tap goes to its step; the step
 *              you are on lifts as a cream card with a terracotta ring (note
 *              83: never a filled block); an open answer reads in terracotta.
 */

export function RouteArc({ className = '' }) {
  return (
    <span className={`r2-arc${className ? ` ${className}` : ''}`} aria-hidden="true">
      <svg viewBox="0 0 100 24" preserveAspectRatio="none" focusable="false">
        <path d="M0 19 C 28 1, 72 1, 100 19" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  );
}

/**
 * cover: an image url, a cover node (the style's own StyleCover, which fills
 * the front card) or null for the plus; label: the word under it (omit for none).
 */
export function StyleMark({ cover = null, label = '', className = '' }) {
  const face = typeof cover === 'string' ? <img src={cover} alt="" loading="lazy" decoding="async" /> : cover;
  return (
    <span className={`r2-smk-l${className ? ` ${className}` : ''}`}>
      <span className={`r2-smk${cover ? ' is-on' : ''}`} aria-hidden="true">
        <i className="r2-smk-c3" />
        <i className="r2-smk-c2" />
        <i className="r2-smk-c1">{face || <HouseIcon.plus size={18} />}</i>
      </span>
      {label && <span className="r2-smk-w">{label}</span>}
    </span>
  );
}

const Part = React.forwardRef(function Part({ onClick, className, children, ...rest }, ref) {
  if (!onClick) return <span ref={ref} className={className} {...rest}>{children}</span>;
  return <Pressable ref={ref} className={className} haptic="tick" onClick={onClick} {...rest}>{children}</Pressable>;
});

/**
 *   from, to          the words; an empty `to` reads "Waar?" in terracotta
 *   onFrom, onTo      taps to those steps (a part without a tap is words)
 *   style             { cover, name, onClick } or null to hide the mark
 *   pills             [{ key, icon (HouseIcon name), text, open, onClick, label }]
 *                     open: the answer is still open (terracotta words)
 *   now               the key of the step you are on ('from', 'to' or a pill key)
 *   variant           'full' (the questions) or 'line' (over the trips)
 *   line              for 'line': { title, sub } on the stub right of the perforation
 *   onLine            for 'line': the whole ticket's tap (opens the basics)
 */
// The ref reaches the line ticket's pressable (lane L: the settings sheet
// gives focus back to it) or the full ticket's box.
export const FlowTicket = React.forwardRef(function FlowTicket({
  from = '', to = '', onFrom = null, onTo = null,
  style = null, pills = [], now = null,
  variant = 'full', line = null, onLine = null, className = '', markRef = null,
}, ref) {
  const { t } = useI18n();
  const mark = style ? <StyleMark cover={style.cover || null} label={t('pf.tk.style')} /> : null;
  if (variant === 'line') {
    const body = (
      <>
        <span className="r2-tk-rt">
          <span className="r2-tk-c"><span className="r2-tk-k">{t('pf.tk.from')}</span><b className="r2-tk-v">{from || t('pf.tk.pick')}</b></span>
          <RouteArc />
          <span className="r2-tk-c"><span className="r2-tk-k">{t('pf.tk.to')}</span><b className={`r2-tk-v${to ? '' : ' is-open'}`}>{to || t('pf.tk.where')}</b></span>
        </span>
        <span className="r2-tk-perf" aria-hidden="true" />
        <span className="r2-tk-st">
          <span className="r2-tk-lines">{line?.title && <b>{line.title}</b>}{line?.sub && <small>{line.sub}</small>}</span>
          {mark}
        </span>
      </>
    );
    return onLine
      ? <Pressable ref={ref} className={`r2-tk r2-tk--line${className ? ` ${className}` : ''}`} haptic="tick" onClick={onLine}>{body}</Pressable>
      : <div ref={ref} className={`r2-tk r2-tk--line${className ? ` ${className}` : ''}`}>{body}</div>;
  }
  return (
    <div ref={ref} className={`r2-tk r2-tk--full${className ? ` ${className}` : ''}`}>
      <div className="r2-tk-route">
        <Part className={`r2-tk-c${now === 'from' ? ' is-now' : ''}`} onClick={onFrom} aria-current={now === 'from' ? 'step' : undefined}>
          <span className="r2-tk-k">{t('pf.tk.from')}</span><b className={`r2-tk-v${from ? '' : ' is-open'}`}>{from || t('pf.tk.pick')}</b>
        </Part>
        <RouteArc />
        <Part className={`r2-tk-c${now === 'to' ? ' is-now' : ''}`} onClick={onTo} aria-current={now === 'to' ? 'step' : undefined}>
          <span className="r2-tk-k">{t('pf.tk.to')}</span><b className={`r2-tk-v${to ? '' : ' is-open'}`}>{to || t('pf.tk.where')}</b>
        </Part>
        {style && (style.onClick
          ? <Pressable ref={markRef} className="r2-tk-sty" haptic="tick" onClick={style.onClick} aria-haspopup="dialog" aria-label={style.name ? `${t('pf.tk.style')}: ${style.name}` : t('pf.tk.style')}>{mark}</Pressable>
          : <span className="r2-tk-sty">{mark}</span>)}
      </div>
      {pills.length > 0 && (
        <>
          <span className="r2-tk-perf r2-tk-perf--h" aria-hidden="true" />
          <div className="r2-tk-row">
            {pills.map((p) => {
              const Icon = HouseIcon[p.icon] || null;
              const cls = `r2-tk-p${now === p.key ? ' is-now' : ''}${p.open && now !== p.key ? ' is-open' : ''}`;
              return (
                <Part key={p.key} className={cls} onClick={p.onClick || null} aria-label={p.label || undefined}
                  aria-current={now === p.key ? 'step' : undefined}>
                  {Icon && <Icon size={16} />}<span>{p.text}</span>
                </Part>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
});

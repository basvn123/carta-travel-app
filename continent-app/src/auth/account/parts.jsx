import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { Switch } from '../../components/ui/index.js';
import { ApIcon } from './icons.jsx';

/**
 * The Account page's own pieces (K1, the account round, comp v2): a group is
 * one sand card, a row is an icon square, one name, its value and one thing
 * it does. No captions under rows.
 * Styles: src/styles/99-account-a.css (class prefix .ap-), loaded by
 * AccountPanel.jsx.
 */

/** A plain left click, the one a link may turn into an in-app step. */
function plainClick(e) {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

/** An in-app link: a plain click steps inside the app, any other opens the address. */
export const StepLink = React.forwardRef(function StepLink({ href, onStep, children, ...rest }, ref) {
  return (
    <a
      ref={ref}
      href={href}
      onClick={(e) => { if (!plainClick(e)) return; e.preventDefault(); onStep(e); }}
      {...rest}
    >
      {children}
    </a>
  );
});

/**
 * One row. With `href` it is a link (it opens a page), with `onClick` alone a
 * button (it does something, or opens its editor right under it when
 * `expanded` is given); with neither it is static and its `children` hold
 * the control.
 */
export function Row({ icon: Icon, label, value = null, href, onClick, expanded, rowRef, children = null, external = false }) {
  const inner = (
    <>
      {Icon && <span className="ap-row-i"><Icon /></span>}
      <span className="ap-row-nm">{label}</span>
      {value != null && value !== '' && <span className="ap-row-v">{value}</span>}
      {children}
      {(href || onClick) && <span className={`ap-row-go${expanded ? ' is-open' : ''}`}><ApIcon.chev size={18} /></span>}
    </>
  );
  if (href && external) return <a className="ap-row" href={href} ref={rowRef}>{inner}</a>;
  if (href) return <StepLink className="ap-row" href={href} onStep={onClick} ref={rowRef}>{inner}</StepLink>;
  if (onClick) {
    return <Pressable className="ap-row" haptic="tick" onClick={onClick} ref={rowRef} aria-expanded={expanded}>{inner}</Pressable>;
  }
  return <div className="ap-row">{inner}</div>;
}

/** A setting that applies at once; the whole row is the switch. */
export function SwitchRow(props) {
  return <div className="ap-row is-switch"><Switch {...props} /></div>;
}

/** Rows together on one card, under their small heading. */
export function Group({ id, title, children }) {
  const kids = React.Children.toArray(children).filter(Boolean);
  if (!kids.length) return null;
  return (
    <section className="ap-group" aria-labelledby={title ? id : undefined}>
      {title && <h2 className="ap-group-h" id={id} tabIndex={-1} data-focus-quiet="">{title}</h2>}
      <div className="ap-card">{kids}</div>
    </section>
  );
}

/** Something could not be read: one line and the way to try again. */
export function ReadFailed({ line, again, onAgain }) {
  return (
    <div className="ap-failed" role="alert">
      <span>{line}</span>
      <Pressable className="ap-again" haptic="tick" onClick={onAgain}><ApIcon.again size={18} stroke={2.4} />{again}</Pressable>
    </div>
  );
}

/** A date as "12 Mar 2027" in the reader's language. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function fmtDate(iso, locale) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
  } catch { return ''; }
}

/*
 * Button, the one shared button (T335, extended for Lagoon in T422).
 *
 * Provenance: read from shadcn/ui, "Button" (https://ui.shadcn.com/docs/components/button),
 * read 2026-10-03, MIT licence. Taken: one component with a few named variants
 * and sizes, native <button> semantics, a default type of "button" so it never
 * submits a form by accident, and every other prop passed through. Left behind:
 * Tailwind, class-variance-authority, Radix Slot (asChild), the zinc palette,
 * ring focus and every dark: class. The styling is src/styles/03-button.css.
 *
 * Variants (DESIGN.md, Interaction)
 *   primary    the one action of a view: --action fill
 *   secondary  the default: --surface with a --border edge
 *   quiet      an offer inside a bar or a row: brown text, no fill ("ghost" is an alias)
 *   danger     erases something, nothing else: --danger fill
 * Sizes
 *   md  at least --tap high (default)
 *   sm  inline, inside a bar; 32 px on a fine pointer, --tap on touch
 * Options
 *   loading    keeps the width, shows a spinner, sets aria-busy and blocks clicks
 *   iconStart, iconEnd   an icon node beside the label; hidden from assistive tech
 *   block      fills the width of its container
 *   href       a link styled as a button (T1121, G2): renders <a> with the same
 *              classes, for a step that navigates; `external` opens it in a
 *              new tab with rel="noopener noreferrer". type, disabled and
 *              loading do not apply to a link.
 *   iconAfter  for links only: a node placed bare after the label (an
 *              external-link glyph that carries its own aria-hidden, or an
 *              sr-only "opens in a new tab")
 *
 * Labels are passed as children by the caller, who owns the i18n key. Verb
 * first, sentence case, no terminal punctuation.
 */
import React from 'react';
import { haptic as buzz } from '../../lib/haptics.js';
import { HouseIcon } from '../HouseIcons.jsx';

const VARIANTS = ['primary', 'secondary', 'quiet', 'danger'];
const SIZES = ['md', 'sm'];

export const Button = React.forwardRef(function Button(
  {
    variant = 'secondary', size = 'md', type = 'button', loading = false, block = false,
    iconStart = null, iconEnd = null, className = '', disabled, onClick, children,
    href = null, external = false, rel, iconAfter = null, haptic = null, go = false, state = null, ...rest
  },
  ref
) {
  const v = variant === 'ghost' ? 'quiet' : VARIANTS.includes(variant) ? variant : 'secondary';
  const s = SIZES.includes(size) ? size : 'md';
  // A commit button (save, add, submit) passes haptic="confirm" (or "tick",
  // "warn"): one haptic after its handler, on a touch only (lib/haptics.js).
  const press = haptic && onClick ? (e) => { onClick(e); buzz(haptic); } : onClick;
  // K1 (reel tabs v2): `go` is the one loud pill of a step, its arrow in a
  // disc at the end; `state` ('done' | 'failed') shows what the tap came to,
  // only ever after a real result (no faked wait).
  const st = state === 'done' || state === 'failed' ? state : null;
  if (go && !iconEnd) iconEnd = st === 'done' ? <HouseIcon.check size={20} /> : <HouseIcon.arrow size={22} />;
  const cls = ['btn', `btn-${v}`, s === 'sm' && 'btn-sm', block && 'btn-block', loading && 'is-loading', go && 'btn-go', st && `is-${st}`, className]
    .filter(Boolean).join(' ');
  if (href != null) {
    return (
      <a ref={ref} className={cls} href={href}
        {...(external ? { target: '_blank', rel: rel || 'noopener noreferrer' } : rel ? { rel } : {})}
        onClick={press} {...rest}>
        {iconStart && <span className="btn-icon" aria-hidden="true">{iconStart}</span>}
        <span className="btn-label">{children}</span>
        {iconEnd && <span className="btn-icon" aria-hidden="true">{iconEnd}</span>}
        {iconAfter}
      </a>
    );
  }
  return (
    <button
      ref={ref}
      type={type}
      className={cls}
      disabled={disabled}
      aria-busy={loading || undefined}
      onClick={loading ? (e) => e.preventDefault() : press}
      {...rest}
    >
      {iconStart && <span className="btn-icon" aria-hidden="true">{iconStart}</span>}
      <span className="btn-label">{children}</span>
      {iconEnd && <span className="btn-icon" aria-hidden="true">{iconEnd}</span>}
      {loading && <span className="btn-spinner" aria-hidden="true" />}
    </button>
  );
});

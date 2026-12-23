import React, { useMemo } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { CheckIcon, CloseIcon } from '../../components/Icons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { MIN_PASSWORD_LENGTH, passwordStrength, checkPasswordRules } from '../../lib/passwordStrength.js';
import { PasswordField } from '../PasswordField.jsx';

/** The small parts the account's forms share (profile, password, download, delete). */

/**
 * A field's verdict, sitting at the end of its label line.
 *
 * The profile form asks for three things that can each be wrong on their own,
 * and a single error at the foot of the form makes you work out which. A mark
 * per field answers that before you press anything. It stays away until the
 * field has something in it or has been touched, so an untouched form is not
 * a column of red.
 */
export function FieldMark({ show, ok, okLabel, badLabel }) {
  if (!show) return null;
  return (
    <span className={`auth-mark${ok ? ' is-ok' : ' is-bad'}`} title={ok ? okLabel : badLabel}>
      {ok ? <CheckIcon size={11} /> : <CloseIcon size={11} />}
      <span className="sr-only">{ok ? okLabel : badLabel}</span>
    </span>
  );
}

/** Label plus, when there is one, the field's verdict at the far end. */
export function FieldLabel({ htmlFor, children, mark }) {
  return (
    <div className="auth-label-row">
      <label className="auth-label" htmlFor={htmlFor}>{children}</label>
      {mark}
    </div>
  );
}

/**
 * What the new password still needs, ticked off as it is typed.
 *
 * Two readings of the same secret, kept side by side on purpose. The checklist
 * is the floor the form enforces and it is learnable: two rules (length, and
 * no word from the account or Viantra's name; T1164-f), each either met or
 * not. The meter underneath is the measurement, said as a word: weak, fair or
 * strong. Neither is enough on its own, which is why the button gates on the
 * first and nobody is nagged about the second.
 *
 * It renders nothing until there is something to check, so the closed form is
 * three fields and a button rather than a page of conditions.
 */
export function PasswordChecklist({ password, context }) {
  const { t } = useI18n();
  const strength = useMemo(() => passwordStrength(password), [password]);
  const rules = checkPasswordRules(password, context);
  if (!password) return null;
  const labels = {
    len: t('account.reqLength', { n: MIN_PASSWORD_LENGTH }),
    context: t('account.reqContext'),
  };
  return (
    <div className="pw-gauge">
      <ul className="pw-reqs">
        {rules.map((r) => (
          <li key={r.key} className={`pw-req${r.met ? ' met' : ''}`}>
            {r.met ? <CheckIcon size={13} /> : <span className="pw-req-dot" />}
            {labels[r.key]}
          </li>
        ))}
      </ul>
      <div className={`pw-strength ${strength.level}`}>
        <div className="pw-strength-track" aria-hidden="true">
          {[1, 2, 3].map((seg) => (
            <span key={seg} className={`pw-strength-seg${strength.score >= seg ? ' on' : ''}`} />
          ))}
        </div>
        <span className="pw-strength-label">{t(`account.strength.${strength.level}`)}</span>
      </div>
    </div>
  );
}

/** Success is announced once, dismissibly. A banner that cannot be closed
 *  becomes furniture on the next visit to the page. */
export function Notice({ children, onClose }) {
  const { t } = useI18n();
  return (
    <div className="auth-banner" role="status">
      <CheckIcon size={14} />
      <span className="auth-banner-text">{children}</span>
      <Pressable className="auth-banner-x" haptic="tick" onClick={onClose} aria-label={t('account.dismissNotice')}>
        <CloseIcon size={13} />
      </Pressable>
    </div>
  );
}

/**
 * The proof asked before a download or a delete: the password, or for a
 * Google-only account, which has none, the address typed out. That is not
 * proof of identity the way a password is, but it is deliberate enough that
 * nobody deletes a trip archive by pressing a button twice.
 */
export function ProveIt({ id, hasPassword, email, password, onPassword, typed, onTyped }) {
  const { t } = useI18n();
  if (hasPassword) {
    return (
      <PasswordField
        id={`${id}-pw`}
        label={t('account.deleteConfirmPassword')}
        value={password}
        onChange={onPassword}
        autoComplete="current-password"
        placeholder={t('account.currentPasswordPlaceholder')}
      />
    );
  }
  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={`${id}-email`}>{t('account.deleteConfirmEmail', { email })}</label>
      <input id={`${id}-email`} type="text" autoComplete="off" value={typed} onChange={(e) => onTyped(e.target.value)} />
    </div>
  );
}

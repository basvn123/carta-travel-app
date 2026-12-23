import React, { useEffect, useState } from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { useAuth } from '../AuthContext.jsx';
import { authErrorText, profileErrorText } from '../authErrors.js';
import { saveMyProfile, normaliseHandle, handleProblem, HANDLE_MAX } from '../profiles.js';
import { ApIcon } from './icons.jsx';
import { FieldLabel, FieldMark, Notice } from './fields.jsx';
import { ReadFailed } from './parts.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The avatar shelf. Deliberately short: a grid of every emoji is a keyboard
// rather than a choice, and these have to read at 20px inside a small circle.
const AVATAR_EMOJI = [
  '\u{1F9F3}', '\u{2708}\u{FE0F}', '\u{1F5FA}\u{FE0F}', '\u{1F3D4}\u{FE0F}', '\u{1F3D6}\u{FE0F}', '\u{1F686}',
  '\u{1F6F6}', '\u{1F3D5}\u{FE0F}', '\u{1F9ED}', '\u{1F320}', '\u{2615}', '\u{1F42C}',
];

/**
 * Your profile: the face, the name, the handle and the address. Emoji, not
 * an upload: migration 010 rules photographs out on purpose, because a
 * picture of a person is the one thing here that would need moderating.
 *
 *   profile  useMyProfile; the handle and the face show once it is read
 */
export function ProfileView({ user, profile, monogram, since }) {
  const { t } = useI18n();
  const { updateProfile } = useAuth();
  const storedName = user.user_metadata?.full_name?.trim() || '';
  const storedEmail = user.email || '';
  const known = profile.state === 'ok';
  const [name, setName] = useState(storedName);
  const [email, setEmail] = useState(storedEmail);
  const [handle, setHandle] = useState(profile.handle);
  const [emoji, setEmoji] = useState(profile.emoji);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // Seeded again when the account itself changes. Keyed on the values rather
  // than the user object, so a token refresh does not wipe what is half typed.
  useEffect(() => { setName(storedName); setEmail(storedEmail); }, [storedName, storedEmail]);
  useEffect(() => { setHandle(profile.handle); setEmoji(profile.emoji); }, [profile.handle, profile.emoji]);

  const emailChanged = email.trim().toLowerCase() !== storedEmail.toLowerCase();
  const handleChanged = known && handle !== profile.handle;
  const emojiChanged = known && emoji !== profile.emoji;
  const nameChanged = name.trim() !== storedName;
  const dirty = nameChanged || emailChanged || handleChanged || emojiChanged;
  // The rule shows when it is being broken, and not before.
  const handleUnfit = known && !!handle && !!handleProblem(handle);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const nextName = name.trim();
    const nextEmail = email.trim();
    if (!nextName) { setError(t('account.errNameEmpty')); return; }
    if (!EMAIL_RE.test(nextEmail)) { setError(t('account.errEmailInvalid')); return; }
    const problem = handleChanged ? handleProblem(handle) : null;
    if (problem) { setError(t(problem)); return; }
    setBusy(true);
    try {
      // The handle goes first: it is the one field that can be refused by
      // somebody else's choice, and failing after the email change had already
      // been sent would leave the account half saved.
      if (handleChanged || emojiChanged) {
        try {
          await saveMyProfile(user.id, {
            ...(handleChanged ? { handle } : {}),
            ...(emojiChanged ? { avatarEmoji: emoji } : {}),
          });
          profile.saved({ handle, emoji });
        } catch (err) {
          // Taken, and that is all anybody is told. Who holds it is not the
          // asker's business, and answering would make the lookup a directory.
          setError(profileErrorText(err, t));
          return;
        }
      }
      if (nameChanged || emailChanged) {
        const { emailPending } = await updateProfile({
          fullName: nameChanged ? nextName : undefined,
          email: emailChanged ? nextEmail : undefined,
        });
        if (emailPending) { setNotice(t('account.emailPending', { email: nextEmail })); return; }
      }
      setNotice(t('account.profileSaved'));
    } catch (err) {
      setError(authErrorText(err, t, 'account.errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="ap-prof">
        <span className="ap-face" aria-hidden="true">{emoji || monogram}</span>
        {known && (
          <Pressable className="ap-pill is-small" haptic="tick" onClick={() => setAvatarOpen((v) => !v)} aria-expanded={avatarOpen}>
            <ApIcon.pen size={18} stroke={2.2} />{t('profile.editAvatar')}
          </Pressable>
        )}
        {since && <p className="ap-prof-since">{t('ac.memberSince', { date: since })}</p>}
        {avatarOpen && (
          <div className="ap-faces" role="group" aria-label={t('profile.editAvatar')}>
            {AVATAR_EMOJI.map((x) => (
              <Pressable key={x} haptic="tick" onClick={() => setEmoji(x === emoji ? '' : x)} aria-pressed={x === emoji}>{x}</Pressable>
            ))}
          </div>
        )}
      </div>
      {profile.state === 'failed' && (
        <ReadFailed line={t('acp.profileFailed')} again={t('acp.again')} onAgain={profile.retry} />
      )}
      <form className="ap-form auth-form" onSubmit={save} noValidate>
        <div className="auth-field">
          <FieldLabel
            htmlFor="acct-name"
            mark={<FieldMark show={!!name || nameChanged} ok={!!name.trim()} okLabel={t('profile.markOk')} badLabel={t('account.errNameEmpty')} />}
          >
            {t('account.name')}
          </FieldLabel>
          <input id="acct-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {known && (
          <div className="auth-field">
            <FieldLabel
              htmlFor="acct-handle"
              mark={<FieldMark show={!!handle || handleChanged} ok={!handleProblem(handle)} okLabel={t('profile.markOk')} badLabel={t('profile.markHandleBad')} />}
            >
              {t('profile.handle')}
            </FieldLabel>
            <div className="acct-handle-row">
              <span className="acct-handle-at" aria-hidden="true">@</span>
              <input
                id="acct-handle"
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck="false"
                maxLength={HANDLE_MAX}
                value={handle}
                onChange={(e) => setHandle(normaliseHandle(e.target.value))}
                aria-describedby={handleUnfit ? 'acct-handle-hint' : undefined}
              />
            </div>
            {handleUnfit && <div className="auth-hint" id="acct-handle-hint" role="status">{t('profile.handleHint')}</div>}
          </div>
        )}
        <div className="auth-field">
          <FieldLabel
            htmlFor="acct-email"
            mark={<FieldMark show={!!email || emailChanged} ok={EMAIL_RE.test(email.trim())} okLabel={t('profile.markOk')} badLabel={t('account.errEmailInvalid')} />}
          >
            {t('account.email')}
          </FieldLabel>
          <input id="acct-email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {emailChanged && <div className="auth-hint">{t('account.emailChangeHint')}</div>}
        </div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
        <Pressable type="submit" className="ap-pill is-go" disabled={!dirty || busy} aria-busy={busy || undefined}>
          {busy ? t('account.pleaseWait') : t('account.saveProfile')}
        </Pressable>
      </form>
    </>
  );
}

import React from 'react';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { COUNTRY_TOTAL } from './useAccountFacts.js';
import { ApIcon } from './icons.jsx';
import { StepLink } from './parts.jsx';

/** How many country stamps the cover shows. */
const STAMPS = 6;

/** A long name steps down in size so it stays whole on the cover. */
const nameSize = (name) => (name.length > 26 ? 'xs' : name.length > 18 ? 's' : name.length > 14 ? 'm' : 'l');

/**
 * The page opens on the traveller (owner note 89): their face, name and
 * handle, the pencil to the profile, and the countries as stamps. The foot is
 * one button: it opens the countries, or reads them again when that failed.
 *
 *   facts    useAccountFacts (loaded, failed, been, retry)
 *   profile  useMyProfile (state, handle, retry)
 */
export function Passport({ face, name, profile, facts, profileHref, onProfile, onCountries, countriesRef }) {
  const { t } = useI18n();
  const n = facts.been.length;
  const empty = facts.loaded && !facts.failed && !n;
  let foot = null;
  if (facts.failed) foot = t('acp.factsFailed');
  else if (facts.loaded) foot = n ? t('acp.countries', { n, total: COUNTRY_TOTAL }) : t('acp.firstStamp');
  return (
    <section className={`ap-pass${empty ? ' is-empty' : ''}`} aria-label={name}>
      <svg className="ap-crest" viewBox="0 0 100 100" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
        <circle cx="50" cy="50" r="47" strokeWidth="2" />
        <circle cx="50" cy="50" r="40" strokeWidth="1" strokeDasharray="2 2.4" />
        <circle cx="50" cy="50" r="26" strokeWidth="1.6" />
      </svg>
      <span className="ap-face" aria-hidden="true">{face}</span>
      <StepLink className="ap-pen" href={profileHref} onStep={onProfile} aria-label={t('ac.editProfile')}>
        <ApIcon.pen size={20} stroke={2.2} />
      </StepLink>
      <p className={`ap-name is-${nameSize(name)}`}>{name}</p>
      {profile.state === 'failed' && (
        <p className="ap-handle" role="alert">
          {t('acp.profileFailed')}{' '}
          <Pressable className="ap-handle-go" haptic="tick" onClick={profile.retry}>{t('acp.again')}</Pressable>
        </p>
      )}
      {profile.state === 'ok' && (
        <p className="ap-handle">
          {profile.handle
            ? `@${profile.handle}`
            : <StepLink className="ap-handle-go is-plain" href={profileHref} onStep={onProfile}>{t('acp.pickHandle')}</StepLink>}
        </p>
      )}
      <Pressable
        ref={countriesRef}
        className="ap-stamps"
        haptic="tick"
        onClick={facts.failed ? facts.retry : onCountries}
        disabled={!facts.loaded}
        aria-haspopup={facts.failed ? undefined : 'dialog'}
      >
        {!facts.loaded && <span className="sr-only">{t('state.loading')}</span>}
        <span className="ap-stamps-row" aria-hidden="true">
          {facts.loaded
            ? facts.been.slice(0, STAMPS).map((cc) => <span key={cc}><CountryFlag country={cc} /></span>)
            : Array.from({ length: STAMPS }, (_, i) => <span key={i} className="is-wait" />)}
        </span>
        <b>{foot || <i className="ap-wait" aria-hidden="true" />}{facts.failed && <small>{t('acp.again')}</small>}</b>
        <span className="ap-stamps-go" aria-hidden="true">
          {facts.failed ? <ApIcon.again size={21} stroke={2.4} /> : <ApIcon.arrow size={21} stroke={2.4} />}
        </span>
      </Pressable>
    </section>
  );
}

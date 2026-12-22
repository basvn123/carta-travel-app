import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { tabHref } from '../../lib/urlState.js';
import { PASSES_ON } from '../../lib/pricing.js';
import { useInstall } from '../InstallHint.jsx';
import { ApIcon } from './icons.jsx';
import { LegalRow } from './LegalRow.jsx';
import { Group, Row } from './parts.jsx';

// The explainer page (scripts/explainer/numbers.mjs), a static page outside
// the app, built as about/numbers.html and served at this clean path.
const NUMBERS_HREF = '/about/numbers';
const SHARE_URL = 'https://carta-europetravel.com';

/** Share Viantra: the phone's own share sheet, else the link is copied. */
function ShareRow() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const text = t('account.shareText');
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Viantra', text, url: SHARE_URL });
        return;
      } catch (err) {
        // A dismissed sheet is a decision, not a failure.
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${SHARE_URL}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch { /* no share sheet and no clipboard: nothing sane to do */ }
  };
  return <Row icon={ApIcon.link} label={t('account.inviteBtn')} value={copied ? <span role="status">{t('account.inviteCopied')}</span> : null} onClick={share} />;
}

/** Put Viantra on the home screen: only while it is not there, and only where
 *  the browser has a way to do it. iOS has no prompt to call, so it says how. */
function InstallRow() {
  const { t } = useI18n();
  const { can, prompt } = useInstall();
  const [how, setHow] = useState(false);
  if (!can) return null;
  return (
    <>
      <Row icon={ApIcon.load} label={t('acp.install')} expanded={prompt ? undefined : how} onClick={prompt || (() => setHow((h) => !h))} />
      {how && <div className="ap-open"><p>{t('install.ios')}</p></div>}
    </>
  );
}

/** Help: answers, where the figures come from, a message to us, and the rest. */
export function HelpView({ hrefOf, go, onHome, onPricing, onAdmin }) {
  const { t } = useI18n();
  return (
    <Group id="ap-help">
      <Row icon={ApIcon.help} label={t('account.menuFaq')} href={hrefOf('faq')} onClick={() => go('faq')} />
      <Row icon={ApIcon.info} label={t('account.numbers')} href={NUMBERS_HREF} external />
      <Row icon={ApIcon.mail} label={t('account.menuFeedback')} href={hrefOf('feedback')} onClick={() => go('feedback')} />
      <ShareRow />
      <InstallRow />
      {onHome && <Row icon={ApIcon.home} label={t('nav.howCartaWorks')} href={tabHref('home')} onClick={onHome} />}
      {PASSES_ON && onPricing && <Row icon={ApIcon.ticket} label={t('ac.plansPrices')} href={tabHref('pricing')} onClick={onPricing} />}
      <LegalRow />
      {onAdmin && <Row icon={ApIcon.lock} label={t('account.menuAdmin')} onClick={onAdmin} />}
    </Group>
  );
}

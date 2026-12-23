import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CookiesPage } from '../../components/CookiesPage.jsx';
import { Imprint } from '../../components/Imprint.jsx';
import { PrivacyPolicy } from '../../components/PrivacyPolicy.jsx';
import { TermsOfService } from '../../components/TermsOfService.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { ApIcon } from './icons.jsx';
import { Row } from './parts.jsx';

const PAGES = [
  ['privacy', 'account.privacyPolicy', PrivacyPolicy],
  ['terms', 'account.terms', TermsOfService],
  ['imprint', 'account.imprint', Imprint],
  ['cookies', 'ac2.cookies', CookiesPage],
];

/** Privacy, terms, the company behind Viantra and cookies: one row that opens
 *  onto its four documents, and what else belongs under it (`children`). */
export function LegalRow({ children = null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState('');
  const Page = PAGES.find(([id]) => id === page)?.[2];
  return (
    <>
      <Row icon={ApIcon.doc} label={t('acp.legal')} expanded={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <div className="ap-sub">
          {PAGES.map(([id, label]) => <Row key={id} label={t(label)} onClick={() => setPage(id)} />)}
          {children}
        </div>
      )}
      {/* At document.body: the panel's transform would pin a fixed overlay to its own box. */}
      {Page && createPortal(<Page onClose={() => setPage('')} />, document.body)}
    </>
  );
}

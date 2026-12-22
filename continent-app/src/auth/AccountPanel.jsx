import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { useOnline } from './InstallHint.jsx';
import { VisitedCountriesSheet } from './mytrips/MyTripsTabs.jsx';
import { landShare, useEuropeMap } from './mytrips/atlas/plateData.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { useIsAdmin } from '../hooks/useIsAdmin.js';
import { usePaywall } from '../hooks/usePaywall.jsx';
import { useI18n } from '../i18n/index.jsx';
import { EMAILS_ON, PASSES_ON } from '../lib/pricing.js';
import { tabHref } from '../lib/urlState.js';
import { toggleVisitedCountry } from '../lib/visitedCountries.js';
import { AiView } from './account/AiView.jsx';
import { AppView } from './account/AppView.jsx';
import { Doors, FirstSteps } from './account/Doors.jsx';
import { EmailsView } from './account/EmailsView.jsx';
import { FaqView } from './account/FaqView.jsx';
import { FeedbackView } from './account/FeedbackView.jsx';
import { FriendsPrivacyView } from './account/FriendsPrivacyView.jsx';
import { GuestCard } from './account/GuestCard.jsx';
import { HelpView } from './account/HelpView.jsx';
import { HowYouTravel } from './account/HowYouTravel.jsx';
import { ApIcon } from './account/icons.jsx';
import { Group, Row, StepLink } from './account/parts.jsx';
import { Passport } from './account/Passport.jsx';
import { PlanView } from './account/PlanView.jsx';
import { ProfileView } from './account/ProfileView.jsx';
import { SecurityView } from './account/SecurityView.jsx';
import { SignOutAsk } from './account/SignOutAsk.jsx';
import {
  ACCOUNT_MOCK, ACCOUNT_MOCK_GUEST, IS_ACCOUNT_MOCK, MOCK_USER, mockEntitlement,
} from './account/accountMock.js';
import { useAccountFacts } from './account/useAccountFacts.js';
import { useMyProfile } from './account/useMyProfile.js';
import { useSees } from './account/useSees.js';
import { useSignOut } from './account/useSignOut.js';
import '../styles/99-account-a.css';

/**
 * Account (K1, the owner-approved comp v2 of 2026-12-22): your Viantra
 * passport. It is about the traveller, never about one trip, so no trip
 * photo, name or price stands here (owner note 89).
 *
 * The front page opens on the passport, then the doors to Reizen, Bewaard
 * and Vrienden, the six choices behind every price, and the quiet rows to
 * the pages behind them, one level deep. From 769 px the passport and the
 * doors stand left, how you travel and the rows right.
 *
 * Every page has its own address (`?tab=account&view=`, ACCOUNT_VIEWS in
 * lib/urlState.js). The addresses of before keep working and land on the
 * page that holds what they held.
 *
 * Two rules worth keeping if this is edited again:
 *   - Anything that could lock the real owner out (changing the password,
 *     deleting the account) verifies the current password first. Holding a
 *     session is not proof of identity, an unlocked phone is enough for that.
 *   - Accounts created with Google have no password. Every password control
 *     is behind `hasPassword` and offers the e-mail route instead.
 */
const VIEW_ALIAS = { yourdata: 'security', data: 'security', travel: 'home', friends: 'together' };
/** Where an old address lands on its page. */
const LAND_ON = { yourdata: 'ap-data-h', data: 'ap-data-h', travel: 'ap-how-h' };
/** The pages a guest may open; anything else lands on the front page. */
const GUEST_VIEWS = new Set(['home', 'prefs', 'help', 'faq', 'feedback']);
/** What a page returns to, when that is not the front page. */
const PARENT = { ai: 'security', faq: 'help', feedback: 'help' };
const TITLE = {
  plan: 'chat.title', prefs: 'acp.app', emails: 'ac2.emails', together: 'acp.privacy', security: 'acp.security',
  ai: 'ac.ai', help: 'side.help', profile: 'account.profileDetails', faq: 'account.menuFaq', feedback: 'account.feedbackTitle',
};

const normalView = (v) => {
  const view = VIEW_ALIAS[v] || v || 'home';
  return view === 'emails' && !EMAILS_ON ? 'home' : view;
};

/** Initials for the face. Two letters from a name, one from an e-mail,
 *  because an empty square reads as a broken image. */
function monogram(name, email) {
  const parts = name.split(/\s+/).filter(Boolean);
  if (!parts.length) return (email || '?').trim().charAt(0).toUpperCase();
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function monthYear(iso, locale) {
  try { return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(iso)); } catch { return ''; }
}

export function AccountPanel({
  onClose, onOpenAuth, initialView = 'home', onViewChange, destinations, favorites,
  onOpenAdmin, onOpenHome, onOpenTogether, onOpenTrips, onPlanTrip,
}) {
  const auth = useAuth();
  // The ?accountmock seam stands in for a signed-in account (T933).
  const user = IS_ACCOUNT_MOCK ? (ACCOUNT_MOCK_GUEST ? null : MOCK_USER) : auth.user;
  const hasPassword = IS_ACCOUNT_MOCK ? ACCOUNT_MOCK !== 'google' : auth.hasPassword;
  const canSignIn = IS_ACCOUNT_MOCK ? ACCOUNT_MOCK !== 'off' : auth.configured;
  const { t, lang, languages } = useI18n();
  // One ai_status read for the whole app, owned by PaywallProvider, so the
  // balance shown here cannot disagree with the balance a gate enforced.
  const paywall = usePaywall();
  const [mockEnt] = useState(() => (IS_ACCOUNT_MOCK && user ? mockEntitlement() : null));
  const entitlement = mockEnt || paywall.entitlement;
  // Whether the staff door shows at all. A hint, not a gate: every admin RPC
  // re-checks membership on the server.
  const { isAdmin } = useIsAdmin();
  const online = useOnline();
  const facts = useAccountFacts({ user, destinations, favorites });
  const profile = useMyProfile(user?.id || null);
  const sees = useSees();

  const [view, setView] = useState(() => normalView(initialView));
  // The page the profile was opened from, so its way back goes there.
  const [from, setFrom] = useState('home');
  const panelRef = useRef(null);
  const headRef = useRef(null);
  const [countriesOpen, setCountriesOpen] = useState(false);
  const countriesRef = useRef(null);
  const geo = useEuropeMap();
  const go = useCallback((v, back = 'home') => { setFrom(back); setView(v); }, []);
  const out = useSignOut({ onOut: () => setView('home') });
  const { cancel: closeAsk, ask } = out;

  // App writes the page into the address, and hands the address's page back
  // in on Back and Forward.
  useEffect(() => { onViewChange?.(view); }, [view, onViewChange]);
  useEffect(() => { setView(normalView(initialView)); }, [initialView]);

  // A page opens at its top with its heading in focus (carta-design
  // "Navigation"); an old address opens at the part it was about.
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current) {
      opened.current = true;
      const land = LAND_ON[initialView];
      if (land) window.requestAnimationFrame(() => document.getElementById(land)?.scrollIntoView({ block: 'start' }));
      return;
    }
    panelRef.current?.scrollTo?.(0, 0);
    headRef.current?.focus?.({ preventScroll: true });
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps -- the address it opened on counts once

  // Signed out on a page that needs an account: nobody's page to show.
  useEffect(() => {
    if (!user && !GUEST_VIEWS.has(view)) setView('home');
  }, [user, view]);

  // An open question does not travel to another page.
  const lastView = useRef(view);
  useEffect(() => {
    if (lastView.current !== view && ask) closeAsk();
    lastView.current = view;
  }, [view, ask, closeAsk]);

  const hrefOf = (v) => tabHref('account', undefined, { view: v });
  const language = languages.find((l) => l.code === lang) || languages[0];
  const name = user?.user_metadata?.full_name?.trim() || '';
  const email = user?.email || '';
  const face = profile.emoji || monogram(name, email);

  const quiet = (
    <div className="ap-quiet">
      <Group id="ap-quiet">
        {user && (
          <Row
            icon={ApIcon.chat}
            label={t('chat.title')}
            value={entitlement.known && entitlement.plansCap > 0 ? t('acp.left', { n: entitlement.plansLeft }) : null}
            href={hrefOf('plan')}
            onClick={() => go('plan')}
          />
        )}
        {user && EMAILS_ON && <Row icon={ApIcon.mail} label={t('ac2.emails')} href={hrefOf('emails')} onClick={() => go('emails')} />}
        {user && (
          <Row
            icon={ApIcon.people}
            label={t('acp.privacy')}
            value={sees.ready ? t('acp.onOf', { n: sees.on, total: sees.total }) : null}
            href={hrefOf('together')}
            onClick={() => go('together')}
          />
        )}
        <Row icon={ApIcon.gear} label={t('acp.app')} value={language.label} href={hrefOf('prefs')} onClick={() => go('prefs')} />
        {user && <Row icon={ApIcon.shield} label={t('acp.security')} href={hrefOf('security')} onClick={() => go('security')} />}
        <Row icon={ApIcon.help} label={t('side.help')} href={hrefOf('help')} onClick={() => go('help')} />
      </Group>
      {user && (out.ask === 'here'
        ? <SignOutAsk busy={out.busy} error={out.error} onAnswer={out.answer} onCancel={out.cancel} />
        : (
          <Pressable className="ap-out" haptic="tick" ref={out.hereRef} onClick={() => out.start('here')}>
            <ApIcon.out size={19} stroke={2.3} />{t('account.signOut')}
          </Pressable>
        ))}
    </div>
  );

  // Nothing counted yet, on an account that could be read: the first visit.
  const first = facts.loaded && !facts.failed && !facts.trips && !facts.friends && !facts.saves;
  const front = (
    <>
      <h1 className="sr-only" ref={headRef} tabIndex={-1} data-focus-quiet="">{t('account.tag')}</h1>
      <div className="ap-l">
        {user ? (
          <>
            <Passport
              face={face}
              name={name || email}
              profile={profile}
              facts={facts}
              profileHref={hrefOf('profile')}
              onProfile={() => go('profile')}
              onCountries={() => setCountriesOpen(true)}
              countriesRef={countriesRef}
            />
            {!first && (
              <Doors
                facts={facts}
                onTrips={() => onOpenTrips?.('trips')}
                onSaved={() => onOpenTrips?.('saved')}
                onFriends={() => onOpenTogether?.('home')}
              />
            )}
            <FirstSteps facts={facts} onPlanTrip={onPlanTrip} onAddFriend={() => onOpenTogether?.('add')} />
          </>
        ) : <GuestCard canSignIn={canSignIn} onEmail={onOpenAuth} />}
      </div>
      <div className="ap-r">
        <HowYouTravel />
        {quiet}
      </div>
    </>
  );

  const pages = {
    plan: () => <PlanView entitlement={entitlement} onChangePlan={PASSES_ON ? () => paywall.openPrices('browse') : undefined} />,
    prefs: () => <AppView />,
    emails: () => <EmailsView userId={user.id} />,
    together: () => <FriendsPrivacyView sees={sees} profile={profile} hrefOf={hrefOf} go={go} />,
    security: () => (
      <SecurityView
        user={user}
        hasPassword={hasPassword}
        name={name}
        facts={facts}
        entitlement={entitlement}
        hrefOf={hrefOf}
        go={go}
        out={out}
        onDeleted={onClose}
      />
    ),
    ai: () => <AiView />,
    help: () => (
      <HelpView
        hrefOf={hrefOf}
        go={go}
        onHome={onOpenHome}
        onPricing={!user && paywall.openPricingPage ? () => paywall.openPricingPage() : null}
        onAdmin={user && isAdmin ? () => { onClose?.(); onOpenAdmin?.(); } : null}
      />
    ),
    profile: () => (
      <ProfileView user={user} profile={profile} monogram={monogram(name, email)} since={user.created_at ? monthYear(user.created_at, language.bcp47) : ''} />
    ),
    faq: () => <FaqView onFeedback={() => go('feedback')} />,
    feedback: () => <FeedbackView />,
  };

  const page = pages[view] && (user || GUEST_VIEWS.has(view)) ? pages[view] : null;
  const backTo = PARENT[view] || (view === 'profile' ? from : 'home');
  const backName = backTo === 'home' ? t('account.tag') : t(TITLE[backTo]);

  return (
    <div className="saved-shell account-shell">
      <div className="panel open account-panel saved-trips-panel ap" ref={panelRef}>
        {!online && <p className="ap-offline" role="status">{t('acp.offline')}</p>}
        {page ? (
          <div className="ap-page" key={view} data-view={view}>
            <div className="ap-head">
              <StepLink className="ap-back" href={hrefOf(backTo)} onStep={() => go(backTo)} aria-label={t('acp.backTo', { page: backName })}>
                <ApIcon.back size={22} stroke={2.4} />
              </StepLink>
              <h1 ref={headRef} tabIndex={-1} data-focus-quiet="">{t(TITLE[view])}</h1>
            </div>
            {page()}
          </div>
        ) : <div className="ap-front" data-view="home">{front}</div>}
      </div>
      {countriesOpen && (
        <VisitedCountriesSheet
          fromTrips={facts.record.fromTrips}
          tripWhen={facts.record.tripWhen}
          manual={facts.manual}
          onToggle={toggleVisitedCountry}
          // A trip's country opens its own sheet, where the trips are: in Reizen.
          onOpen={(iso) => { setCountriesOpen(false); onOpenTrips?.('europe', iso); }}
          shareOf={geo ? (set) => landShare(geo, set) : null}
          onClose={() => { setCountriesOpen(false); countriesRef.current?.focus(); }}
        />
      )}
    </div>
  );
}

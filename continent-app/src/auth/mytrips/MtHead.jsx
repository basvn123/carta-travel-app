import React, { useContext } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { TabStrip } from '../../components/ui/TabStrip.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { PersonIcon } from '../../components/Icons.jsx';
import { SectionLink, accountInitial } from '../../components/AppHeader.jsx';
import { ShellFaceContext } from '../../shell/ShellFaceContext.js';
import { MT_TABS } from './MyTripsTabs.jsx';

/** The first name a greeting uses: the profile's, else the address's own name. */
const firstName = (user) => {
  const full = user?.user_metadata?.full_name?.trim();
  if (full) return full.split(/\s+/)[0];
  const local = String(user?.email || '').split('@')[0].split(/[._+-]/)[0];
  return local ? local[0].toUpperCase() + local.slice(1) : '';
};

/**
 * The account at the top left of Reizen (K1 round 3, owner V10): your
 * initial on a terracotta disc with "Hi" over your first name, one link to
 * Account, as the page face was. A guest gets a neutral disc (the door to
 * Account, where language and currency live) and "Sign in" beside it.
 * From 1024 px the app header holds the account, so CSS hides this.
 */
function HeadAccount() {
  const { t } = useI18n();
  const shell = useContext(ShellFaceContext);
  if (!shell) return null;
  const { user, place, onNavigate, onSignIn } = shell;
  if (user) {
    const name = firstName(user);
    const label = user.user_metadata?.full_name?.trim() || user.email || t('header.accountTitle');
    return (
      <SectionLink tab="account" className="mte-me" current={place === 'account'} onNavigate={onNavigate} title={label} aria-label={label}>
        <span className="mte-me-disc" aria-hidden="true">{accountInitial(user)}</span>
        <span className="mte-me-w" aria-hidden="true">
          {name && <small>{t('mt.hi')}</small>}
          <b>{name || t('mt.hi')}</b>
        </span>
      </SectionLink>
    );
  }
  return (
    <span className="mte-me is-guest">
      <SectionLink tab="account" className="mte-me-door" current={place === 'account'} onNavigate={onNavigate} title={t('header.accountTitle')} aria-label={t('header.accountTitle')}>
        <span className="mte-me-disc" aria-hidden="true"><PersonIcon size={20} /></span>
      </SectionLink>
      {onSignIn ? (
        <Pressable className="mte-me-in" haptic="tick" onClick={() => onSignIn('signin')}>{t('auth.signIn')}</Pressable>
      ) : (
        <SectionLink tab="account" className="mte-me-in" onNavigate={onNavigate}>{t('auth.signIn')}</SectionLink>
      )}
    </span>
  );
}

/**
 * The head of Reizen on every tab (K1 round 3, owner V10, comp v7 "V10
 * Reizen", approved "top", after a football app's header): at the very top,
 * on the page's own sand, the account on the left and the booking upload on
 * the right as a cream pill ("Booking", the same Add a booking action); right
 * under them Reizen / Bewaard / Europa as the full-width tab strip, which
 * the page's content swipes (useSwipeTabs in SavedTripsPanel, `stripRef`).
 * No count on a tab (owner, round 1). The tabs stay real tabs (role tab,
 * one panel).
 */
export function MtHead({ tab, onTab, onAddBooking, stripRef = null }) {
  const { t } = useI18n();
  const labels = { trips: t('mt.tabTrips'), saved: t('mt.tabSaved'), europe: t('mt.tabEurope') };
  const tabs = MT_TABS.map((id) => ({ id, label: labels[id] }));
  return (
    <>
      {/* Owner 2026-12-08: no visible title; the dock marks the place. The
          page keeps its name for a screen reader. */}
      <h1 className="sr-only">{t('saved.title')}</h1>
      <div className="mte-top">
        <HeadAccount />
        {onAddBooking && (
          <Pressable className="mte-up" haptic="tick" onClick={onAddBooking} data-mte="book" aria-label={t('mt.addBooking')}>
            <HouseIcon.upload size={18} />
            <span aria-hidden="true">{t('mt.bookingShort')}</span>
          </Pressable>
        )}
      </div>
      <TabStrip label={t('saved.title')} tabs={tabs} value={tab} onChange={onTab} panelId="mytrips-panel" className="mte-strip" stripRef={stripRef} />
    </>
  );
}

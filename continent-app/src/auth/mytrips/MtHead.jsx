import React, { useContext } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { TabStrip } from '../../components/ui/TabStrip.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { PersonIcon } from '../../components/Icons.jsx';
import { SectionLink, accountInitial } from '../../components/AppHeader.jsx';
import { ShellFaceContext } from '../../shell/ShellFaceContext.js';
import { MT_TABS } from './MyTripsTabs.jsx';
import '../../styles/95-friends-r5-reizen.css';

/**
 * The account at the top right of Reizen (K1 round 5, owner note 67p, comp
 * v13 L): your initial on a terracotta disc, one link to Account. "Hoi Bas"
 * went (note 67p: "more professional"); the full name stays the link's name.
 * A guest gets a neutral disc (the door to Account, where language and
 * currency live) and "Sign in" beside it. From 1024 px the app header holds
 * the account, so CSS hides this.
 */
function HeadAccount() {
  const { t } = useI18n();
  const shell = useContext(ShellFaceContext);
  if (!shell) return null;
  const { user, place, onNavigate, onSignIn } = shell;
  if (user) {
    const label = user.user_metadata?.full_name?.trim() || user.email || t('header.accountTitle');
    return (
      <SectionLink tab="account" className="mte-me" current={place === 'account'} onNavigate={onNavigate} title={label} aria-label={label}>
        <span className="mte-me-disc" aria-hidden="true">{accountInitial(user)}</span>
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
 * The head of Reizen on every tab (K1 round 5, owner note 67p, comp v13 L):
 * a calm big title with the dock's own word for the place, at the right Add
 * a booking as a round sand button with a page and a plus (the same booking
 * import, `parse-booking`) and your face, the door to Account; right under
 * them Reizen / Bewaard / Europa as the full-width tab strip, which the
 * page's content swipes (useSwipeTabs in SavedTripsPanel, `stripRef`). No
 * count on a tab (owner, round 1). The tabs stay real tabs (role tab, one
 * panel).
 */
export function MtHead({ tab, onTab, onAddBooking, stripRef = null }) {
  const { t } = useI18n();
  const labels = { trips: t('mt.tabTrips'), saved: t('mt.tabSaved'), europe: t('mt.tabEurope') };
  const tabs = MT_TABS.map((id) => ({ id, label: labels[id] }));
  return (
    <>
      <div className="mte-top r5-top">
        <h1 className="r5-title">{t('nav.dockTrips')}</h1>
        {onAddBooking && (
          <Pressable className="r5-book" haptic="tick" onClick={onAddBooking} data-mte="book" aria-label={t('mt.addBooking')} title={t('mt.addBooking')}>
            <HouseIcon.docPlus size={22} />
          </Pressable>
        )}
        <HeadAccount />
      </div>
      <TabStrip label={t('saved.title')} tabs={tabs} value={tab} onChange={onTab} panelId="mytrips-panel" className="mte-strip" stripRef={stripRef} />
    </>
  );
}

/*
 * What stands under Explore's list, for every kind (K1, the final round):
 * doors to where the list also leads, its share button, and where the data
 * and the photos on the screen come from.
 */
import React from 'react';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useI18n } from '../../../i18n/index.jsx';
import { KIND_PHOTO_CREDITS } from '../../../assets/explore/kind-credits.js';
import { FILTER_PHOTO_CREDITS } from '../../../assets/explore/filter-credits.js';
import CreditFold from '../../CreditFold.jsx';
import { Ic } from './icons.jsx';
import { listLink } from '../../../lib/shareKeys.js';

/** One pill that goes somewhere: a country, a region, a tour. */
export function FrontDoor({ icon = null, onClick, children, ...rest }) {
  return <Pressable className="xf-door" onClick={onClick} {...rest}>{icon && <Ic n={icon} size={18} w={2.2} />}{children}</Pressable>;
}

/** Shares this list: the phone's own sheet where there is one, else the link
 *  is copied and a line says so. */
export function ShareDoor() {
  const { t } = useI18n();
  const [said, setSaid] = React.useState(null);
  React.useEffect(() => {
    if (!said) return undefined;
    const h = setTimeout(() => setSaid(null), 2600);
    return () => clearTimeout(h);
  }, [said]);
  const share = async () => {
    const url = listLink(window.location);
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ url }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      setSaid('explore.linkCopied');
    } catch { setSaid('explore.linkFailed'); }
  };
  return (
    <>
      <FrontDoor icon="share" onClick={share}>{t('xf.share')}</FrontDoor>
      <span role="status">{said && <span className="xf-toast">{t(said)}</span>}</span>
    </>
  );
}

const Credit = ({ p }) => (
  <li><a href={p.page} target="_blank" rel="noreferrer">{p.what}</a>, {p.by}, <a href={p.licUrl} target="_blank" rel="noreferrer">{p.lic}</a></li>
);

/** Where the list's data comes from, and its photos that are no place's own. */
export function FrontSources({ licenceKeys = [] }) {
  const { t } = useI18n();
  return (
    <CreditFold t={t} licenceKeys={licenceKeys}>
      <p className="xf-credits">{t('xf.tilePhotos')}</p>
      <ul className="xf-credits">
        {[...KIND_PHOTO_CREDITS, ...FILTER_PHOTO_CREDITS.filter((f) => !KIND_PHOTO_CREDITS.some((k) => k.page === f.page))]
          .map((p) => <Credit key={p.page} p={p} />)}
      </ul>
    </CreditFold>
  );
}

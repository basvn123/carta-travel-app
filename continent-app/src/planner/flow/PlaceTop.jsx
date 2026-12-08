import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { PageFace } from '../../components/PageFace.jsx';
import { countryName } from '../../lib/countryName.js';

/**
 * The top of Plan home (K1, reel tabs v2, checkpoint C): a photo of the
 * traveller's place melting into the sand ground, and over it the plate that
 * says where that is, with the page face beside it.
 *
 *   where         lib/whereabouts.js resolveWhere: here, start or none
 *   photo         { url } of that place, else the season's kind, else null
 *                 (the sand ground shows; no skeleton, the page never waits)
 *   onOpenStart   the start picker
 *
 * The plate has three states and never a spinner: "Your location" when the
 * device said so, "Your start" from Settings, and a question when neither is
 * known. No credit stands on the photo: the foot's "Photo credits" has it.
 */
export function PlaceTop({ where, photo = null, onOpenStart }) {
  const { t } = useI18n();
  const none = where.kind === 'none';
  const label = t(none ? 'pf.loc.ask' : where.kind === 'here' ? 'pf.loc.here' : 'pf.loc.start');
  const country = where.iso2 ? countryName(where.iso2, where.country) : where.country;
  const name = none ? t('pf.loc.set') : [where.name, country && country !== where.name ? country : ''].filter(Boolean).join(', ');
  return (
    <>
      <div className="pfx-photo pfa is-fade" aria-hidden="true">
        {photo?.url && (
          <HeroImage url={photo.url} className="pfx-img" maxWidth={1280} ratio={[4, 3]} eager
            sizes="(min-width: 1024px) 680px, 100vw" />
        )}
      </div>
      <div className="pfx-head pfa" style={{ '--t': 80 }}>
        <Pressable className="pfx-loc" haptic="tick" data-where={where.kind} onClick={onOpenStart}
          aria-label={none ? undefined : t('pf.loc.aria', { label, name })}>
          <span className="pfx-loc-pin" aria-hidden="true"><HouseIcon.pinSolid size={20} /></span>
          <span className="pfx-loc-txt">
            <span className="pfx-loc-lab">{label}</span>
            {/* A space, so the visible words read apart and match the name (axe label-content-name-mismatch). */}
            {' '}
            <span className="pfx-loc-name">
              {name}
              <HouseIcon.next size={14} className="pfx-loc-chev" />
            </span>
          </span>
        </Pressable>
        <PageFace />
      </div>
    </>
  );
}

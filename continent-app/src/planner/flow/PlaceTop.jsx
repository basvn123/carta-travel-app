import React, { useEffect, useState } from 'react';
import { HeroImage } from '../../components/HeroImage.jsx';
import { PageFace } from '../../components/PageFace.jsx';
import { fallbackSrc } from '../../lib/heroImage.js';
import { usePhotoTop } from '../../lib/photoTop.js';
import { sampleTopTone } from './home/photoTone.js';

/**
 * The top of Plan home (K1, Plan round 1, comp v5, owner notes 73 and 76):
 * a photo of the traveller's place melting into the sand ground, with only
 * the page face on it (the departure moved onto the ticket's Van).
 *
 * On a phone the photo runs to the top (note 72 d, option 1): the status bar
 * strip takes the photo's top tone (lib/photoTop.js, theme-color and the
 * page's ground), read from a small copy of the photo
 * (home/photoTone.js), lightened until the dark clock reads; the photo's
 * top fades into that tone. When the photo's host refuses CORS the tone is
 * the sand, and the photo fades into the sand.
 *
 *   photo   { url } of that place, else the season's kind, else null
 *           (the sand ground shows; no skeleton, the page never waits)
 *
 * No credit stands on the photo: the foot's "Photo credits" has it.
 */
export function PlaceTop({ photo = null }) {
  const url = photo?.url || '';
  const [tone, setTone] = useState('');
  useEffect(() => {
    let live = true;
    setTone('');
    if (url) sampleTopTone(fallbackSrc(url, 120)).then((c) => { if (live) setTone(c); });
    return () => { live = false; };
  }, [url]);
  usePhotoTop(Boolean(url), { tone: tone || '--plan-sand', cls: 'pf-photo-top' });
  return (
    <>
      <div className="pfx-photo pfa is-fade" aria-hidden="true">
        {url && (
          <HeroImage url={url} className="pfx-img" maxWidth={1280} ratio={[4, 3]} eager
            sizes="(min-width: 1024px) 680px, 100vw" />
        )}
      </div>
      <div className="pfx-head pfa" style={{ '--t': 80 }}>
        <PageFace />
      </div>
    </>
  );
}

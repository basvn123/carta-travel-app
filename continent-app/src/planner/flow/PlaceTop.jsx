import React, { useEffect, useRef, useState } from 'react';
import { HeroImage } from '../../components/HeroImage.jsx';
import { PageFace } from '../../components/PageFace.jsx';
import { fallbackSrc } from '../../lib/heroImage.js';
import { usePhotoTop } from '../../lib/photoTop.js';
import { sampleTopTone } from './home/photoTone.js';

/**
 * The top of Plan home (K1, Plan round 1; the all-tabs polish round, owner
 * notes 86 and 87, comp final-00): a photo of the traveller's place running
 * to the very top, with only the page face on it. The question and the
 * ticket stand on its foot.
 *
 * On a phone the status bar strip takes the photo's top tone
 * (lib/photoTop.js), read from a small copy of the photo
 * (home/photoTone.js) and lightened until the dark clock reads; the photo's
 * own top melts into that tone over 96 px, so no line and no second colour
 * shows. The strip wears the tone only while the photo is on screen, so the
 * photo's box goes along. When the photo's host refuses CORS the tone is
 * the sand, and the photo melts into the sand.
 *
 *   photo   { url } of that place, else the season's kind, else null
 *           (the sand ground shows; no skeleton, the page never waits)
 *
 * No credit stands on the photo: the foot's "Photo credits" has it.
 */
export function PlaceTop({ photo = null }) {
  const url = photo?.url || '';
  const box = useRef(null);
  const [tone, setTone] = useState('');
  useEffect(() => {
    let live = true;
    setTone('');
    if (url) sampleTopTone(fallbackSrc(url, 120)).then((c) => { if (live) setTone(c); });
    return () => { live = false; };
  }, [url]);
  usePhotoTop(Boolean(url), { tone: tone || '--plan-sand', cls: 'pf-photo-top', photo: box });
  return (
    <>
      <div className="pfx-photo pfa is-fade" aria-hidden="true" ref={box}>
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

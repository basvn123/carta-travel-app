/**
 * usePhotoStrip.js, the status bar strip over a group's photo (K1, all-tabs
 * polish, owner note 86 (12): "the brown strip on top goes"). The strip takes
 * the photo's own top tone, as Plan home's does (lib/photoTop.js,
 * planner/flow/home/photoTone.js), and only while the photo is on screen.
 * A photo whose host refuses CORS gives no tone: the strip is then the sand.
 *
 *   src     the picture's address (a small copy is enough), or '' (a clay
 *           cover passes `own`, the token of its known tone, instead)
 *   photo   a ref to the photo's box
 *   on      the photo shows
 *   -> the CSS colour the photo's top melts into (`--fv-tone`), or '' until it is known
 */
import { useEffect, useState } from 'react';
import { usePhotoTop } from '../../lib/photoTop.js';
import { sampleTopTone } from '../../planner/flow/home/photoTone.js';

export function usePhotoStrip(src, photo, on = true, own = '') {
  const [read, setRead] = useState({ src: '', tone: '' });
  useEffect(() => {
    let live = true;
    if (on && src) sampleTopTone(src).then((tone) => { if (live) setRead({ src, tone }); });
    return () => { live = false; };
  }, [src, on]);
  const known = Boolean(src) && read.src === src;
  const tone = own || (known && read.tone) || '--plan-sand';
  usePhotoTop(on, { tone, photo });
  if (!own && !known) return '';
  return tone.startsWith('--') ? `var(${tone})` : tone;
}

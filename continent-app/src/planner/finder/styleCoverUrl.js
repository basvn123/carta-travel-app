/**
 * The style's own cover as an image url, for the style mark on the trips
 * list's ticket (FlowTicket StyleMark takes a url). The same five covers as
 * StyleCover.jsx, picked by the style's party (studioSteps coverKind); null
 * with no style, so the mark shows its plus.
 */
import solo from '../../assets/styles/solo.webp';
import couple from '../../assets/styles/couple.webp';
import family from '../../assets/styles/family.webp';
import friends from '../../assets/styles/friends.webp';
import group from '../../assets/styles/group.webp';
import { coverKind } from '../../browse/styles/studioSteps.js';

const COVERS = { solo, couple, family, friends, group };

export function styleCoverUrl(style) {
  const k = coverKind(style);
  return k ? COVERS[k] || null : null;
}

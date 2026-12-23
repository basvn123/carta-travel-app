import React, { useContext } from 'react';
import { AccountLink } from './AppHeader.jsx';
import { ShellFaceContext } from '../shell/ShellFaceContext.js';

/**
 * The page face (K1, reel tabs v2, checkpoint B): where no header shows, the
 * way to Account stands in the head of each root page, top right, in the
 * page's own flow, so it scrolls away with the page and covers nothing.
 * Signed in it is your initial on a 44 px disc, a link to Account. Signed
 * out it is the Sign in pill with the small person disc beside it: a guest's
 * language and currency live in Account, so that door stays.
 *
 * It is the header's own AccountLink, so both behave the same; CSS hides it
 * where the header shows. `variant` places it: 'corner' pins it to the top
 * right of a positioned head, 'photo' does the same on the home film.
 *
 *   <PageFace />            in a flex row, as its last item
 *   <PageFace variant="corner" />
 */
export function PageFace({ variant = '' }) {
  const shell = useContext(ShellFaceContext);
  if (!shell) return null;
  const { user, place, onNavigate, onSignIn } = shell;
  return (
    <span className={`page-face${variant ? ` is-${variant}` : ''}`} data-face={user ? 'in' : 'guest'}>
      <AccountLink user={user} current={place === 'account'} onNavigate={onNavigate} onSignIn={onSignIn} />
    </span>
  );
}

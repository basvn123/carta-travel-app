import { createContext } from 'react';

/**
 * What the page face needs from the shell (K1, reel tabs v2): who is signed
 * in, the place on screen, and the shell's two doors, goTo and requestAuth.
 * App.jsx provides it; components/PageFace.jsx reads it, so a page mounts
 * the face without passing anything down.
 *
 *   { user, place, onNavigate, onSignIn }
 */
export const ShellFaceContext = createContext(null);

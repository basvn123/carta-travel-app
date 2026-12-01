import { useEffect, useState } from 'react';

// Two widths, two questions (K1, reel tabs v2). The LAYOUT splits at 769 px:
// from there a page lays out in panes and desktop-only surfaces unfold.
// The SHELL splits at 1024 px: below it the dock at the bottom owns
// navigation and there is no header; from it the header does. They are hooks
// rather than CSS-only rules because where a node LIVES is a DOM decision CSS
// cannot make (Explore's band renders its own head only when no header does).
const LAYOUT_QUERY = '(min-width: 769px)';
const SHELL_QUERY = '(min-width: 1024px)';

function useMediaQuery(query) {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = (e) => setMatches(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export function useIsDesktop() {
  return useMediaQuery(LAYOUT_QUERY);
}

/** True where the header carries the places (from 1024 px); below it the dock does. */
export function useHasHeader() {
  return useMediaQuery(SHELL_QUERY);
}

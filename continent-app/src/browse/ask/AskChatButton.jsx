import React from 'react';
import { openAskChat, useAskChat } from './askChatStore.js';

/**
 * The one host of the chat with the guide (T570, T574; K1). Explore renders
 * it, since Explore holds the catalogue the answers read. The chat loads on
 * its first open and stays mounted, so a thread survives a place opened from
 * it. A seed ({ text }, Home's question) or an open request opens it.
 * The button that opens it is GuideButton.jsx, over the whole app.
 */
const load = () => import('./AskChat.jsx');
const AskChat = React.lazy(load);
/** The button warms the chat as a finger lands on it, so it opens at once. */
// eslint-disable-next-line react-refresh/only-export-components -- the one loader, shared with the button
export const warmAskChat = () => { load().catch(() => {}); };

export function AskChatHost({ seed = null, openRequest = false, onOpenRequested, ...chat }) {
  const { open, how, seed: storeSeed } = useAskChat();
  React.useEffect(() => {
    if (!openRequest && !seed?.text) return;
    openAskChat(null, seed);
    onOpenRequested?.();
  }, [openRequest, seed, onOpenRequested]);
  const [shown, setShown] = React.useState(open);
  if (open && !shown) setShown(true);
  if (!shown) return null;
  return (
    <React.Suspense fallback={null}>
      <AskChat {...chat} seed={storeSeed} open={open} how={how} />
    </React.Suspense>
  );
}

import React from 'react';
import { Turn } from './AskTurn.jsx';
import { useAnswer } from './useAnswer.js';

/**
 * What reads a question and answers it, apart from the chat itself: with the
 * names it knows it is far larger than the screen (326 KB against 19 KB
 * gzipped), and the greeting needs none of it. AskChat draws first and loads
 * this after (ROADMAP E1).
 */
export { buildAskVocab } from '../../lib/ask/intent.js';
export { goesOn } from '../../lib/ask/read.js';

export function AnswerTurn({ turn, vocab, ctx, latest, late }) {
  const { view, written, writing } = useAnswer(turn, vocab, ctx);
  const { onView } = ctx;
  const subject = view?.subject || null;
  const type = view?.type || '';
  // What this answer was about, for the next question to point back to, and
  // which answer it was, for "Also without a car" to go on from.
  React.useEffect(() => {
    if (!type) return;
    const next = subject ? { id: subject.id, city: subject.city } : null;
    if (turn.v !== type || (turn.subject?.id || null) !== (next?.id || null)) onView?.(turn.id, { v: type, subject: next });
  }, [type, subject, turn.v, turn.subject, turn.id, onView]);
  return <Turn turn={turn} ctx={ctx} latest={latest} view={view} written={written} writing={writing} late={late} />;
}

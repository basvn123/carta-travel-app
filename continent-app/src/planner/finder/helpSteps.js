/**
 * helpSteps.js, the walk of Help me kiezen (K1 Plan round 2, bug 20). Pure,
 * so a node test holds it.
 *
 *   helpSteps(questions)          the walk, fixed when the sheet opens: every
 *                                 help-me-choose question, from the first,
 *                                 whatever door opened it
 *   helpNext(steps, at, live)     the next step still asked with the answers
 *                                 so far (`live`, guideQuestions of the draft:
 *                                 an answer can drop a later question, such
 *                                 as "Flights first" once "No flying" is
 *                                 said); -1 at the end
 */
export function helpSteps(questions) {
  return (questions || []).filter((id) => typeof id === 'string' && id.startsWith('g:'));
}

export function helpNext(steps, at, live) {
  for (let i = at + 1; i < steps.length; i++) {
    if (!live || live.includes(steps[i])) return i;
  }
  return -1;
}

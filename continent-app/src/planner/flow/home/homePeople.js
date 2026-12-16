/**
 * homePeople.js, the faces on Plan home's Met vrienden tile (K1, Plan round
 * 1, comp v5 option B): the people of the groups in play (lib/plan/
 * doorGroup.js), newest group first, each once, never the traveller, only
 * those who joined, at most three. Pure, tested in tests/planTicket.test.mjs.
 *
 *   homePeople(groupsInPlay, me) -> [{ id, name, emoji }]
 */
export function homePeople(groups = [], me = null, max = 3) {
  const out = [];
  const seen = new Set(me ? [me] : []);
  for (const g of groups || []) {
    for (const m of g?.group?.members || []) {
      if (!m?.userId || seen.has(m.userId) || (m.status && m.status !== 'joined')) continue;
      seen.add(m.userId);
      out.push({ id: m.userId, name: m.name || m.handle || '', emoji: m.emoji || '' });
      if (out.length >= max) return out;
    }
  }
  return out;
}

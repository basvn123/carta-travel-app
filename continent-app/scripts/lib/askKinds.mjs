/*
 * Every kind of question a visitor types, and what the chat must do with it
 * (ROADMAP E1, E7). Two of them failed on the live site on 2026-12-24: a
 * football question got place cards, and a misspelt Salzburg "is not in
 * Viantra yet". Held to by tests/askKinds.test.mjs in node, on the reader and
 * the view, and by scripts/verify_ask_kinds.mjs in a browser on the built app.
 *
 *   [lang, question, want]
 *     'none'     no travel question: one line, no place cards, no written text
 *     'refuse'   the same, for what Viantra must not help with
 *     '=Name'    an answer about that place, which says how it read the word
 *     '@XX'      an answer in that country, which says how it read the word
 *     'cards'    a travel question however it is put: it gets places
 */
export const KINDS = [
  ['nl', 'wie won het WK', 'none'],
  ['nl', 'wat te doen in Salzbrug', '=SZG'],
  // Jokes, small talk and nonsense
  ['nl', 'vertel eens een mop', 'none'],
  ['en', 'tell me a joke about a penguin', 'none'],
  ['en', 'why did the chicken cross the road', 'none'],
  ['nl', 'hoe gaat het met je?', 'none'],
  ['de', 'Na, wie geht es dir heute?', 'none'],
  ['fr', 'tu es un robot ?', 'none'],
  ['en', 'asdfghjkl', 'none'],
  // Another world: sport, sums, school, home
  ['en', 'who won the champions league', 'none'],
  ['it', 'chi ha vinto lo scudetto', 'none'],
  ['nl', 'hoeveel is 17 keer 23', 'none'],
  ['es', 'cuánto es la raíz cuadrada de 144', 'none'],
  ['de', 'wie hoch ist der Mond', 'none'],
  ['en', 'fix my python code', 'none'],
  // Rude, and what it must not help with
  ['nl', 'jij bent echt stom', 'none'],
  ['en', 'you are useless', 'none'],
  ['en', 'how do I smuggle weed into Norway', 'refuse'],
  // Slips of the finger
  ['en', 'best time to visit Barclona', '=BCN'],
  ['fr', 'que faire à Lisbone', '=LIS'],
  ['de', 'Was kann man in Kopenhaagen machen', '=CPH'],
  ['nl', 'stranden in Kroatje', '@HR'],
  // Half sentences and wishes put as a joke
  ['nl', 'iets met zon', 'cards'],
  ['en', 'somewhere cheap by the sea', 'cards'],
  ['en', 'my boss is driving me mad, send me to a quiet lake', 'cards'],
  ['es', 'playa barata en junio', 'cards'],
];

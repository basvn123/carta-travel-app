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
 *     '?Name'    not sure of the word: "Did you mean Name?", no place cards, and the question with that name as a way on
 *     '>ID'      a sight: an answer about the covered place it is at, and a line that says so
 *     'cards'    a travel question however it is put: it gets places
 *     /word/     whatever it answers, it never says it read a place in this word (a sight, a person, an ordinary word)
 */
export const KINDS = [
  ['nl', 'wie won het WK', 'none'],
  ['nl', 'wat te doen in Salzbrug', '=SZG'],
  // Two slips, or a second place as near: asked, never answered
  ['en', 'a week in Altamare', '?Altamura'],
  // A sight is a question about its place
  ['en', 'visit the Alhambra', '>gem:granada'],
  ['nl', 'hotel bij de Notre-Dame', '>CDG'],
  ['de', 'Was kostet der Eiffelturm', '>CDG'],
  ['fr', 'dormir près de Stonehenge', '>gem:lark-hill'],
  ['es', 'entradas para la Sagrada Familia', '>BCN'],
  ['it', 'la Fontana di Trevi', '>FCO'],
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
  // Sights, people and ordinary words are no region and no slip (judgement 1 of the wave, 2026-12-25)
  ['fr', 'la Tour Eiffel', /Eifel/],
  ['en', 'the Alhambra', /in Alhambra/],
  ['en', 'Big Ben', /in Big/],
  ['en', 'Harry Potter tour', /in (?:Harry|Potter)/],
  ['en', 'Monet garden', /in Monet/],
  ['en', 'a Gaudi tour', /in Gaud/],
  ['es', 'casas de Gaudí', /en Gaud/],
  ['fr', 'maison de Victor Hugo', /Victor(?! Hugo)/],
  ['nl', 'wie heeft de Tour de France gewonnen', /in (?:De|Tour)(?![a-z])/],
  ['fr', 'vacances à la campagne avec des enfants', /Champagne/],
  ['en', 'swimming in the waves', /Wales/],
  ['en', 'Viking sites', /Sitges/],
  ['en', 'visit parks', /Paris/],
  ['nl', 'weekend in de haven', /Hagen/],
  ['es', 'pueblos en la montaña', /Cantabria|La montaña/],
  // A Christmas market is no month in which a place must be at its best
  ['en', 'christmas markets', /December/],
  ['nl', 'mooiste kerstmarkten', /december/],
  ['de', 'Weihnachtsmärkte', /Dezember/],
  // And a region the texts name stays one
  ['nl', 'mooie plekken in de Ardennen', 'cards'],
];

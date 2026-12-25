# Two parts held back

The check that a booking's dates, codes and prices stand in its text (`supabase/functions/parse-booking/ground.mjs`, wave w3) and day changes by one sentence (`continent-app/src/lib/ai/dayCommands.js`, `dayOps.js`, `functions/api/day-op.js`, wave w4) each failed three judge rounds. The owner's rule is that such a wave does not merge, so they are not on main.

This branch holds them with the fixes made after the third judgement (886f946a43). Those last fixes were tested by their builder and not judged. The judge's words are beside this file. A fourth round with a fresh judge starts only after the owner's yes.

The check was not needed for the held-out bookings: micro F1 is 0.961 (38 documents, none missed, one invented) with and without it.

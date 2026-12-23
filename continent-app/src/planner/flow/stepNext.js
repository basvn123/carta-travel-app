import { createContext } from 'react';

/**
 * What the foot of a question says (K1, reel tabs v2, checkpoint D1), set
 * by the flow around a question body and read by StepFoot:
 *
 *   { main, label, flightsLabel, quiet: { label, onClick(run), withAnswer } | null }
 *
 * `main` is flowGraph footOf's ('next' | 'show' | 'flights' | 'create'),
 * `label` its words ("Next: When", "Show my trips"). A question body inside
 * a sheet (Save, not Continue) resets it to null, so a popover never names a
 * next step.
 */
export const StepNextContext = createContext(null);

/**
 * K1 Plan round 2 (c02): Tell hands its live reading (the words, the
 * popovers, a booking) up to the flow, so the ticket on top of the question
 * fills as the words are read. The flow passes a setter on Tell, null elsewhere.
 */
export const TellLiveContext = createContext(null);

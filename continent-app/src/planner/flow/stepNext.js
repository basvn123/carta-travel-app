import { createContext } from 'react';

/**
 * The name of the step after this one (K1 step D, the approved flow comp):
 * the question's glass Continue bar says it ("Next, When"). A question step
 * provides it; a question body inside a sheet (Save, not Continue) resets
 * it to null, so a popover never names a next step.
 */
export const StepNextContext = createContext(null);


/**
 * True when the question's style pill row already carries "Create a travel
 * style" (K1 step D review: the door sits beside the pill, not centred
 * under it), so the Who body does not draw a second one.
 */
export const StyleDoorContext = createContext(false);

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { getTasteInputs, subscribeTasteInputs } from '../mytrips/tasteInputs.js';

const TasteChips = lazy(() => import('../mytrips/TasteChips.jsx').then((m) => ({ default: m.TasteChips })));

/**
 * The interests Viantra reads from your saves and trips, with their Yes and
 * Niet ik (T1152, ROADMAP F3), one tap deep under Account, Jouw reizen (K1
 * round 5, lane S). The owner had "Jouw smaak" taken off Reisstijlen (note
 * 67o), but the verdicts still steer the trip finder's ranking and the
 * place page's "Why this place" (lib/taste/store.js), so the control stays
 * where the traveller's other settings are. Same chips, same verdict store
 * and sync, on the saves and trips My trips last published (tasteInputs.js).
 */
export function AccountTaste({ destinations, label }) {
  const [inputs, setInputs] = useState(getTasteInputs);
  useEffect(() => subscribeTasteInputs(setInputs), []);
  if (!destinations) return null;
  return (
    <div className="ac-taste">
      <Suspense fallback={null}>
        <TasteChips saves={inputs.saves} trips={inputs.trips} destinations={destinations} userId={inputs.userId} label={label} />
      </Suspense>
    </div>
  );
}

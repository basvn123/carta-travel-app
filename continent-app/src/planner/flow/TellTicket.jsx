import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { fromName } from '../../components/FromPicker.jsx';
import { countryName } from '../../lib/countryName.js';
import { startCountryOf } from '../../lib/settings/index.js';
import { useSettingsModel } from '../../browse/settings/settingsModel.js';
import { StyleCover } from '../../browse/styles/StyleCover.jsx';
import { styleName } from '../../browse/styles/styleBits.jsx';
import { openStudio } from '../../browse/styles/studioDoors.js';
import { Ticket } from './home/Ticket.jsx';
import { ticketFields } from './tellTicket.js';

/**
 * The ticket on top of Tell (K1 Plan round 1, comp v5): Plan home's ticket
 * (lane T's home/Ticket.jsx) without its stub, filled from what the words
 * say as they are read (tellTicket.js). Van is the departure; From stays a
 * question of its own in the flow, so Van is not a button here. The Stijl
 * row opens the Studio, where a pick is for this trip (useTripStyleDoor),
 * so it stands in for the Style tab on this step.
 *
 *   settings   Tell's live settings: the base, the words, the popovers
 */
export function TellTicket({ settings }) {
  const { t } = useI18n();
  const app = useSettings();
  const model = useSettingsModel();
  const ts = app?.travelStyles || null;
  const st = settings.style ? (ts?.list || []).find((x) => x.id === settings.style) || null : null;
  // The start's country as Settings reads it (a country start, the town's, else the home airport's).
  const start = { name: fromName(app), iso2: startCountryOf(model.m, model.data) || '' };
  const fields = ticketFields(settings, { start, countryName: (iso) => countryName(iso) });
  return (
    <Ticket
      className="pf-tell-ticket"
      {...fields}
      styleName={ts ? (st ? styleName(t, st) : t('pf.style.none')) : null}
      styleCover={<StyleCover style={st} />}
      onStyle={ts ? () => openStudio(ts) : undefined}
    />
  );
}

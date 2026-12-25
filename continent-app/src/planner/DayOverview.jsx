import React, { useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from '../components/ui/index.js';
import { SheetShell } from '../browse/SheetShell.jsx';
import {
  DownloadIcon, ShareIcon, LinkIcon, MapPinIcon, RouteIcon, CalendarIcon, ChevronDownIcon, PencilIcon, TicketIcon, BulbIcon,
} from '../components/Icons.jsx';

/**
 * The day kit (T433), the trip planner's "Your trip kit" for a day: local
 * tips, notes, documents and the ideas inbox, one tap each into a sheet. It
 * replaces the Files tab and the floating tips button over the map.
 *
 *   tools  [{ key, Icon, title, state, body }]
 */
export function DayKit({ tools }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(null);
  const shown = tools.filter(Boolean);
  if (!shown.length) return null;
  const tool = shown.find((x) => x.key === open) || null;
  return (
    <section className="itin-tools dayk" aria-labelledby="dayk-h">
      <h2 className="itin-h" id="dayk-h">{t('dayws.kitTitle')}</h2>
      <div className="itin-tool-grid">
        {shown.map((x) => (
          <Button key={x.key} variant="secondary" className="itin-tool" onClick={() => setOpen(x.key)} aria-haspopup="dialog">
            <span className="itin-tool-icon" aria-hidden="true"><x.Icon size={24} /></span>
            <span className="itin-tool-name">{x.title}</span>
            <span className="itin-tool-state">{x.state}</span>
          </Button>
        ))}
      </div>
      {tool && (
        <SheetShell title={tool.title} onClose={() => setOpen(null)} className="itin-tool-sheet dayk-sheet" labelId="dayk-sheet-title" width={560}>
          {tool.body}
        </SheetShell>
      )}
    </section>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export const KIT_ICONS = { tips: BulbIcon, notes: PencilIcon, files: TicketIcon, ideas: MapPinIcon };

/**
 * The day in Google Maps (T487), under the summary where a traveller looks
 * when they set off. One link when it fits; otherwise the day in parts, each
 * ending where the next begins, so no stop is ever dropped (a phone's browser
 * takes 3 stops a link, the desktop site 9; lib/routing.js).
 */
export function DayGmaps({ parts, dayNumber = null }) {
  const { t } = useI18n();
  if (!parts?.length) return null;
  const title = dayNumber ? t('day.gmapsOpen', { n: dayNumber }) : t('export.openInGmaps');
  const link = (href, label, key) => (
    <Button key={key} href={href} external size="sm" className="itin-export-link" iconStart={<MapPinIcon size={16} />}>
      {label}
    </Button>
  );
  if (parts.length === 1) return <div className="dayx-gmaps">{link(parts[0].url, title)}</div>;
  return (
    <div className="dayx-gmaps" role="group" aria-label={title}>
      <p className="dayx-gmaps-h">{title}</p>
      {parts.map((p, i) => link(p.url, t('day.gmapsPart', { i: i + 1, from: p.from.city || '', to: p.to.city || '' }), i))}
    </div>
  );
}

/** A file's button. While the file is made the kit's ring takes the icon's place and the words
 *  stay (the kit's own `loading` hides them): you still read what is being made. */
function FileButton({ Icon, onClick, busy = false, children }) {
  return (
    <Button variant="secondary" onClick={busy ? undefined : onClick} aria-busy={busy || undefined}
      iconStart={busy ? <span className="dayx-ring"><span className="btn-spinner" /></span> : <Icon size={20} />}>
      {children}
    </Button>
  );
}

/**
 * Take the day with you (T433), the trip planner's export row: the PDF and a
 * share link first (Google Maps moved up to DayGmaps, T487), the calendar and My Maps under
 * "More". Files are behind the pass; the link and Google Maps are not. `busy` ({ pdf, ics })
 * turns the button of a file that is being made (useDayExports.js).
 */
export function DayExports({ onPdf, onShareLink, onShareText, onIcs, onKml, note, busy = null }) {
  const { t } = useI18n();
  const [more, setMore] = useState(false);
  return (
    <section className="itin-export dayx" aria-labelledby="dayx-h">
      <h2 className="itin-h" id="dayx-h">{t('export.exportAndShare')}</h2>
      <div className="itin-export-grid">
        <FileButton Icon={DownloadIcon} onClick={onPdf} busy={busy?.pdf}>{t('export.downloadPdf')}</FileButton>
        <Button variant="secondary" iconStart={<LinkIcon size={20} />} onClick={onShareLink}>
          {t('dayws.shareLink')}
        </Button>
      </div>
      <Button
        variant="quiet"
        size="sm"
        className="itin-export-more"
        aria-expanded={more}
        onClick={() => setMore((v) => !v)}
        iconEnd={<ChevronDownIcon size={16} className={more ? 'plan-chev is-open' : 'plan-chev'} />}
      >
        {t('plan.moreExports')}
      </Button>
      {more && (
        <div className="itin-export-grid">
          <FileButton Icon={CalendarIcon} onClick={onIcs} busy={busy?.ics}>{t('export.calendar')}</FileButton>
          <Button variant="secondary" iconStart={<RouteIcon size={20} />} onClick={onKml}>{t('export.myMaps')}</Button>
          <Button variant="secondary" iconStart={<ShareIcon size={20} />} onClick={onShareText}>{t('dayws.shareText')}</Button>
        </div>
      )}
      {note && <p className="itin-export-note" role="status">{note}</p>}
    </section>
  );
}

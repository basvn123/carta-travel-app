import React, { useState } from 'react';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { CheckIcon, ChevronRightIcon, DownloadIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { usePaywall } from '../../hooks/usePaywall.jsx';
import { buildTripShareUrl } from '../../lib/shareLink.js';
import { trackFunnel } from '../../lib/funnelCounts.js';
import { VisibilityChoice } from '../flow/VisibilityChoice.jsx';

/**
 * Share this trip (T847, owner board panel 10, kept): who can see it (the
 * same three chips as Create trip), Copy link (the phone's own share sheet
 * where there is one), Download PDF behind the pass like before, and
 * Calendar and maps, which opens the route's export block. Who can see it
 * left the trip settings for here, so the settings hold only what the trip
 * is made of.
 *
 *   visibility, onVisibility(v)
 *   sharePayload   the trip as a share link carries it
 *   onPdf()        the trip's PDF when there is no `exports` list
 *   exports        the trip's ways out as rows (TripItinerary's 'export' part)
 */
export function ShareSheet({ anchorRef = null, title, visibility, onVisibility, sharePayload, onPdf, exports = null, onClose }) {
  const { t } = useI18n();
  const paywall = usePaywall();
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = await buildTripShareUrl(sharePayload);
    if (!url) return;
    trackFunnel('shared');
    if (typeof navigator !== 'undefined' && navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
      try { await navigator.share({ title, url }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote('');
      setCopied(true);
    } catch {
      setNote(t('export.linkFailed'));
    }
  };
  return (
    <SheetShell title={t('tp.sh.title')} onClose={onClose} anchorRef={anchorRef} width={420} className="tpsh-sheet" labelId="tpsh-title">
      <div className="tpsh">
        <section className="tpsh-sec" aria-labelledby="tpsh-who">
          <h3 className="tpsh-h" id="tpsh-who">{t('pf.create.visibility')}</h3>
          <VisibilityChoice value={visibility} onChange={onVisibility} long className="tpsh-vis" />
        </section>
        {/* K1, reel tabs v2 (P52, P62): one list of the ways out, Copy link
            first with its answer on its own row, then the trip's files and
            Google Maps (the Itinerary's old export block, `exports`). */}
        <ul className="tpsh-rows">
          <li>
            {/* "Copied" answers on the row's own end (the approved picture). */}
            <Button variant="quiet" className="tpsh-row tpsh-copy" iconStart={<HouseIcon.copy size={18} />} haptic="tick" onClick={copy} disabled={!sharePayload}>
              {t('tp.sh.copy')}
            </Button>
            <span className="tpsh-end" role="status">{copied && <><CheckIcon size={16} />{t('tp.sh.copied')}</>}</span>
            {note && <p className="tpsh-note" role="status">{note}</p>}
          </li>
          {!exports && (
            <li>
              <Button variant="quiet" className="tpsh-row" iconStart={<DownloadIcon size={18} />} iconEnd={<ChevronRightIcon size={16} />}
                onClick={() => { if (paywall.require('export')) onPdf?.(); }}>
                {t('tp.sh.pdf')}
              </Button>
            </li>
          )}
        </ul>
        {exports}
      </div>
    </SheetShell>
  );
}

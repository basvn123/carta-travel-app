import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { haptic } from '../../lib/haptics.js';
import { commonsPageUrl, creditFor } from '../../lib/imageCredit.js';

/**
 * "Photo credits" at the foot of Plan home (K1, reel tabs v2; owner
 * 2026-12-01: no licence or credit text on any photo, at any width). The
 * credit is owed to the photographer, so it stays one tap away: this link
 * opens a sheet with each photo the page shows, its author and licence, and
 * a link to the photo's own page.
 *
 *   photos   [{ url, label, author, licence, page }]; a photo with no author
 *            (a destination's own image) is looked up on the tap, never before
 */
export function PhotoCredits({ photos = [] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState({});
  const btnRef = useRef(null);
  const list = useMemo(() => {
    const seen = new Set();
    return photos.filter((p) => p?.url && !seen.has(p.url) && seen.add(p.url));
  }, [photos]);

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    for (const p of list) {
      if (p.author) continue;
      creditFor(p.url).then((c) => { if (live && c) setFound((f) => (f[p.url] ? f : { ...f, [p.url]: c })); }).catch(() => {});
    }
    return () => { live = false; };
  }, [open, list]);

  if (!list.length) return null;
  return (
    <p className="pfx-credits">
      <Button ref={btnRef} variant="quiet" size="sm" className="pfx-credits-btn" haptic="tick" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {t('pf.credits')}
      </Button>
      {open && (
        <SheetShell title={t('pf.credits')} className="pfx-sheet pfx-credits-sheet" labelId="pfx-credits-title" anchorRef={btnRef}
          onClose={() => { haptic('tick'); setOpen(false); }}>
          <ul className="pfx-credit-list">
            {list.map((p) => {
              const hit = found[p.url] || null;
              const credit = [p.author || hit?.by, p.licence || hit?.lic].filter(Boolean).join(', ');
              const page = p.page || hit?.page || commonsPageUrl(p.url);
              return (
                <li key={p.url} className="pfx-credit">
                  <span className="pfx-credit-text">{credit ? t('pf.credits.row', { label: p.label, credit }) : p.label}</span>
                  {page && <a className="pfx-credit-link" href={page} target="_blank" rel="noopener noreferrer">{t('pf.credits.page')}</a>}
                </li>
              );
            })}
          </ul>
        </SheetShell>
      )}
    </p>
  );
}

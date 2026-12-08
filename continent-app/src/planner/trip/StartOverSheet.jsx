import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { SheetShell } from '../../browse/SheetShell.jsx';

/**
 * Start over, asked in a sheet of ours (K1, reel tabs v2, checkpoint D2+D3:
 * it replaces the browser's own confirm box). It names what goes, then the
 * one way to go on and the way to keep the trip. The same clear as before
 * (useTripPlannerEffects' startOver); keeping closes the sheet only.
 */
export function StartOverSheet({ anchorRef = null, onStart, onClose }) {
  const { t } = useI18n();
  return (
    <SheetShell title={t('tp.over.title')} onClose={onClose} anchorRef={anchorRef} width={420} className="tff-card-sheet tpg-over" labelId="tpg-over-title">
      <p className="tpg-over-lost">{t('tp.over.lost')}</p>
      <div className="tpg-over-acts">
        <Button variant="secondary" block className="tpg-over-go trip-startover-go" haptic="confirm" onClick={() => { onClose(); onStart(); }}>
          {t('trip.startOver')}
        </Button>
        <Button variant="primary" block className="tpg-over-keep" haptic="tick" onClick={onClose}>
          {t('tp.over.keep')}
        </Button>
      </div>
    </SheetShell>
  );
}

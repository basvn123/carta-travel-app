import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { ArrowRightIcon, PencilIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { QUESTIONS } from './questions.js';
import { QuestionBody } from './QuestionScreen.jsx';
import { useBcp47, useMonths, whenText } from './flowHooks.js';
import { assumptionChips, checkWalk, pricedFromName } from './assumptions.js';
import { useChipDelta } from './useChipDelta.js';
import { signedMoney } from '../finder/finderText.js';

/** The fact bar's order and marks (K1, reel tabs v2, checkpoint D2+D3). */
const FACTS = [['who', HouseIcon.dockFriends], ['when', HouseIcon.whenDates], ['from', HouseIcon.pinSolid]];

/**
 * The shared assumption bar (G12 plan rethink, decision §1.4, §3.3): the
 * answers the trips were priced on, so a direct landing never hides what was
 * assumed. A cell opens that question's own body (the screens of the flow)
 * and saves it for this trip; the trips re-price from the new settings. The
 * delta on a change is B5 (decision §3.3). "Check what Viantra guessed"
 * (G12 L7) walks the guessed answers one sheet at a time, biggest price
 * effect first.
 *
 * K1 (reel tabs v2, checkpoint D2+D3, owner note 3: "better structured and
 * nicer"): one bar of three fact cells, who, when, from, each with its mark;
 * a guessed one says "Guessed" on its own cell. The style is the Style tab's
 * and the Trip settings row's now, so the bar has no style switch.
 *
 *   settings, save(next)  the trip's settings and their store
 *   onEdit(id)            instead of the bar's own sheet (the trip page
 *                         opens its trip settings, which keep the route in step)
 *   onMore()              the trip settings (on a found trip: the pencil)
 *   receipt               G12 L9: the price shown now (lib/price/receiptDiff.js
 *                         receiptOfTrip or receiptOfQuote); after a change
 *                         the bar says what it did, with Undo
 *   foot                  on the trip page, inside "What the price depends
 *                         on": only the line on what a change did
 *   answers, onReopen     the list's answers (finderText answersLine:
 *                         { chips }): the pencil lists every answer, each
 *                         reopening its question
 */
export function AssumptionBar({ settings, save, onEdit = null, onMore = null, receipt = null, foot = false, answers = null, onReopen = null }) {
  const { t, lang } = useI18n();
  const delta = useChipDelta(settings, receipt, save);
  const app = useSettings();
  const months = useMonths();
  const bcp47 = useBcp47();
  const [open, setOpen] = useState('');
  // G12 L7 "Check my assumptions": the guessed answers still to walk, in
  // order of price effect; each save opens the next, the walk ends by itself.
  const [walk, setWalk] = useState([]);
  const anchorRef = useRef(null);
  const when = whenText(t, settings.when, months, bcp47);
  const chips = assumptionChips(settings, { t, when, fromName: app?.model?.fromPlace?.name || pricedFromName(app?.data) });
  const toCheck = checkWalk(settings);
  const edit = (id, el) => {
    if (onEdit) { onEdit(id); return; }
    anchorRef.current = el;
    setOpen(id);
  };
  const startCheck = (el) => {
    const [first, ...rest] = toCheck;
    if (!first) return;
    setWalk(onEdit ? [] : rest);
    edit(first, el);
  };
  const [listOpen, setListOpen] = useState(false);
  const editRef = useRef(null);
  const close = () => { setOpen(''); setWalk([]); };
  const commit = (next) => {
    save(next);
    const [nextId, ...rest] = walk;
    setWalk(rest);
    setOpen(nextId || '');
  };
  const deltaLine = delta.diff && (
    <p className="pf-abar-delta" role="status">
      <span className="money">{deltaText(t, lang, delta.diff)}</span>
      <Button variant="quiet" size="sm" haptic="tick" onClick={delta.undo}>{t('pf.delta.undo')}</Button>
    </p>
  );
  const sheet = open && (
    <SheetShell title={t(QUESTIONS[open]?.titleKey || 'pf.sheet')} onClose={close} anchorRef={anchorRef} width={440} className="pf-settings">
      <div className="pf-set-edit pf-q">
        <QuestionBody id={open} settings={settings} doneLabel={t('pf.set.save')} key={open} commit={commit} />
      </div>
    </SheetShell>
  );
  if (foot) {
    // The trip page: the guesses are marked on its own cells and Check sits
    // in its head (TripSummary); here only the line on what a change did.
    return (
      <div className="pf-abar-wrap tff-asum tpg-asum">
        {deltaLine}
        {sheet}
      </div>
    );
  }
  const byId = Object.fromEntries(chips.map((c) => [c.id, c]));
  const canList = answers?.chips?.length > 0 && onReopen;
  return (
    <div className="pf-abar-wrap tff-asum">
      <div className="tff-asum-row">
        <ul className="pf-abar tff-facts" aria-label={t('pf.abar.label')}>
          {FACTS.map(([id, Icon]) => {
            const c = byId[id];
            if (!c) return null;
            return (
              <li key={id}>
                <Button variant="quiet" haptic="tick"
                  className={`pf-abar-chip tff-fact${c.assumed ? ' is-assumed' : ''}`}
                  aria-label={t(c.assumed ? 'pf.abar.assumed' : 'pf.abar.given', { q: t(`pf.step.${id}`), a: c.label })}
                  onClick={(e) => edit(id, e.currentTarget)}>
                  <span className="tff-fact-k"><Icon size={14} />{c.assumed ? t('tf.bar.guessed') : t(`pf.step.${id}`)}</span>
                  <span className="tff-fact-v">{c.short || c.label}</span>
                </Button>
              </li>
            );
          })}
        </ul>
        {canList ? (
          <IconButton ref={editRef} tone="surface" className="tff-asum-ed" label={t('tf.asum.edit')} aria-haspopup="dialog" aria-expanded={listOpen} haptic="tick" onClick={() => setListOpen(true)}>
            <PencilIcon size={16} />
          </IconButton>
        ) : onMore && (
          // On a found trip (no answers line behind it) the edit is the trip settings.
          <IconButton tone="surface" className="tff-asum-ed" label={t('pf.settings')} aria-haspopup="dialog" haptic="tick" onClick={onMore}>
            <PencilIcon size={16} />
          </IconButton>
        )}
      </div>
      {!canList && toCheck.length > 0 && (
        <Button variant="quiet" size="sm" className="pf-abar-check" haptic="tick" aria-label={t('pf.abar.check')} iconEnd={<ArrowRightIcon size={14} />} onClick={(e) => startCheck(e.currentTarget)}>
          {t('tf.asum.check')}
        </Button>
      )}
      {deltaLine}
      {sheet}
      {listOpen && (
        <SheetShell title={t('tf.asum.edit')} onClose={() => setListOpen(false)} anchorRef={editRef} width={440} className="pf-settings tff-asum-sheet">
          {toCheck.length > 0 && (
            <Button variant="secondary" size="sm" className="pf-abar-check tff-answer" haptic="tick" aria-label={t('pf.abar.check')} iconEnd={<ArrowRightIcon size={14} />}
              onClick={() => { setListOpen(false); startCheck(editRef.current); }}>
              {t('tf.asum.check')}
            </Button>
          )}
          <ul className="tff-answers" aria-label={t('tf.chip.change')}>
            {answers.chips.map((c) => (
              <li key={c.id}>
                <Button variant="secondary" size="sm" className="tff-answer" haptic="tick" aria-label={t('tf.chip.changeOne', { answer: c.label })} iconEnd={<ArrowRightIcon size={14} />}
                  onClick={() => { setListOpen(false); onReopen(c.q); }}>
                  {c.label}
                </Button>
              </li>
            ))}
          </ul>
        </SheetShell>
      )}
    </div>
  );
}

/**
 * The words for a change's price difference (G12 L9). A whole-trip figure
 * only like for like; with a "Not yet" line in both, the difference is
 * named on the lines that moved ("-40 euros on beds"), never as a cheaper
 * trip; with different live lines, no figure at all.
 */
function deltaText(t, lang, d) {
  if (!d.comparable) return t('pf.delta.notComparable');
  const eur = signedMoney(d.total, { locale: lang });
  if (!d.partial) return t('pf.delta.total', { eur });
  const names = d.lines.map((x) => t(`pf.delta.l.${x.id}`)).join(', ');
  return t('pf.delta.lines', { eur, lines: names });
}

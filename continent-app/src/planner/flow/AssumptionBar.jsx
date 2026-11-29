import React, { useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useSettings } from '../../components/SettingsLine.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { ArrowRightIcon, PencilIcon } from '../../components/Icons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { QUESTIONS } from './questions.js';
import { QuestionBody } from './QuestionScreen.jsx';
import { StyleSwitch } from './StyleBar.jsx';
import { useBcp47, useMonths, whenText } from './flowHooks.js';
import { assumptionChips, checkWalk, pricedFromName } from './assumptions.js';
import { useChipDelta } from './useChipDelta.js';
import { signedMoney } from '../finder/finderText.js';

/**
 * The shared assumption bar (G12 plan rethink, decision §1.4, §3.3): the
 * same chips on Trips for you, the found trip and the trip page, so a
 * direct landing never hides what was assumed. Who, From, When and length,
 * the style switch, then More. Solid = given; dashed = assumed. A chip
 * opens that question's own body (the screens of the flow) and saves it
 * for this trip; the trips re-price from the new settings. The delta on a
 * change is B5 (decision §3.3). "Check my assumptions" (G12 L7) walks the
 * dashed chips one sheet at a time, biggest price effect first.
 *
 *   settings, save(next)  the trip's settings and their store
 *   onEdit(id)            instead of the bar's own sheet (the trip page
 *                         opens its trip settings, which keep the route in step)
 *   onMore()              the trip settings (way there, bed, budget, ...)
 *   receipt               G12 L9: the price shown now (lib/price/receiptDiff.js
 *                         receiptOfTrip or receiptOfQuote); after a chip
 *                         change the bar says what it did, with Undo
 *   summary               K1 step D, stage 3 (the flow comp, simpler 1): on
 *                         Trips for you the bar is one answers card: what was
 *                         said as solid chips with the places and likes in
 *                         words, Viantra's guesses on a dashed line with
 *                         Check, and an edit button for every answer
 *   foot                  K1 step D, stage 5: on the trip page, inside the
 *                         "What the price depends on" card: only the guesses
 *                         (dashed, with Check), the style switch and the
 *                         delta line; the card's cells show the given answers
 *   answers               with summary: the list's answers line
 *                         (finderText answersLine: { chips }), each chip
 *                         reopening its question through onReopen(q), as the
 *                         list's own chip row did
 */
export function AssumptionBar({ settings, save, onEdit = null, onMore = null, receipt = null, summary = false, foot = false, answers = null, onReopen = null }) {
  const { t, lang } = useI18n();
  const delta = useChipDelta(settings, receipt, save);
  const app = useSettings();
  const months = useMonths();
  const bcp47 = useBcp47();
  const [open, setOpen] = useState('');
  // G12 L7 "Check my assumptions": the dashed chips still to walk, in order
  // of price effect; each save opens the next, the walk ends by itself.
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
  const chip = (c) => (
    <li key={c.id}>
      <Button
        variant="secondary"
        size="sm"
        className={`pf-abar-chip${c.assumed ? ' is-assumed' : ''}`}
        aria-label={t(c.assumed ? 'pf.abar.assumed' : 'pf.abar.given', { q: t(`pf.step.${c.id}`), a: c.label })}
        onClick={(e) => edit(c.id, e.currentTarget)}
      >
        {c.label}
      </Button>
    </li>
  );
  const deltaLine = delta.diff && (
    <p className="pf-abar-delta" role="status">
      <span className="money">{deltaText(t, lang, delta.diff)}</span>
      <Button variant="quiet" size="sm" onClick={delta.undo}>{t('pf.delta.undo')}</Button>
    </p>
  );
  const sheet = open && (
    <SheetShell title={t(QUESTIONS[open]?.titleKey || 'pf.sheet')} onClose={close} anchorRef={anchorRef} width={440} className="pf-settings">
      <div className="pf-set-edit">
        <QuestionBody id={open} settings={settings} doneLabel={t('pf.set.save')} key={open} commit={commit} />
      </div>
    </SheetShell>
  );
  if (foot) {
    const guessed = chips.filter((c) => c.assumed);
    return (
      <div className="pf-abar-wrap tff-asum tpg-asum">
        <div className="tff-asum-a2">
          {guessed.length > 0 && <p className="tff-asum-gk">{t('tf.asum.guess')}</p>}
          <ul className="pf-abar is-guess" aria-label={t('pf.abar.label')}>
            {guessed.map(chip)}
            <li><StyleSwitch settings={settings} save={save} /></li>
          </ul>
          {toCheck.length > 0 && (
            <Button variant="quiet" size="sm" className="pf-abar-check" aria-label={t('pf.abar.check')} iconEnd={<ArrowRightIcon size={14} />} onClick={(e) => startCheck(e.currentTarget)}>
              {t('tf.asum.check')}
            </Button>
          )}
        </div>
        {deltaLine}
        {sheet}
      </div>
    );
  }
  if (summary) {
    const given = chips.filter((c) => !c.assumed);
    const guessed = chips.filter((c) => c.assumed);
    // The places and the likes in words after the chips (the answers line's
    // own parts); who, from and when are the chips themselves.
    const words = (answers?.chips || []).filter((c) => c.id.startsWith('place:') || c.id.startsWith('like:')).map((c) => c.label);
    return (
      <div className="pf-abar-wrap tff-asum">
        <div className="tff-asum-a1">
          <div className="tff-asum-tx">
            <p className="tff-asum-k">{t('tf.chip.label')}</p>
            <ul className="pf-abar" aria-label={t('pf.abar.label')}>
              {given.map(chip)}
              <li><StyleSwitch settings={settings} save={save} /></li>
              {words.length > 0 && <li className="tff-asum-words">{words.join(', ')}</li>}
            </ul>
          </div>
          {answers?.chips?.length > 0 && onReopen ? (
            <IconButton ref={editRef} className="tff-asum-ed" label={t('tf.asum.edit')} aria-haspopup="dialog" aria-expanded={listOpen} onClick={() => setListOpen(true)}>
              <PencilIcon size={16} />
            </IconButton>
          ) : onMore && (
            // Stage 4 review: on the found trip (no answers line behind it)
            // the card's edit is the bar's old More, the trip settings.
            <IconButton className="tff-asum-ed" label={t('pf.settings')} aria-haspopup="dialog" onClick={onMore}>
              <PencilIcon size={16} />
            </IconButton>
          )}
        </div>
        {guessed.length > 0 && (
          <div className="tff-asum-a2">
            <p className="tff-asum-gk">{t('tf.asum.guess')}</p>
            <ul className="pf-abar is-guess" aria-label={t('tf.asum.guess')}>
              {guessed.map(chip)}
            </ul>
            {toCheck.length > 0 && (
              <Button variant="quiet" size="sm" className="pf-abar-check" aria-label={t('pf.abar.check')} iconEnd={<ArrowRightIcon size={14} />} onClick={(e) => startCheck(e.currentTarget)}>
                {t('tf.asum.check')}
              </Button>
            )}
          </div>
        )}
        {deltaLine}
        {sheet}
        {listOpen && (
          <SheetShell title={t('tf.asum.edit')} onClose={() => setListOpen(false)} anchorRef={editRef} width={440} className="pf-settings tff-asum-sheet">
            <ul className="tff-answers" aria-label={t('tf.chip.change')}>
              {answers.chips.map((c) => (
                <li key={c.id}>
                  <Button variant="secondary" size="sm" className="tff-answer" aria-label={t('tf.chip.changeOne', { answer: c.label })} iconEnd={<ArrowRightIcon size={14} />}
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
  return (
    <div className="pf-abar-wrap">
      <ul className="pf-abar" aria-label={t('pf.abar.label')}>
        {chips.map((c) => (
          <li key={c.id}>
            <Button
              variant="secondary"
              size="sm"
              className={`pf-abar-chip${c.assumed ? ' is-assumed' : ''}`}
              aria-label={t(c.assumed ? 'pf.abar.assumed' : 'pf.abar.given', { q: t(`pf.step.${c.id}`), a: c.label })}
              onClick={(e) => edit(c.id, e.currentTarget)}
            >
              {c.label}
            </Button>
          </li>
        ))}
        <li><StyleSwitch settings={settings} save={save} /></li>
        {toCheck.length > 0 && (
          <li><Button variant="quiet" size="sm" className="pf-abar-check" onClick={(e) => startCheck(e.currentTarget)}>{t('pf.abar.check')}</Button></li>
        )}
        {onMore && (
          <li><Button variant="quiet" size="sm" onClick={onMore}>{t('pf.abar.more')}</Button></li>
        )}
      </ul>
      {delta.diff && (
        <p className="pf-abar-delta" role="status">
          <span className="money">{deltaText(t, lang, delta.diff)}</span>
          <Button variant="quiet" size="sm" onClick={delta.undo}>{t('pf.delta.undo')}</Button>
        </p>
      )}
      {open && (
        <SheetShell title={t(QUESTIONS[open]?.titleKey || 'pf.sheet')} onClose={close} anchorRef={anchorRef} width={440} className="pf-settings">
          <div className="pf-set-edit">
            <QuestionBody id={open} settings={settings} doneLabel={t('pf.set.save')} key={open} commit={commit} />
          </div>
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

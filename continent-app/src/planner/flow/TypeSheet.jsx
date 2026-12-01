import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { Button, Chip, ChipGroup, Field } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { haptic } from '../../lib/haptics.js';
import { formatMoney } from '../../lib/money.js';
import { countryName } from '../../lib/countryName.js';
import { loadSearchIndex } from '../../lib/searchIndex.js';
import { cartaPlaces, cartaRegionsFrom, loadAreas, loadTownsFor, resolveIds, suggest } from '../../lib/search/index.js';
import { useBcp47, useMonths, useTripVocab } from './flowHooks.js';
import { TRIP_STEPS } from './setupScreens.jsx';
import { cutSaid, saidOf, sheetSeed, togglePhrase, typedChips } from './typeSheetModel.js';

/** How long after the last key the words are read again (Tell's own beat). */
const PARSE_DELAY_MS = 250;
const MAX_RECS = 3;
const REC_TYPES = ['place', 'town', 'region', 'country'];
const SHEET_MONTHS = 6;
const UNSURE = ['pf.type.warm', 'pf.type.city', 'pf.type.sea'];

/** A recommendation as the seed's place: a town or a region stands for the
 *  catalogue place it resolves to (lib/search resolveIds), a country for itself. */
function toPick(item, places) {
  if (item.type === 'country') return item.cc ? { kind: 'country', id: item.cc, iso2: item.cc, name: item.name } : null;
  const id = item.type === 'place' ? item.id : resolveIds(item, places)[0];
  if (!id) return null;
  const p = places.find((x) => x.id === id);
  return { kind: 'place', id, iso2: p?.iso2 || item.cc || '', name: item.name };
}

/**
 * The typed way to start (K1, reel tabs v2, checkpoint C): Plan home's quiet
 * line opens this sheet. As the traveller types, Viantra recommends the
 * places it knows, so nothing has to be spelled; a month and a budget are
 * one tap, or typed. Everything it understood stands as a chip that can be
 * removed, and the button says what happens next.
 *
 *   onStart({ text, seed, tell })   the old door's contract: typed words go
 *                                   to Tell (`tell`), tapped picks ride in a
 *                                   PlanSeed (typeSheetModel sheetSeed)
 *   onClose()
 *   anchorRef                       the line, for the sheet on a pointer screen
 */
export function TypeSheet({ onClose, onStart, anchorRef }) {
  const { t, lang } = useI18n();
  const data = useFirstRun()?.data || null;
  const months = useMonths();
  const bcp47 = useBcp47();
  const parseCtx = useTripVocab();
  const fieldRef = useRef(null);
  const [text, setText] = useState('');
  const [read, setRead] = useState('');
  const [picks, setPicks] = useState({ place: null, month: null, budget: null });

  // Read again a beat after the last key.
  useEffect(() => {
    const id = setTimeout(() => setRead(text), PARSE_DELAY_MS);
    return () => clearTimeout(id);
  }, [text]);

  const dayFmt = useMemo(() => new Intl.DateTimeFormat(bcp47, { day: 'numeric', month: 'short' }), [bcp47]);
  const monthName = (m) => months.find((x) => x.m === m)?.label || '';
  const typed = useMemo(() => typedChips(read, parseCtx, {
    t,
    monthName: (m) => months.find((x) => x.m === m)?.label || '',
    day: (iso) => dayFmt.format(new Date(`${iso}T12:00:00`)),
    money: (eur) => formatMoney(eur),
  }), [read, parseCtx, t, months, dayFmt]);

  // Recommendations: the search's own index (SearchPanel wires the same).
  const places = useMemo(() => cartaPlaces(data), [data]);
  const [areas, setAreas] = useState(null);
  const [cartaRegions, setCartaRegions] = useState([]);
  const [towns, setTowns] = useState([]);
  useEffect(() => {
    let live = true;
    loadAreas().then((a) => { if (live) setAreas(a); }).catch(() => {});
    loadSearchIndex().then((ix) => { if (live) setCartaRegions(cartaRegionsFrom(ix)); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const query = picks.place ? '' : text.trim();
  useEffect(() => {
    if (query.length < 2) { setTowns([]); return undefined; }
    let live = true;
    loadTownsFor(query).then((rows) => { if (live) setTowns(rows || []); }).catch(() => {});
    return () => { live = false; };
  }, [query]);
  const recs = useMemo(() => {
    if (query.length < 2) return [];
    // noTokens: "beach" stays a word for Tell, it is not lifted as a filter here.
    return suggest(query, { places, towns, areas, cartaRegions, lang, noTokens: true }).items
      .filter((it) => REC_TYPES.includes(it.type)).slice(0, MAX_RECS);
  }, [query, places, towns, areas, cartaRegions, lang]);

  const line = text.trim();
  const seed = sheetSeed(picks);
  const placeName = picks.place?.name || typed.chips.find((c) => c.key.startsWith('place:'))?.text || '';
  const go = (tell) => onStart({ text: line, seed, tell: tell || Boolean(line) });
  const pickRec = (item) => {
    const place = toPick(item, places);
    if (!place) return;
    // The letters typed were the search for this place: the chip stands for them now.
    setPicks((p) => ({ ...p, place }));
    setText('');
    setRead('');
    fieldRef.current?.focus();
  };
  const dropTyped = (chip) => {
    const next = cutSaid(text, saidOf(typed.parsed, chip));
    setText(next);
    setRead(next);
  };
  const sub = (item) => [
    t(`pf.type.kind.${item.type}`),
    item.cc && item.type !== 'country' ? countryName(item.cc) : '',
  ].filter(Boolean).join(', ');

  const tapped = [
    picks.place && { key: 'place', name: picks.place.name, icon: <HouseIcon.pinSolid size={16} />, drop: () => setPicks((p) => ({ ...p, place: null })) },
    picks.month && {
      key: 'month', name: picks.month === 'any' ? t('pf.type.anyMonth') : monthName(picks.month),
      icon: <HouseIcon.whenDates size={16} />, drop: () => setPicks((p) => ({ ...p, month: null })),
    },
    picks.budget && { key: 'budget', name: formatMoney(picks.budget), icon: null, drop: () => setPicks((p) => ({ ...p, budget: null })) },
  ].filter(Boolean);
  const hasToks = tapped.length > 0 || typed.chips.length > 0;

  return (
    <SheetShell title={t('pf.type.title')} className="pfx-sheet tsh" labelId="tsh-title" anchorRef={anchorRef}
      initialFocusRef={fieldRef} onClose={() => { haptic('tick'); onClose(); }}>
      <Field ref={fieldRef} id="pf-type-field" className="tsh-field" label={t('pf.type.field')} hideLabel type="text"
        maxLength={600} autoComplete="off" enterKeyHint="go" value={text} placeholder={t('pf.type.line')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); haptic('confirm'); go(false); } }} />

      {hasToks && (
        <ul className="tsh-toks" aria-label={t('pf.type.understood')}>
          {tapped.map((c) => (
            <li key={c.key}>
              <Pressable className="tsh-tok" data-tok={c.key} haptic="tick" aria-label={t('pf.type.remove', { name: c.name })} onClick={c.drop}>
                {c.icon}
                <span className="tsh-tok-name">{c.name}</span>
                <HouseIcon.close size={14} />
              </Pressable>
            </li>
          ))}
          {typed.chips.map((c) => (
            <li key={c.key}>
              <Pressable className="tsh-tok is-typed" data-tok={c.key} haptic="tick" aria-label={t('pf.type.remove', { name: c.text })} onClick={() => dropTyped(c)}>
                <span className="tsh-tok-name">{c.text}</span>
                <HouseIcon.close size={14} />
              </Pressable>
            </li>
          ))}
        </ul>
      )}

      {recs.length > 0 && (
        <section aria-labelledby="tsh-places">
          <h3 className="tsh-lab" id="tsh-places">{t('pf.type.places')}</h3>
          <ul className="tsh-recs">
            {recs.map((item) => (
              <li key={item.key}>
                <Pressable className="tsh-rec" haptic="tick" onClick={() => pickRec(item)}>
                  <span className="tsh-rec-pin" aria-hidden="true"><HouseIcon.pinSolid size={22} /></span>
                  <span className="tsh-rec-txt">
                    <span className="tsh-rec-name">{item.name}</span>
                    <span className="tsh-rec-sub">{sub(item)}</span>
                  </span>
                  <HouseIcon.plus size={20} className="tsh-rec-add" />
                </Pressable>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!picks.place && (
        <section aria-labelledby="tsh-unsure">
          <h3 className="tsh-lab" id="tsh-unsure">{t('pf.type.unsure')}</h3>
          <div className="tsh-chips">
            {UNSURE.map((k) => (
              <Chip key={k} kind="filter" selected={text.toLowerCase().includes(t(k).toLowerCase())}
                onClick={() => setText(togglePhrase(text, t(k)))}>
                {t(k)}
              </Chip>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="tsh-when">
        <h3 className="tsh-lab" id="tsh-when">{t('pf.type.when')}</h3>
        <ChipGroup label={t('pf.type.when')} className="tsh-chips">
          {months.slice(0, SHEET_MONTHS).map((x) => (
            <Chip key={x.m} kind="choice" selected={picks.month === x.m} onClick={() => setPicks((p) => ({ ...p, month: x.m }))}>{x.label}</Chip>
          ))}
          <Chip kind="choice" selected={picks.month === 'any'} onClick={() => setPicks((p) => ({ ...p, month: 'any' }))}>{t('pf.type.anyMonth')}</Chip>
        </ChipGroup>
      </section>

      <section aria-labelledby="tsh-budget">
        <h3 className="tsh-lab" id="tsh-budget">{t('pf.type.budget')}</h3>
        <ChipGroup label={t('pf.type.budget')} className="tsh-chips">
          {TRIP_STEPS.map((n) => (
            <Chip key={n} kind="choice" selected={picks.budget === n} onClick={() => setPicks((p) => ({ ...p, budget: n }))}>{formatMoney(n)}</Chip>
          ))}
          <Chip kind="choice" selected={false} onClick={() => setPicks((p) => ({ ...p, budget: null }))}>{t('pf.type.noBudget')}</Chip>
        </ChipGroup>
      </section>

      <div className="tsh-foot">
        <Button variant="primary" className="pfx-go tsh-go" haptic="confirm" iconEnd={<HouseIcon.arrow size={22} />} onClick={() => go(false)}>
          {placeName ? t('pf.type.goTo', { place: placeName }) : t('pf.type.go')}
        </Button>
        {/* Interim (K1): the booking upload lives on Tell; the question-flow
            stage gives it its own button on "What have you booked already?". */}
        <Button variant="quiet" className="tsh-booked" haptic="tick" onClick={() => go(true)}>{t('pf.type.booked')}</Button>
      </div>
    </SheetShell>
  );
}

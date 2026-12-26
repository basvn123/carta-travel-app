import React, { Suspense, lazy, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import NotYet from '../../../components/NotYet.jsx';
import { openPriceSheet, refreshPriceSheet, usePriceSheet } from '../../../components/price/priceSheetStore.js';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { clay } from '../../../components/ui/clay.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useFocusTrap } from '../../../hooks/useFocusTrap.js';
import { useI18n } from '../../../i18n/index.jsx';
import { useFirstRun } from '../../../lib/firstRunContext.js';
import { formatMoney } from '../../../lib/money.js';
import { bedIsEstimate, bedTier, bedWord } from '../../../lib/price/display.js';
import { prefersReducedMotion, useDialogExit } from '../../../lib/motion.js';
import { offeredStayTiers } from '../../../lib/runtime_pricing.js';
import { MAX_STYLES, WHO_KINDS, afterChoicesChange, draftFromTemplate, kindOfCounts } from '../../../lib/travelStyles.js';
import { useRoll } from '../StaySpendFields.jsx';
import { styleName } from '../styleBits.jsx';
import { closeStyleSheet } from '../styleSheetStore.js';
import { usePlaceDay } from './placeDay.js';
import { useHasGroups } from './useHasGroups.js';
import { Radios } from './sheetKit.jsx';
import { baseOf, draftOf, freeName, isAdapted, isDefault, pricedOf, restToStore, sameAnswers } from './sheetDraft.js';
import { Ico } from './SheetIcons.jsx';
import { ExtrasTab, StayTab, TasteTab, WayTab, WhoTab } from './tabs.jsx';
import { bedClay, bedLine, eatClay, eatWord, faceOf, whoClay } from './styleWords.jsx';
import '../../../styles/99-explore-styles.css';

const GroupStyleCovers = lazy(() => import('./GroupStyles.jsx').then((m) => ({ default: m.GroupStyleCovers })));

const TABS = ['who', 'stay', 'way', 'extras', 'taste'];
const TAB = { who: WhoTab, stay: StayTab, way: WayTab, extras: ExtrasTab, taste: TasteTab };
const PRICED = ['group_size', 'children', 'babies', 'stay_tier', 'lifestyle', 'transport_mode', 'extras'];
const NOTHING = Object.freeze({ id: null, patch: {}, touched: new Set(), name: null });
const whole = (n) => formatMoney(n, { precision: 'whole' });

/** The priced choices as they were, to go back to without a style. */
const pricedNow = (choices) => Object.fromEntries(PRICED.filter((k) => choices?.[k] !== undefined).map((k) => [k, choices[k]]));

/**
 * The style sheet (K1, Explore's final round, lane S; owner notes 97 to 100,
 * the approved comp's .x-sheet.p): one place where a travel style is seen,
 * switched, changed, made, copied and deleted, over whatever asked for it.
 *
 * It edits the style in use through the store the Style Studio and Account
 * use (hooks/useTravelStyles.js), under that store's rules: what moves a
 * price goes to the app's choices at the tap and holds the style, so every
 * figure behind follows and "Aangepast" offers Bewaar, Als nieuwe and
 * Herstel. The answers no price shows are the style's own; what was touched
 * is written when the sheet closes (sheetDraft.js).
 *
 * Opened on a place (`at.dest`) it shows that place's own day on top, its
 * bed and its table, every option at that place's price, and the receipt
 * one tap further. It computes no price itself (placeDay.js).
 */
export function StylePane({ at }) {
  const { t } = useI18n();
  const app = useSettings();
  const ts = app?.travelStyles;
  const ctx = useFirstRun();
  const choices = ctx?.choices;
  const setChoices = ctx?.setChoices;
  const uid = useId();

  const base = baseOf(ts);
  const baseId = base?.id || '';
  const list = ts?.list || [];
  const full = list.length >= MAX_STYLES;

  const [tab, setTab] = useState(() => (TABS.includes(at.step) ? at.step : 'stay'));
  const [making, setMaking] = useState(at.make && !full);
  const [menu, setMenu] = useState('');            // '' | 'menu' | 'delete'
  const [groupOpen, setGroupOpen] = useState(false);
  const withGroups = useHasGroups();
  const place = usePlaceDay(making ? null : at.dest);
  const receiptOpen = Boolean(usePriceSheet());
  const placeCost = place?.cost || null;
  const model = app?.model || null;
  // The receipt over the sheet follows a change made in it, as a card's does.
  useEffect(() => { if (receiptOpen && placeCost) refreshPriceSheet(at.dest?.id || at.dest, { cost: placeCost, model }); }, [receiptOpen, placeCost, model, at.dest]);

  // The answers of this visit no price shows, on top of the style in use.
  // They belong to one style: another one in use drops them (they were
  // written into it on the way, `flush`).
  const [kept, setKept] = useState(NOTHING);
  const mine = kept.id === baseId ? kept : NOTHING;
  const [start] = useState(() => pricedNow(choices));
  const [startStyle] = useState(() => draftOf(null, choices));

  const live = useMemo(() => draftOf(base, choices), [base, choices]);
  const shown = useMemo(() => {
    const next = { ...live, ...mine.patch };
    const w = next.who;
    const same = base && w.adults === base.who.adults && w.kids === base.who.kids && w.babies === base.who.babies;
    return { ...next, who: { ...w, kind: same ? base.who.kind : kindOfCounts(w.adults, w.kids, w.babies) } };
  }, [live, mine, base]);
  const touchedRest = mine.touched.size > 0 && !sameAnswers({ ...(base || startStyle), ...mine.patch }, base || startStyle);
  const changed = base ? isAdapted(base, choices) || touchedRest : !sameAnswers(shown, startStyle);

  const names = list.map((s) => styleName(t, s));
  const ownName = base ? styleName(t, base) : '';
  const typed = mine.name;
  const title = typed != null ? typed.trim() || (base?.nameKey ? t(base.nameKey) : t('styles.mine')) : base ? ownName : t(isDefault(choices) ? 'xst.default' : 'xst.own');

  const keepRest = (key, patch) => setKept((k) => {
    const now = k.id === baseId ? k : { ...NOTHING, id: baseId };
    return { ...now, patch: { ...now.patch, ...patch }, touched: new Set([...now.touched, key]) };
  });
  const price = (next) => {
    ts.hold();
    setChoices((prev) => ({ ...prev, ...pricedOf(next) }));
  };
  const set = (key, next) => {
    setMenu('');
    if (key === 'priced') { price(next); return; }
    if (key === 'way') {
      keepRest('way', { ways: next.ways });
      if (next.way !== shown.way) price(next);
      return;
    }
    if (key === 'priority') keepRest('priority', { priority: next.priority, tradeoffs: next.tradeoffs });
    else if (key === 'explore') keepRest('explore', { explore: next.explore });
    else keepRest('days', { days: next.days });
  };
  const onName = (name) => setKept((k) => ({ ...(k.id === baseId ? k : { ...NOTHING, id: baseId }), name }));

  /** Writes what this visit answered and no price shows (and the name). */
  const flush = () => {
    if (!base) return;
    const name = typed != null ? typed.trim() : null;
    const rest = restToStore(base, shown, mine.touched);
    if (rest) {
      ts.commit(base.id, { ...rest, name: name ?? base.name });
      setChoices((prev) => afterChoicesChange(prev));
    } else if (name != null && name !== base.name) {
      ts.update(base.id, { name });
    }
    setKept(NOTHING);
  };
  const asNamed = (style) => ({ ...style, name: typed != null ? typed.trim() : base ? base.name : '' });

  const save = () => {
    setMenu('');
    if (base) { ts.keep(); ts.commit(base.id, asNamed(shown)); } else ts.createFrom({ ...asNamed(shown), id: '' });
    setKept(NOTHING);
  };
  const saveNew = () => {
    setMenu('');
    ts.createFrom({ ...shown, id: '', name: freeName(title, names) });
    setKept(NOTHING);
  };
  const undo = () => {
    setMenu('');
    setKept(NOTHING);
    if (!base) {
      setChoices((prev) => { const next = { ...prev }; for (const k of PRICED) delete next[k]; return { ...next, ...start }; });
    } else if (ts.heldFor === base.id) ts.holdStyle(base.id);
    else ts.revert();
  };
  const use = (id) => {
    setMenu('');
    if (id === baseId) return;
    flush();
    ts.switchTo(id);
  };
  const make = (kind) => {
    flush();
    const d = draftFromTemplate(kind);
    const plain = t(d.nameKey);
    const name = freeName(plain, names);
    ts.createFrom(name === plain ? d : { ...d, name });
    setMaking(false);
    setTab('stay');
    bodyRef.current?.scrollTo?.(0, 0);
  };
  const copy = () => {
    ts.createFrom({ ...shown, id: '', name: freeName(t('studio.copyOf', { name: title }), names) });
    setKept(NOTHING);
    setMenu('');
  };
  const drop = () => {
    const forTrip = ts.heldFor === base.id;
    ts.remove(base.id);
    if (forTrip) ts.revert();
    setKept(NOTHING);
    setMenu('');
  };
  const nameRef = useRef(null);
  const rename = () => {
    setMenu('');
    setTab('who');
    requestAnimationFrame(() => { nameRef.current?.focus({ preventScroll: true }); nameRef.current?.select(); });
  };

  // ---- Coming, going, and what stands behind ----
  const panelRef = useRef(null);
  const bodyRef = useRef(null);
  const finish = useRef(() => {});
  const finished = useRef(false);
  finish.current = () => {
    finished.current = true;
    if (base) flush();
    // Nothing in use yet: what was set here becomes a style, so it holds.
    else if (changed && !full) ts.createFrom({ ...asNamed(shown), id: '' });
  };
  const exit = useDialogExit(closeStyleSheet, '--dur-3');
  const close = useCallback(() => { finish.current(); exit.close(); }, [exit]);
  // Escape goes one step back: the question under the covers, a new style's
  // own page, then the sheet.
  const escape = () => {
    if (menu) setMenu('');
    else if (making && !at.make) setMaking(false);
    else close();
  };
  useFocusTrap(panelRef, escape, { initialFocusRef: panelRef, afterPaint: true, skipEscapeWhen: () => receiptOpen || groupOpen });
  useEffect(() => {
    finished.current = false;
    // The browser's Back closes the sheet with the page it stood over.
    window.addEventListener('popstate', closeStyleSheet);
    return () => {
      window.removeEventListener('popstate', closeStyleSheet);
      // Closed from outside (Back, the receipt's Plan): the answers hold too.
      if (!finished.current) finish.current();
    };
  }, []);
  useEffect(() => {
    const { style } = document.documentElement;
    const was = style.overflow;
    style.overflow = 'hidden';
    return () => { style.overflow = was; };
  }, []);
  // A door used while the sheet is open moves it there.
  const lastN = useRef(at.n);
  useEffect(() => {
    if (lastN.current === at.n) return;
    lastN.current = at.n;
    if (TABS.includes(at.step)) setTab(at.step);
    setMaking(at.make && !full);
  }, [at, full]);

  // The head pulls the sheet down, as every sheet in the app.
  const pull = useRef(null);
  const onDown = (e) => {
    if (e.pointerType === 'mouse' || e.target.closest('button')) return;
    pull.current = { id: e.pointerId, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    if (pull.current?.id !== e.pointerId || !panelRef.current) return;
    panelRef.current.style.transition = 'none';
    panelRef.current.style.transform = `translateY(${Math.max(0, e.clientY - pull.current.y)}px)`;
  };
  const onUp = (e) => {
    if (pull.current?.id !== e.pointerId) return;
    const dy = e.clientY - pull.current.y;
    pull.current = null;
    if (panelRef.current) { panelRef.current.style.transition = ''; panelRef.current.style.transform = ''; }
    if (dy > 110) close();
  };

  if (!ts || !choices) return null;

  const Tab = TAB[tab];
  const face = faceOf(shown);
  const heading = making ? t('xst.new') : place ? place.name : t('xst.yours');
  const receipt = (e) => openPriceSheet({
    place: { id: place.id, name: place.name, city: place.name, iso2: place.dest.iso2, country: place.dest.country },
    cost: place.cost, model, anchor: e.currentTarget,
  });

  return createPortal(
    <div className={`xs2-dim${exit.leaving ? ' is-leaving' : ''}`} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }}>
      <div ref={panelRef} className="xs2-sheet" role="dialog" aria-modal="true" aria-labelledby={`${uid}-t`} tabIndex={-1} inert={groupOpen ? '' : undefined}>
        <div className="xs2-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <h2 className="xs2-title" id={`${uid}-t`}>{heading}</h2>
          <Pressable className="xs2-x" haptic="tick" aria-label={t('studio.close')} onClick={close}><Ico k="close" size={20} w={2.4} /></Pressable>
        </div>
        {place && !making && <PlaceTop t={t} place={place} shown={shown} onReceipt={receipt} />}
        <div className="xs2-body" ref={bodyRef}>
          {making ? (
            <div>
              <h3 className="xs2-make-h">{t('studio.whoHead')}</h3>
              <div className="xs2-make">
                {WHO_KINDS.map((k, i) => (
                  <Pressable key={k} className={`xs-${k}`} style={{ '--i': i }} haptic="confirm" onClick={() => make(k)}>
                    <b>{t(`pf.who.${k}`)}</b><img src={whoClay(k)} alt="" draggable="false" />
                  </Pressable>
                ))}
              </div>
            </div>
          ) : (
            <>
              <Covers
                t={t} list={list} baseId={baseId} face={face} title={title} menu={menu} full={full}
                onUse={use} onMenu={() => setMenu((m) => (m ? '' : 'menu'))} onMake={() => { setMenu(''); setMaking(true); bodyRef.current?.scrollTo?.(0, 0); }}
                groups={withGroups ? <Suspense fallback={null}><GroupStyleCovers onOpenChange={setGroupOpen} onLeave={close} /></Suspense> : null}
              />
              {menu === 'delete' && (
                <div className="xs2-bar" role="alertdialog" aria-label={t('studio.deleteAsk', { name: title })}>
                  <span>{t('studio.deleteAsk', { name: title })}</span>
                  <Pressable onClick={() => setMenu('')}>{t('studio.deleteNo')}</Pressable>
                  <Pressable className="is-main" haptic="warn" onClick={drop}>{t('studio.deleteYes')}</Pressable>
                </div>
              )}
              {menu === 'menu' && (
                <div className="xs2-bar" role="group" aria-label={t('studio.more', { name: title })}>
                  <Pressable haptic="tick" onClick={rename}><Ico k="edit" size={16} w={2.2} />{t('studio.nameShort')}</Pressable>
                  <Pressable haptic="confirm" disabled={full} onClick={copy}><Ico k="copy" size={16} w={2.2} />{t('studio.duplicate')}</Pressable>
                  <Pressable haptic="tick" onClick={() => setMenu('delete')}><Ico k="bin" size={16} w={2.2} />{t('studio.delete')}</Pressable>
                </div>
              )}
              {!menu && changed && (
                <div className="xs2-bar">
                  <span role="status">{t('xst.changed')}</span>
                  {base && !full && <Pressable haptic="confirm" onClick={saveNew}>{t('xst.asNew')}</Pressable>}
                  {(base || !full) && <Pressable className="is-main" haptic="confirm" onClick={save}>{t('studio.saveShort')}</Pressable>}
                </div>
              )}
              <Tabs t={t} tab={tab} uid={uid} onTab={(k) => {
                setTab(k);
                const b = bodyRef.current;
                const top = b?.querySelector('.xs2-pane')?.offsetTop - 70;
                if (b && b.scrollTop > top) b.scrollTop = top;
              }} />
              <div className="xs2-pane" role="tabpanel" id={`${uid}-pane`} aria-labelledby={`${uid}-tab-${tab}`} key={`${tab}-${baseId}`}>
                <Tab draft={shown} set={set} prices={place} stayTiers={offeredStayTiers(ctx?.data?.meta)}
                  name={typed ?? base?.name ?? ''} onName={onName} nameRef={nameRef} namePlaceholder={base?.nameKey ? t(base.nameKey) : t('styles.mine')} />
              </div>
            </>
          )}
        </div>
        {!making && (
          <div className={`xs2-foot${changed ? ' has' : ''}`}>
            <Pressable className="xs2-undo" haptic="tick" tabIndex={changed ? 0 : -1} onClick={undo}>{t('xst.undo')}</Pressable>
            <Pressable className="xs2-go" haptic="confirm" onClick={close}>{t('xst.done')}</Pressable>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** The styles as covers, the one in use ringed, its dots, a new one last. */
function Covers({ t, list, baseId, face, title, menu, full, onUse, onMenu, onMake, groups }) {
  const ref = useRef(null);
  const first = useRef(true);
  // The one in use stands in view: at once on opening, gliding on a switch.
  useLayoutEffect(() => {
    const row = ref.current;
    const on = row?.querySelector('.xs2-cover.is-on');
    const soft = !first.current && !prefersReducedMotion();
    first.current = false;
    if (on) row.scrollTo({ left: on.offsetLeft - 20, behavior: soft ? 'smooth' : 'auto' });
  }, [baseId]);
  const cover = (key, kind, name, on, pick) => (
    <div key={key} className={`xs2-cover xs-${kind}${on ? ' is-on' : ''}`}>
      <Pressable className="xs2-cover-btn" role="radio" aria-checked={on} aria-label={name} haptic={on ? null : 'confirm'} onClick={pick}>
        <b className="xs2-cover-name">{name}</b>
        <img key={kind} className="xs2-fig" src={whoClay(kind)} alt="" draggable="false" />
      </Pressable>
      {on && baseId && (
        <Pressable className="xs2-dots" haptic="tick" aria-expanded={Boolean(menu)} aria-label={t('studio.more', { name })} onClick={onMenu}><Ico k="dots" size={22} w={3.6} /></Pressable>
      )}
    </div>
  );
  return (
    <div className="xs2-covers" ref={ref}>
      <Radios label={t('xst.yours')} className="xs2-covers-in">
        {!baseId && cover('now', face, title, true, undefined)}
        {list.map((s) => (s.id === baseId ? cover(s.id, face, title, true, undefined) : cover(s.id, faceOf(s), styleName(t, s), false, () => onUse(s.id))))}
      </Radios>
      {groups}
      {!full && (
        <Pressable className="xs2-new" haptic="tick" onClick={onMake}><i aria-hidden="true"><Ico k="plus" size={24} w={2.8} /></i>{t('studio.newShort')}</Pressable>
      )}
    </div>
  );
}

function Tabs({ t, tab, uid, onTab }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const on = ref.current?.querySelector('[aria-selected="true"]');
    if (on) ref.current.scrollLeft = on.offsetLeft - 90;
  }, [tab]);
  const onKeys = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    onTab(next);
    requestAnimationFrame(() => ref.current?.querySelector('[aria-selected="true"]')?.focus());
  };
  return (
    <div className="xs2-tabs" role="tablist" aria-label={t('xst.yours')} ref={ref} onKeyDown={onKeys}>
      {TABS.map((k) => (
        <Pressable key={k} role="tab" id={`${uid}-tab-${k}`} aria-selected={k === tab} aria-controls={`${uid}-pane`} tabIndex={k === tab ? 0 : -1} haptic="tick" onClick={() => onTab(k)}>
          {t(`studio.w.${k}`)}
        </Pressable>
      ))}
    </div>
  );
}

/** A figure that rolls to its new value; a screen reader hears the value. */
function Rolling({ value }) {
  const now = useRoll(value);
  if (value == null) return <NotYet />;
  return <><span aria-hidden="true">{whole(now)}</span><span className="sr-only">{whole(value)}</span></>;
}

/** The place's own day: the figure, its parts, the receipt a tap further. */
function PlaceTop({ t, place, shown, onReceipt }) {
  const { day, cost } = place;
  const stay = bedTier(cost, shown.stay);
  const [key, args] = day.basis;
  const bed = bedLine(t, stay);
  return (
    <div className="xs2-top">
      <p className="xs2-big">
        <b><Rolling value={day.total == null ? null : Math.round(day.total)} /></b>
        {day.total != null && <span>{t(key, args)}</span>}
        <Pressable className="xs2-parts" haptic="tick" aria-haspopup="dialog" onClick={onReceipt}><Ico k="receipt" size={20} w={2.1} /><span>{t('studio.parts')}</span></Pressable>
      </p>
      <ul className="xs2-two">
        <li><img key={bedClay(stay)} src={bedClay(stay)} alt="" /><b><Rolling value={day.bedEur} /></b><span>{bedIsEstimate(cost) ? t(`${bedWord(cost)}Sub`, { bed }) : bed}</span></li>
        <li><img key={eatClay(shown.lifestyle)} src={eatClay(shown.lifestyle)} alt="" /><b><Rolling value={day.foodEur} /></b><span>{eatWord(t, shown.lifestyle)}</span></li>
        {day.more.map((x) => (
          <li key={x.key}>
            <img src={clay(x.key === 'way' ? x.mode || 'map' : x.key === 'souvenirs' ? 'gift' : 'pack') || clay('map')} alt="" />
            <b><Rolling value={x.eur} /></b>
            <span>{x.key === 'way' ? t('studio.wayThere') : t(`price.item.${x.key}`)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

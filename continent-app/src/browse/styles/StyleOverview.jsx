import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton, Segmented } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CopyIcon, PencilIcon, TrashIcon } from '../../components/Icons.jsx';
import { MAX_STYLES } from '../../lib/travelStyles.js';
import { scrollBehavior } from '../../lib/motion.js';
import { StyleCards } from './StyleCards.jsx';
import { GroupStyleCards } from './GroupStyleCards.jsx';
import { StyleCover, StyleFan } from './StyleCover.jsx';
import { styleName } from './styleBits.jsx';
import { subscribeTripStyleDoor, tripStyleDoor } from '../../planner/flow/tripStyleDoor.js';
import '../../styles/95-friends-r5-styles.css';

/**
 * The Reisstijlen page (G12; K1 round 4, decision-b.md sections 1 and 7,
 * comp v8): your styles as big cover cards (tap to switch), each card's
 * "..." menu as a sheet, the hold on the card in use, and "+ Nieuw" in the
 * bar. With no styles: the fan, the two "how it works" slides and one
 * button (note 64). With styles the page explains nothing more: the cards
 * say it (comp v9, note 65).
 *
 * K1 round 5 (comp v13 K, owner notes 66 and 67n, 67o): no price on the
 * cards and no "per dag, per persoon" (the figure arrives once, at the end
 * of the wizard); "Jouw smaak" left the page (its Yes and No live on in
 * Account, Jouw reizen); "Van jou" and "Van je groepen" under the title, so
 * a group's style stands in the same flow (GroupStyleCards).
 */
export function StyleOverview({ ts, destinations = null, fresh, escRef, onClose, onCreate, onEdit }) {
  const { t } = useI18n();
  const [menuFor, setMenuFor] = React.useState('');
  const [confirmFor, setConfirmFor] = React.useState('');
  const [whose, setWhose] = React.useState('mine');
  // The group's style page over this one: the page behind is inert.
  const [groupOpen, setGroupOpen] = React.useState(false);
  // K1 (reel tabs v2): opened from a Plan question, a pick is for that trip
  // (held, with Keep and Undo), not a switch of the app's style.
  const door = React.useSyncExternalStore(subscribeTripStyleDoor, tripStyleDoor);
  const list = ts.list;
  const full = list.length >= MAX_STYLES;
  const changed = Boolean(ts.active && (ts.changed || ts.held));
  const menuStyle = list.find((s) => s.id === menuFor) || null;

  // After a control goes away under the finger (Delete, Keep, Undo) focus
  // lands on what is there next, never on the page behind: a card by its
  // id, else the New pill, else the empty page's button.
  const bodyRef = React.useRef(null);
  const focusAfter = (id) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const root = bodyRef.current;
    if (!root) return;
    const el = (id && root.querySelector(`[data-sid="${id}"]`)) || root.querySelector('.stp-new') || root.querySelector('.stp-make');
    el?.focus();
  }));

  // Escape closes the delete question, then the menu, and keeps the page;
  // focus goes back to the More button that opened it.
  const moreRefs = React.useRef(new Map());
  const closeMenu = React.useCallback(() => {
    const id = menuFor;
    setMenuFor('');
    setConfirmFor('');
    requestAnimationFrame(() => moreRefs.current.get(id)?.focus());
  }, [menuFor]);
  React.useEffect(() => {
    escRef.current = () => {
      if (confirmFor) { setConfirmFor(''); return true; }
      if (menuFor) { closeMenu(); return true; }
      return false;
    };
    return () => { escRef.current = null; };
  }, [escRef, menuFor, confirmFor, closeMenu]);

  const more = (s) => (
    <IconButton
      ref={(el) => { if (el) moreRefs.current.set(s.id, el); else moreRefs.current.delete(s.id); }}
      className="stp-more"
      label={t('studio.more', { name: styleName(t, s) })}
      aria-haspopup="dialog"
      aria-expanded={menuFor === s.id}
      onClick={() => { setConfirmFor(''); setMenuFor(s.id); }}
    >
      <HouseIcon.more size={22} />
    </IconButton>
  );

  const below = (s) => (changed && s.id === ts.activeId ? (
    <div className="stp-held">
      <p className="stp-held-text"><PencilIcon size={20} />{t('studio.heldTitle')}</p>
      <span className="stp-held-acts">
        <Button variant="primary" aria-label={t('studio.heldKeepAria', { name: styleName(t, s) })} haptic="confirm"
          onClick={() => { ts.keep(); focusAfter(s.id); }}>{t('studio.heldKeep')}</Button>
        <Button variant="secondary" aria-label={t('studio.heldUndoAria', { name: styleName(t, s) })}
          onClick={() => { ts.revert(); focusAfter(s.id); }}>{t('studio.heldUndo')}</Button>
      </span>
    </div>
  ) : null);

  const sheetOpen = Boolean(menuStyle);
  const empty = list.length === 0;
  const mine = whose === 'mine';
  return (
    <div className={`stp-ov${empty && mine ? ' is-empty' : ''}`}>
      <div className="stp-ov-body" ref={bodyRef} inert={sheetOpen || groupOpen ? '' : undefined}>
        <header className="stp-pbar">
          <IconButton className="stp-disc" label={t('studio.back')} onClick={onClose}>
            <HouseIcon.back size={22} />
          </IconButton>
          {!empty && !full && (
            <Button variant="primary" className="stp-new" iconStart={<HouseIcon.plus size={20} />} onClick={onCreate}>
              {t('studio.newShort')}
            </Button>
          )}
        </header>
        <h1 className="stp-ptitle s5-ptitle" id="sst-title">{t('studio.pageTitle')}</h1>
        <Segmented
          label={t('s5.whose')}
          block
          className="s5-seg"
          value={whose}
          onChange={setWhose}
          options={[{ value: 'mine', label: t('s5.mine') }, { value: 'groups', label: t('s5.groups') }]}
        />

        {!mine ? (
          <GroupStyleCards destinations={destinations} onLeave={onClose} onOpenChange={setGroupOpen} />
        ) : empty ? (
          <div className="stp-empty">
            <StyleFan />
            <HowSlides t={t} />
            <div className="stp-empty-go">
              <Button variant="primary" className="stp-make" block iconStart={<HouseIcon.plus size={20} />} onClick={onCreate}>
                {t('studio.makeYours')}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <StyleCards
              list={list}
              activeId={door ? door.styleId || '' : ts.activeId}
              onPick={(id) => { setMenuFor(''); if (door) door.pick(id); else ts.switchTo(id); }}
              label={t('studio.pageTitle')}
              aside={more}
              below={below}
              fresh={fresh}
            />
            {!ts.activeId && <p className="stp-note">{t('studio.noneActive')}</p>}
            {full && <p className="stp-note">{t('studio.max')}</p>}
          </>
        )}
      </div>

      {menuStyle && (
        <PageSheet labelledBy="stp-menu-title" onClose={closeMenu}>
          <div className="stp-sheet-head">
            <span className="stp-sheet-thumb" aria-hidden="true"><StyleCover tone={menuStyle.tone} /></span>
            <h2 className="stp-sheet-title" id="stp-menu-title">{styleName(t, menuStyle)}</h2>
            <IconButton className="stp-disc" label={t('studio.close')} onClick={closeMenu}>
              <HouseIcon.close size={20} />
            </IconButton>
          </div>
          {confirmFor === menuStyle.id ? (
            <DeleteAsk
              t={t}
              name={styleName(t, menuStyle)}
              onKeep={() => setConfirmFor('')}
              onDelete={() => {
                const i = list.findIndex((x) => x.id === menuStyle.id);
                const next = list[i + 1] || list[i - 1];
                ts.remove(menuStyle.id); setMenuFor(''); setConfirmFor('');
                focusAfter(next?.id);
              }}
            />
          ) : (
            <MenuRows
              t={t}
              canCopy={!full}
              onEdit={() => { const id = menuStyle.id; setMenuFor(''); onEdit(id); }}
              onCopy={() => {
                ts.duplicate(menuStyle.id, t('studio.copyOf', { name: styleName(t, menuStyle) }).slice(0, 40));
                closeMenu();
              }}
              onAskDelete={() => setConfirmFor(menuStyle.id)}
            />
          )}
        </PageSheet>
      )}

    </div>
  );
}

/** A small sheet from the bottom of the page (the card menu):
 *  the page behind is inert while it is open; Escape goes through the
 *  page's one Escape (escRef). */
function PageSheet({ labelledBy, onClose, children }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const id = requestAnimationFrame(() => ref.current?.querySelector('.stp-sheet-row, .stp-ask-keep, .stp-disc')?.focus());
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className="stp-sheet-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className="stp-sheet" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}

/** The card menu: Bewerken, Dupliceren (while there is room), Verwijderen. */
function MenuRows({ t, canCopy, onEdit, onCopy, onAskDelete }) {
  const rows = [
    { key: 'edit', Icon: PencilIcon, label: t('studio.edit'), on: onEdit },
    canCopy && { key: 'copy', Icon: CopyIcon, label: t('studio.duplicate'), on: onCopy },
    { key: 'delete', Icon: TrashIcon, label: t('studio.delete'), on: onAskDelete },
  ].filter(Boolean);
  return (
    <ul className="stp-sheet-rows">
      {rows.map(({ key, Icon, label, on }) => (
        <li key={key}>
          <Pressable className={`stp-sheet-row is-${key}`} onClick={on}>
            <span className="stp-sheet-ic" aria-hidden="true"><Icon size={20} /></span>
            {label}
          </Pressable>
        </li>
      ))}
    </ul>
  );
}

/** Delete asks in place, the safe answer first and focused. */
function DeleteAsk({ t, name, onKeep, onDelete }) {
  const keep = React.useRef(null);
  React.useEffect(() => { keep.current?.focus(); }, []);
  return (
    <div className="stp-ask" role="group" aria-labelledby="stp-ask-q">
      <p className="stp-ask-q" id="stp-ask-q">{t('studio.deleteAsk', { name })}</p>
      <span className="stp-btns">
        <Button ref={keep} variant="secondary" className="stp-ask-keep" onClick={onKeep}>{t('studio.deleteNo')}</Button>
        <Button variant="danger" iconStart={<TrashIcon size={18} />} onClick={onDelete} haptic="warn">{t('studio.deleteYes')}</Button>
      </span>
    </div>
  );
}

const SLIDES = [
  { key: 'stay', Icon: HouseIcon.bed, head: 'studio.whyStayHead', text: 'studio.whyStay' },
  { key: 'explore', Icon: HouseIcon.signpost, head: 'studio.whyExploreHead', text: 'studio.whyExplore' },
];

/**
 * The two "how it works" slides (note 64): "Hoe je verblijft" and "Hoe je
 * ontdekt" with the banner's full texts, under a swipe (scroll snap) and a
 * pager whose dots are 44 px targets, on the empty page only. From 769 px
 * both stand side by side and the pager goes.
 */
function HowSlides({ t }) {
  const trackRef = React.useRef(null);
  const [at, setAt] = React.useState(0);
  const onScroll = () => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    setAt(Math.max(0, Math.min(SLIDES.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  };
  const to = (i) => {
    const el = trackRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: scrollBehavior() });
    setAt(i);
  };
  return (
    <div className="stp-slides" role="region" aria-roledescription="carousel" aria-label={t('studio.howItWorks')}>
      <div className="stp-slides-track" ref={trackRef} onScroll={onScroll} tabIndex={0} role="group" aria-label={t('studio.howItWorks')}>
        {SLIDES.map(({ key, Icon, head, text }, i) => (
          <div key={key} className="stp-slide" role="group" aria-roledescription="slide"
            aria-label={t('studio.slideGo', { n: i + 1, total: SLIDES.length })}>
            <span className="stp-slide-ic" aria-hidden="true"><Icon size={22} /></span>
            <h2 className="stp-slide-head">{t(head)}</h2>
            <p className="stp-slide-text">{t(text)}</p>
          </div>
        ))}
      </div>
      <div className="stp-pager">
        {SLIDES.map(({ key }, i) => (
          <Pressable key={key} className={`stp-dot${i === at ? ' is-on' : ''}`} aria-current={i === at ? 'true' : undefined}
            aria-label={t('studio.slideGo', { n: i + 1, total: SLIDES.length })} onClick={() => to(i)}>
            <i aria-hidden="true" />
          </Pressable>
        ))}
      </div>
    </div>
  );
}

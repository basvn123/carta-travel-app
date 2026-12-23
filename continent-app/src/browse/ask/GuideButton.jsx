import React from 'react';
import { createPortal } from 'react-dom';
import { Guide } from '../../components/ui/Guide.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { warmAskChat } from './AskChatButton.jsx';
import { hideAskChat, openAskChat, useAskChat } from './askChatStore.js';
import { setAskDoors, useAskContext } from './askContext.js';
import { sayFor } from './askPrompts.js';
import '../../styles/99-explore-c.css';

/**
 * The guide, bottom right on Explore and on every page about somewhere (K1,
 * Explore's final round, owner notes 94 to 98): one press opens the chat out
 * of it. After a moment it leans over and says one question that fits what is
 * on screen, once a visit for each kind and page, and is quiet again as soon
 * as the traveller scrolls on.
 *
 *   place   which place of the app shows (shell/): the guide stands on
 *           'explore' and over any page that says what it is about
 *           (askContext.js useAskSubject)
 *   doors   the app's own openers the chat needs, handed on once
 *           { feature, leave, section, toggleFav, isFavorite, favorites }
 *
 * Mounted once, by shell/AppOverlays.jsx. It keeps clear of the dock, a
 * page's foot, the map's sheet and the messages above the dock, and is away
 * under a full photo, an open chat, a dialog and the keyboard.
 */
const WAIT_MS = 1500;
const SAID_MS = 6500;
const MOVED = 60;
const GAP = 12;
/** What was said this visit: a question asked twice is a nag. */
const said = new Set();

/** The one bubble: silent, then its question, then silent again. */
function useSaying(at, on) {
  const [saying, setSaying] = React.useState(false);
  React.useEffect(() => {
    setSaying(false);
    if (!on || said.has(at)) return undefined;
    let off = 0;
    const hush = () => { clearTimeout(off); setSaying(false); };
    const id = setTimeout(() => {
      said.add(at);
      setSaying(true);
      warmAskChat();
      off = setTimeout(hush, SAID_MS);
    }, WAIT_MS);
    // Any list on the screen that moves on: the page's own scroller included.
    const from = new Map();
    const onScroll = (e) => {
      const el = e.target === document ? document.scrollingElement : e.target;
      if (!(el instanceof Element)) return;
      if (!from.has(el)) from.set(el, el.scrollTop);
      else if (Math.abs(el.scrollTop - from.get(el)) > MOVED) { clearTimeout(id); hush(); }
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => { clearTimeout(id); clearTimeout(off); document.removeEventListener('scroll', onScroll, { capture: true }); };
  }, [at, on]);
  return saying;
}

/** The messages above the dock are centred and wide on a phone: the guide
 *  stands over them while they show. */
function useLift(ref, on) {
  const [lift, setLift] = React.useState(0);
  const now = React.useRef(0);
  now.current = lift;
  React.useEffect(() => {
    if (!on) { setLift(0); return undefined; }
    const slot = document.querySelector('.bottom-slot');
    if (!slot) return undefined;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const me = ref.current?.querySelector('.xc-gd')?.getBoundingClientRect();
        const box = slot.getBoundingClientRect();
        if (!me) return;
        const css = getComputedStyle(ref.current);
        const foot = window.innerHeight - parseFloat(css.getPropertyValue('--xc-b')) || me.bottom + now.current;
        const meets = box.height > 0 && box.right > me.left - GAP && box.bottom > foot - me.height;
        setLift(meets ? Math.max(0, Math.round(foot - box.top + GAP)) : 0);
      });
    };
    measure();
    const size = new ResizeObserver(measure);
    size.observe(slot);
    const kids = new MutationObserver(measure);
    kids.observe(slot, { childList: true, subtree: true });
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(frame); size.disconnect(); kids.disconnect(); window.removeEventListener('resize', measure); };
  }, [ref, on]);
  return lift;
}

export function GuideButton({ place, doors = null }) {
  const { t } = useI18n();
  const { open } = useAskChat();
  const scene = useAskContext();
  const { subject, kind, map, lifted, photo } = scene;
  const ref = React.useRef(null);
  const button = React.useRef(null);
  React.useEffect(() => { if (doors) setAskDoors(doors); }, [doors]);

  const here = place === 'explore' || !!subject;
  const away = open || photo;
  // Another place of the app: a chat standing beside Explore goes with it.
  const was = React.useRef(here);
  React.useEffect(() => {
    if (was.current && !here) hideAskChat();
    was.current = here;
  }, [here]);

  const at = subject ? `${subject.kind}:${subject.id}` : kind;
  // A link straight to a page: until that page is there, the front's question is not the one to ask.
  const coming = !subject && /^#(dest|trail|beach|lake|mountain|cycle|country|region)=/.test(window.location.hash);
  const saying = useSaying(at, here && !away && !coming);
  const lift = useLift(ref, here && !subject);
  if (!here) return null;
  const q = sayFor({ subject, kind }, t);
  const cls = ['xc-gb', subject ? 'is-page' : map && 'is-map', !subject && map && lifted && 'is-lifted', away && 'is-off', saying && 'is-saying'].filter(Boolean).join(' ');
  return createPortal(
    <div ref={ref} className={cls} style={lift ? { '--xc-lift': `${lift}px` } : undefined} inert={away ? '' : undefined} onClick={(e) => e.stopPropagation()}>
      <Pressable className="xc-nu" haptic="tick" tabIndex={saying ? 0 : -1} aria-hidden={!saying || undefined}
        onClick={() => openAskChat(button.current, { text: q })}>{q}</Pressable>
      <Pressable ref={button} className="xc-gd" haptic="confirm" aria-haspopup="dialog" aria-expanded={open} aria-label={t('askChat.open')}
        onPointerDown={warmAskChat} onFocus={warmAskChat} onClick={(e) => openAskChat(e.currentTarget)}><Guide /></Pressable>
    </div>, document.body);
}

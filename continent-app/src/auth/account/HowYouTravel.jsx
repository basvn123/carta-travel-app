import React, { useRef, useState } from 'react';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { CHOICE_IDS, ChoiceSheet, useChoiceValue } from './choices/index.js';

/** One choice as a picture with what is set now; a tap opens it. */
function Tile({ id, onOpen }) {
  const v = useChoiceValue(id);
  return (
    <Pressable
      className={`ap-tile${v.light ? ' is-light' : ''}`}
      style={{ '--c': v.ground }}
      data-choice={id}
      haptic="tick"
      aria-haspopup="dialog"
      onClick={(e) => onOpen(id, e.currentTarget)}
    >
      <img src={v.picture} alt="" />
      {v.flag && <span className="ap-tile-flag" aria-hidden="true"><CountryFlag country={v.flag} /></span>}
      <span className="ap-tile-tx"><small>{v.name}</small><b>{v.label}</b></span>
    </Pressable>
  );
}

/**
 * "Zo reis je": the six choices behind every price and every page, from the
 * one store Explore and Plan read. It works signed out too.
 */
export function HowYouTravel() {
  const { t } = useI18n();
  const [open, setOpen] = useState(null);
  const tileRef = useRef(null);
  return (
    <section className="ap-how" aria-labelledby="ap-how-h">
      <h2 className="ap-h2" id="ap-how-h" tabIndex={-1} data-focus-quiet="">{t('acp.how')}</h2>
      <div className="ap-tiles">
        {CHOICE_IDS.map((id) => <Tile key={id} id={id} onOpen={(k, el) => { tileRef.current = el; setOpen(k); }} />)}
      </div>
      {open && <ChoiceSheet id={open} open onClose={() => setOpen(null)} anchorRef={tileRef} />}
    </section>
  );
}

import React, { useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { StyleCover } from '../../browse/styles/StyleCover.jsx';
import { styleName } from '../../browse/styles/styleBits.jsx';
import { Face } from '../ui/Face.jsx';
import { okCircleStyle } from './circlePlans.js';
// The cover's own look (.scv) lives with the style pages.
import '../../styles/79-style-page.css';

/**
 * "Stijl van de groep" on the group's page (K1, Friends round 5, comp v13 B2;
 * owner note 67 n: "dit is de stijl van de groep", clearly, in Vrienden). The
 * group style of round 4 (086, GroupStylePage), now where everyone sees it:
 *
 *   a style      its cover and name, "Gekozen door <naam>", the faces that
 *                agreed, "<k> van <n> akkoord" and Akkoord (okCircleStyle at
 *                the style's rev, the page's own call) or "Je bent akkoord"
 *   no style     the owner: "Kies een stijl"; a member: "<naam> kiest nog
 *                een reisstijl". Both open the group style page.
 *
 * The cover opens the group style page (the owner picks or changes it
 * there). Hidden without 086. Klaar never waits on the Akkoord (note 64).
 *
 *   c, me, plan   the circle, you, useCirclePlan's state (style, styleRev, styleOks, reload)
 *   nameOf(id)    a person's first name ("jij" for you)
 *   onOpen()      opens GroupStylePage
 *   onNote(text)  the page's live line
 */
export function HubStyle({ c, me, plan, nameOf, onOpen, onNote }) {
  const { t } = useI18n();
  const [state, setState] = useState('');
  if (!plan?.has086) return null;
  const joined = c.members.filter((m) => m.status === 'joined');
  const owner = c.members.find((m) => m.userId === c.ownerId) || null;
  const isOwner = c.ownerId === me;
  const head = (
    <div className="f3-hub-lbl"><h2 id="f5-style-h">{t('f5h.styleHead')}</h2></div>
  );

  if (!plan.style) {
    return (
      <section className="f3-hub-sec f5-style" aria-labelledby="f5-style-h">
        {head}
        <Pressable className="f5-style-none" haptic="tick" aria-haspopup="dialog" onClick={onOpen}>
          <span className="f5-style-none-art" aria-hidden="true"><StyleCover kind="friends" /></span>
          <b>{isOwner ? t('f5h.pickStyle') : t('f4g.notYet', { name: owner ? nameOf(owner.userId) : '' })}</b>
          {isOwner && <HouseIcon.arrow size={20} className="f5-style-go" />}
        </Pressable>
      </section>
    );
  }

  const oks = plan.styleOks || {};
  // The owner chose it, so the owner agrees; the others by their own row (as GroupStylePage counts).
  const agreed = joined.filter((m) => m.userId === c.ownerId || oks[m.userId] === plan.styleRev);
  const iAgreed = agreed.some((m) => m.userId === me);
  const isMember = joined.some((m) => m.userId === me);
  const agree = async () => {
    if (state === 'working') return;
    setState('working');
    try {
      await okCircleStyle(c.id, plan.styleRev);
      await plan.reload();
      setState('');
      onNote?.(t('f4g.agreedNow'));
    } catch (err) {
      // The owner picked again meanwhile: read the new style, ask again.
      if (err?.code === 'stale') { await plan.reload(); setState(''); onNote?.(t('f4g.stale', { name: owner ? nameOf(owner.userId) : '' })); return; }
      setState('failed');
    }
  };
  return (
    <section className="f3-hub-sec f5-style" aria-labelledby="f5-style-h">
      {head}
      <div className="f5-style-card">
        <Pressable className="f5-style-art" haptic="tick" aria-haspopup="dialog" onClick={onOpen}>
          <StyleCover style={plan.style} tone={plan.style.tone || 'mist'} mark={false} />
          <span className="f5-style-name">{styleName(t, plan.style)}</span>
          {owner && (
            <span className="f5-style-by">
              <Face id={owner.userId} me={me} name={owner.name || owner.handle} emoji={owner.emoji} size="xs" />
              {t('f4g.chosenBy', { name: nameOf(owner.userId) })}
            </span>
          )}
        </Pressable>
        <div className="f5-style-oks">
          <span className="f5-style-faces" aria-hidden="true">
            {agreed.slice(0, 4).map((m) => <Face key={m.userId} id={m.userId} me={me} name={m.name || m.handle} emoji={m.emoji} size="xs" />)}
          </span>
          <b className="f5-style-n">{t('f4g.agreedCount', { n: agreed.length, m: joined.length })}</b>
          {isMember && !iAgreed && (
            <Pressable className="f5-style-ok" haptic="confirm" aria-busy={state === 'working' || undefined} onClick={agree}>
              <HouseIcon.check size={18} /><span>{t('f4g.agree')}</span>
            </Pressable>
          )}
          {iAgreed && !isOwner && <span className="f5-style-done"><HouseIcon.check size={18} />{t('f4g.agreed')}</span>}
        </div>
      </div>
      {state === 'failed' && <p className="fr-line-fail" role="alert">{t('fr.failLine')}</p>}
    </section>
  );
}

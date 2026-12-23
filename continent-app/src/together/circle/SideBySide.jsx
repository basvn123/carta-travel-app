import React, { useMemo } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { formatMoney } from '../../lib/money.js';
import { joinList } from '../../planner/finder/finderText.js';
import { compareCircleSays } from '../../planner/finder/compareWords.js';
import { ComparePostcard, CompareSay, sameItems, sentence } from '../../planner/finder/TripCompare.jsx';
// Compare's look lives with the finder; the circle opens it from Friends.
import '../../styles/87-trip-finder.css';

/**
 * "See them side by side" (K1, reel tabs v2, checkpoint E,
 * `friends-circle-3-side-by-side.png`; owner's YES, decision 1): the
 * circle's two leading places in the approved Compare of the Plan tab, its
 * postcards and its plain sentences (`ComparePostcard`, `CompareSay`,
 * `sentence`), said by `compareCircleSays` with Compare's own rules: what
 * each costs you all in is set side by side only when both are whole, a
 * part that is missing makes the total "so far", and a gap under two
 * percent is "about the same price". The tick is on the place that leads.
 * The pill goes back to the vote; nothing here votes or chooses.
 *
 *   places  [{ id, name, photo: { url, city, iso2 }, total, complete,
 *             flight, day, high, minutes, forN, againstN }], the two leaders
 *   month   the circle's month (1 to 12), or null
 */
export function SideBySide({ places, month, onClose }) {
  const { t, lang } = useI18n();
  const said = useMemo(() => compareCircleSays(places, { month }), [places, month]);
  const names = places.map((p) => p.name);
  const money = (v) => formatMoney(v, { locale: lang, precision: 'whole' });
  const sumText = said.sum.map(({ i, words }) => {
    const w = words.map((k) => t(`tf.cmp.w.${k}`));
    return t(w.length > 1 ? 'tf.cmp.sumTwo' : 'tf.cmp.sumOne', { name: names[i], a: w[0], b: w[1] });
  }).join(' ');
  const words = (s) => {
    if (s.key === 'flightDay') {
      return [
        s.flight && t('fr.cmpFlight', { name: names[s.flight.win], eur: money(s.flight.diff) }),
        s.day && t('fr.cmpDay', { name: names[s.day.win], eur: money(s.day.diff) }),
      ].filter(Boolean).join(' ');
    }
    if (s.key === 'votes') {
      return s.each.map((v, i) => (v.against
        ? t('fr.cmpForAgainst', { name: names[i], n: v.for, m: v.against })
        : t('fr.cmpFor', { name: names[i], n: v.for }))).join(' ');
    }
    return sentence(s, { t, lang, names }).text;
  };
  const same = sameItems(said.same, { t, lang });
  const npNames = (list) => joinList(list.map((i) => names[i]), lang);

  return (
    <SheetShell title={sumText || t('fr.sideBySide')} onClose={onClose} className="tff-cmp-sheet fr-sbs" labelId="fr-sbs-h"
      width={560} closeLabel={t('tf.cmp.close')}>
      <div className="tff-cmp-cards is-2">
        {places.map((p, i) => (
          <ComparePostcard key={p.id} on={i === 0} name={p.name} photo={p.photo}
            total={Number.isFinite(p.total)
              ? <>{money(p.total)}{said.units[i] && <small>{t('tf.pc.soFar')}</small>}</>
              : t('fr.notYet')} />
        ))}
      </div>
      <ul className="tff-cmp-says" aria-label={t('tf.cmp.saysLabel')}>
        {said.says.map((s) => {
          const text = words(s);
          if (!text) return null;
          return (
            <li key={s.key} data-say={s.key}>
              <div className="tff-cmp-row is-static"><CompareSay sayKey={s.key === 'flightDay' && !s.flight ? 'day' : s.key} text={text} names={names} /></div>
            </li>
          );
        })}
      </ul>
      {(same.length > 0 || said.heldBack) && (
        <p className="tff-cmp-same">
          {same.length > 0 && <><b>{t('tf.cmp.sameBoth')}</b> {joinList(same, lang)}. </>}
          {said.missing.flight.length > 0 && <>{t('tf.cmp.np.flight', { names: npNames(said.missing.flight) })} </>}
          {said.missing.day.length > 0 && <>{t('tf.cmp.np.other', { names: npNames(said.missing.day) })} </>}
          {said.heldBack && !said.missing.flight.length && t('tf.cmp.np.price')}
        </p>
      )}
      <div className="tff-cmp-foot">
        <Button variant="primary" go haptic="tick" className="tff-cmp-plan fr-sbs-back" onClick={onClose}>{t('fr.backToVote')}</Button>
      </div>
    </SheetShell>
  );
}

import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { PlusIcon } from '../../components/Icons.jsx';
import { PoiThumb } from '../DayActivityRows.jsx';
import { stopMarkFor } from '../stopMarks.js';
import { poiMapCat } from '../dayDraft.js';

/**
 * An empty day's three ideas (K1 trip overview 5b, comp v4 section 5): one
 * tint panel, each place with its own photo where the catalogue has one and
 * its kind's mark where not, a detail line, and a round terracotta plus that
 * adds it to the day (the same toggle the add sheet's plus runs). The rows
 * come from the add sheet's own sources (its ideas, then its deck), so this
 * shows nothing the sheet would not.
 *
 *   rows      [{ idx, item, line }] at most three
 *   weekday   "vrijdag", for the heading
 *   onAdd(idx)
 */
export function DayIdeas({ rows = [], weekday = '', onAdd }) {
  const { t } = useI18n();
  if (!rows.length || !onAdd) return null;
  return (
    <section className="dayi" aria-labelledby="dayi-h">
      <h2 className="dayi-h" id="dayi-h">{weekday ? t('rp5.ideasFor', { weekday }) : t('day.ideasMany', { n: rows.length })}</h2>
      <ul className="dayi-list">
        {rows.map(({ idx, item, line }) => (
          <li className="dayi-row" key={idx}>
            <span className="dayi-shot"><PoiThumb img={item.img} cat={poiMapCat(item)} Glyph={stopMarkFor(item)} name="" /></span>
            <span className="dayi-t">
              <b>{item.name}</b>
              {line && <small>{line}</small>}
            </span>
            <Button variant="primary" size="sm" className="dayi-add" haptic="tick" aria-label={t('rp5.addIdea', { name: item.name })} onClick={() => onAdd(idx)}>
              <PlusIcon size={16} aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

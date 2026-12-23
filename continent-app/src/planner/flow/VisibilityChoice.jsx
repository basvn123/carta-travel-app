import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Chip, ChipGroup, Segmented } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { FriendsIcon, LinkIcon, LockIcon } from '../../components/Icons.jsx';
import { VISIBILITY } from './tripSettings.js';

const ICONS = { private: LockIcon, friends: FriendsIcon, link: LinkIcon };

/**
 * Who can see the trip (T751): the three answers as kit choice chips, each
 * with its glyph, in place of a native select. Shared by Create trip and
 * the trip settings, so the two never disagree.
 *
 *   seg   K1 (checkpoint D1): the Create step draws the same three answers
 *         as one sand track, the chosen part cream (a question's two-way
 *         switch); the link keeps its whole name for a screen reader.
 */
export function VisibilityChoice({ value, onChange, className = '', long = false, seg = false, tiles = false }) {
  const { t } = useI18n();
  // K1 Plan round 2 (comp final-10, owner b05 "wie kan hem zien buttons"):
  // three tiles in Reisinstellingen, the icon over the words, the chosen one
  // terracotta. The link tile says "Met een link"; a screen reader hears the
  // whole name.
  if (tiles) {
    return (
      <div className={`ps2-vis ${className}`.trim()} role="group" aria-label={t('pf.create.visibility')}>
        {VISIBILITY.map((v) => {
          const Icon = ICONS[v];
          const on = value === v;
          return (
            <Pressable key={v} className="ps2-vis-tile" aria-pressed={on} haptic="tick"
              aria-label={v === 'link' ? t('pf.vis.link') : undefined} onClick={() => { if (!on) onChange(v); }}>
              <Icon size={22} />
              <span>{t(v === 'link' ? 'ps.r2.visLink' : `pf.vis.${v}`)}</span>
            </Pressable>
          );
        })}
      </div>
    );
  }
  if (seg) {
    return (
      <Segmented
        label={t('pf.create.visibility')}
        className={`pf-fill-seg pf-vis-seg ${className}`.trim()}
        block
        value={value}
        onChange={onChange}
        options={VISIBILITY.map((v) => ({
          value: v,
          label: v === 'link'
            ? <><span aria-hidden="true">{t('pf.vis.linkShort')}</span><span className="sr-only">{t('pf.vis.link')}</span></>
            : t(`pf.vis.${v}`),
        }))}
      />
    );
  }
  return (
    <ChipGroup label={t('pf.create.visibility')} className={`pf-vis ${className}`.trim()}>
      {VISIBILITY.map((v) => {
        const Icon = ICONS[v];
        // The three stand on one line (owner, plan flow walk): the link chip
        // reads "Link" and keeps its whole name for a screen reader.
        const short = v === 'link' && !long;
        return (
          <Chip key={v} kind="choice" selected={value === v} icon={Icon && !long ? <Icon size={16} /> : null}
            aria-label={short ? t('pf.vis.link') : undefined} onClick={() => onChange(v)}>
            {t(short ? 'pf.vis.linkShort' : `pf.vis.${v}`)}
          </Chip>
        );
      })}
    </ChipGroup>
  );
}

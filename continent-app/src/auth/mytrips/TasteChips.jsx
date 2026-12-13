import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { activeLocale } from '../../lib/localeState.js';
import { Button } from '../../components/ui/index.js';
import { CheckIcon, CloseIcon, UndoIcon } from '../../components/Icons.jsx';
import { decodeState } from '../../lib/urlState.js';
import {
  baseRates, evidenceItems, buildProfile, nodeLabel, positionBucket, profileSnapshot,
} from '../../lib/taste/profile.js';
import { useTasteVerdicts, browserStorage } from '../../lib/taste/store.js';
import { tickTaste } from '../../lib/taste/counts.js';
import { syncTaste } from '../../lib/taste/sync.js';
import '../../styles/71-taste.css';

/**
 * Your taste (T1152, ROADMAP F3) on My trips, Your Europe tab: the interests
 * Viantra reads from the traveller's own saves, trips and filters, each chip
 * with the evidence behind it and a Yes and a No. Yes keeps the chip;
 * No hides it (listed under Hidden, with Show again) and counts against it.
 * The profile is lib/taste/profile.js; verdicts lib/taste/store.js, synced
 * to the account by lib/taste/sync.js; acceptance counted without ids by
 * lib/taste/counts.js.
 */

const STATE_KEY = 'continent.state.v1';
function readFilters() {
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    const st = raw ? decodeState(raw) : {};
    return { likes: st.taste?.likes || [], tripKinds: st.tripKinds || [] };
  } catch { return { likes: [], tripKinds: [] }; }
}

function EvidenceLine({ ev }) {
  const { t } = useI18n();
  const parts = [];
  if (ev.trips) parts.push(t(ev.trips === 1 ? 'taste.profile.evTrip1' : 'taste.profile.evTripN', { n: ev.trips }));
  if (ev.saves) parts.push(t(ev.saves === 1 ? 'taste.profile.evSave1' : 'taste.profile.evSaveN', { n: ev.saves }));
  if (ev.filters) parts.push(t('taste.profile.evFilter'));
  const names = ev.names.join('; ') + (ev.more ? ` ${t('taste.profile.evMore', { n: ev.more })}` : '');
  return (
    <p className="tp-ev">
      <span className="tp-ev-kinds">{parts.join(', ')}</span>
      {names && <span className="tp-ev-names">{names}</span>}
    </p>
  );
}

const FACETS = new Set(['activity', 'setting', 'vibe', 'traveller', 'practical']);

const KIND_KEY = { trip: 'taste.profile.kindTrip', save: 'taste.profile.kindSave', filter: 'taste.profile.kindFilter' };

/**
 * Every item behind a chip (T1215, T1152-e): a disclosure under the
 * evidence line, each item with its kind and, when it reached the chip
 * through a narrower interest (the roll-up), that interest's name.
 */
function EvidenceAll({ node, label, ev, locale }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const all = ev.all || [];
  if (!all.length) return null;
  const listId = `tp-all-${node.replace(/[^a-z0-9-]/gi, '-')}`;
  return (
    <div className="tp-all">
      <Button
        variant="quiet"
        size="sm"
        className="tp-all-toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? t('taste.profile.openHide') : t('taste.profile.open', { n: all.length })}
      </Button>
      {open && (
        <ul className="tp-all-list" id={listId} aria-label={t('taste.profile.listAria', { label })}>
          {all.map((i) => (
            <li key={i.key} className="tp-all-row" data-kind={i.kind}>
              <span className="tp-all-kind">{t(KIND_KEY[i.kind])}</span>
              <span className="tp-all-name">{i.name || t('taste.profile.evFilter')}</span>
              {i.via && <span className="tp-all-via">{t('taste.profile.via', { label: nodeLabel(i.via, locale) })}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// K1 round 5, lane S: the chips now sit under Account's "Je interesses"
// row, which names them (`label`), so they carry no heading of their own.
export function TasteChipsView({ profile, locale, onVerdict, onShowMore, all, onClear, canClear = false, label = '' }) {
  const { t } = useI18n();
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const { shown, held, hidden } = profile;
  const nothing = !shown.length && !hidden.length;
  return (
    <section className="tp" aria-label={label || undefined} data-taste-profile="">
      <div className="tp-card">
        {nothing ? (
          <p className="tp-empty">{t('taste.profile.empty')}</p>
        ) : (
          <>
            <p className="tp-line">{t('taste.profile.line')}</p>
            {shown.length > 0 && (
              <ul className="tp-list">
                {shown.map((c) => {
                  const label = nodeLabel(c.node, locale);
                  return (
                    <li key={c.node} className={`tp-chip is-${c.facet}${c.verdict === 'accept' ? ' is-yes' : ''}`} data-node={c.node}>
                      <div className="tp-chip-body">
                        <p className="tp-chip-label">
                          {c.verdict === 'accept' && <CheckIcon size={16} className="tp-chip-tick" />}
                          <span>{label}</span>
                          {/* A node outside the five facets has none: no word, never "null". */}
                          {FACETS.has(c.facet) && <span className="tp-facet">{t(`taste.profile.facet.${c.facet}`)}</span>}
                        </p>
                        <EvidenceLine ev={c.evidence} />
                        <EvidenceAll node={c.node} label={label} ev={c.evidence} locale={locale} />
                      </div>
                      <div className="tp-acts" role="group" aria-label={t('taste.profile.askAria', { label })}>
                        <Button
                          className="tp-act tp-yes"
                          aria-pressed={c.verdict === 'accept'}
                          iconStart={<CheckIcon size={18} />}
                          onClick={() => onVerdict(c, c.verdict === 'accept' ? null : 'accept')}
                        >
                          {t(c.verdict === 'accept' ? 'taste.profile.yours' : 'taste.profile.yes')}
                        </Button>
                        <Button
                          className="tp-act tp-no"
                          aria-label={t('taste.profile.noAria', { label })}
                          iconStart={<CloseIcon size={18} />}
                          onClick={() => onVerdict(c, 'reject')}
                        >
                          <span className="tp-no-word" aria-hidden="true">{t('taste.profile.no')}</span>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="tp-foot">
              {!all && held.length > 0 && (
                <Button variant="quiet" size="sm" onClick={onShowMore}>{t('taste.profile.more', { n: held.length })}</Button>
              )}
              {hidden.length > 0 && (
                <Button variant="quiet" size="sm" aria-expanded={hiddenOpen} aria-controls="tp-hidden" onClick={() => setHiddenOpen((v) => !v)}>
                  {t('taste.profile.hidden', { n: hidden.length })}
                </Button>
              )}
              {canClear && <Button variant="quiet" size="sm" className="tp-clear" onClick={onClear}>{t('taste.profile.clear')}</Button>}
            </div>
            {hiddenOpen && hidden.length > 0 && (
              <ul className="tp-hidden" id="tp-hidden">
                {hidden.map((c) => (
                  <li key={c.node} className="tp-hidden-row" data-node={c.node}>
                    <span>{nodeLabel(c.node, locale)}</span>
                    <Button variant="quiet" size="sm" iconStart={<UndoIcon size={16} />} onClick={() => onVerdict(c, null)}>
                      {t('taste.profile.showAgain')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/**
 * The connected chips. `saves` are the shortlist rows ({ key, kind, id, name }),
 * `trips` the traveller's trips ({ id, name, at, destIds }), `destinations`
 * app_data's map, `userId` the signed-in account or null.
 */
export function TasteChips({ saves, trips, destinations, userId, label = '' }) {
  const locale = activeLocale();
  const { verdicts, set, clear } = useTasteVerdicts();
  const [all, setAll] = useState(false);
  const filters = useMemo(readFilters, []);
  const base = useMemo(() => baseRates(destinations), [destinations]);
  const items = useMemo(
    () => evidenceItems({ saves, trips, filters, destinations }),
    [saves, trips, filters, destinations],
  );
  const profile = useMemo(() => buildProfile({ items, base, verdicts, all }), [items, base, verdicts, all]);

  // One 'shown' per chip per page load, with its position bucket.
  useEffect(() => {
    profile.shown.forEach((c, i) => tickTaste('shown', { node: c.node, facet: c.facet, bucket: positionBucket(i) }));
  }, [profile.shown]);

  // Signed in: sync the verdicts and the profile snapshot, now and 1.5 s after a change.
  const snapRef = useRef(null);
  snapRef.current = profileSnapshot(profile);
  useEffect(() => {
    if (!userId) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      import('../accountThingsCloud.js').then(({ accountThingsCloud }) => {
        if (live) syncTaste({ userId, storage: browserStorage(), cloud: accountThingsCloud, snapshot: snapRef.current });
      }, () => {});
    }, 1500);
    return () => { live = false; clearTimeout(timer); };
  }, [userId, verdicts]);

  const onVerdict = (c, v) => {
    const i = profile.shown.findIndex((x) => x.node === c.node);
    if (v) tickTaste(v, { node: c.node, facet: c.facet, bucket: positionBucket(i < 0 ? 0 : i) });
    set(c.node, v);
  };
  return (
    <TasteChipsView
      profile={profile}
      locale={locale}
      onVerdict={onVerdict}
      onShowMore={() => setAll(true)}
      all={all}
      onClear={clear}
      canClear={Object.keys(verdicts).length > 0}
      label={label}
    />
  );
}

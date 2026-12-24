import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { usePaywall } from '../../hooks/usePaywall.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { Button, Chip, ChipGroup, Field, WarnLine } from '../../components/ui/index.js';
import { BedIcon, PlaneIcon, TicketIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { CamGlyph } from './spend/icons.jsx';
import { AiMark } from '../../components/AiMark.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { formatMoney } from '../../lib/money.js';
import { filesToPayload, requestBookingImport, IMPORT_ACCEPT, MAX_IMPORT_FILES } from '../../planner/bookingImport.js';
import { matchBookingRow, paidFields, readTick } from '../../planner/bookingImportLogic.js';
import { parseAmount } from '../../lib/currency.js';
import { loadTripExtras, persistTripExtras } from '../../planner/dayPlanStore.js';
import { daysUntil } from '../../lib/myTrips.js';

const KINDS = ['flight_out', 'flight_home', 'flight', 'stay', 'car', 'transfer', 'activity', 'other'];
const FILE_CODE = { type: 'file_type', size: 'file_size', total: 'file_total', count: 'file_count', read: 'read' };
const ICON = { stay: BedIcon, activity: TicketIcon };

/** The fields the reader may have got wrong, so the traveller checks them:
 *  anything it did not find, and a price it converted from another currency. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function unsureFields(b) {
  const out = [];
  if (!b.date) out.push('date');
  if (!(Number(b.eur) > 0)) out.push('eur');
  if (b.currency && b.currency !== 'EUR') out.push('eur');
  if (!b.code) out.push('code');
  if (!b.city && b.kind !== 'other') out.push('city');
  return [...new Set(out)];
}

/** The trip whose dates hold a booking's day (a day either side for a flight). */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function tripForDate(plans, iso) {
  if (!iso) return null;
  return plans.find((p) => p.start && p.end && iso >= p.start && iso <= p.end)
    || plans.find((p) => p.start && Math.abs(daysUntil(iso, p.start)) <= 1)
    || null;
}

/**
 * Add a booking (T927): drop or choose a confirmation (PDF or image) or take
 * a photo of it; Viantra's booking reader (the parse-booking Edge Function,
 * Gemini, behind the pass like every booking import) reads it; what it read
 * shows as fields to correct, the unsure ones flagged; a stay shows what it
 * cost a person a night beside Viantra's estimate for that town; the booking
 * is attached to the trip whose dates match, or another the traveller picks,
 * and the trip's Ready for the trip updates. Type it in opens the trip,
 * where every booking row can be filled by hand. Nothing is kept of the file.
 *
 *   plans      [{ id, title, start, end, party, stops: [{ id, city, country, arrive, nights }] }]
 *   planId     the trip it was opened from, or ''
 *   costs      Explore's day prices (stayEur a person a night)
 *   mockRead   the seam's reader, in place of the network (dev only)
 */
export function AddBookingSheet({ plans = [], planId = '', costs = null, onClose, onAttached, onTypeIn, onSignIn = null, mockRead = null }) {
  const { t, lang } = useI18n();
  const paywall = usePaywall();
  const fileRef = useRef(null);
  const camRef = useRef(null);
  const [phase, setPhase] = useState('idle'); // idle, busy, review, error, done
  const [error, setError] = useState('');
  const [errCode, setErrCode] = useState('');
  const [over, setOver] = useState(false);
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [target, setTarget] = useState(planId);
  const [doneTo, setDoneTo] = useState('');

  const errorText = (code, name) => {
    setErrCode(code || '');
    if (code === 'file_type') return t('extras.importBadType', { name });
    if (code === 'file_size' || code === 'file_total') return t('extras.importTooBig', { name: name || '' });
    if (code === 'file_count') return t('extras.importTooMany', { n: MAX_IMPORT_FILES });
    if (code === 'no_auth_config' || code === 'no_ai') return t('extras.importUnavailable');
    if (code === 'auth') return t('extras.importSignIn');
    if (code === 'user_cap' || code === 'global_cap') return t('extras.importCap');
    if (code === 'nothing_found' || code === 'nothing_to_parse') return t('extras.importNothing');
    return t('extras.importError');
  };

  const contextFor = (p) => (p ? {
    groupSize: p.party || 2,
    stops: p.stops.map((s) => ({ city: s.city, country: s.country, arrive: s.arrive || '', nights: s.nights })),
  } : {});

  // K1 (owner 2026-12-09): the read shows what it is reading, a ring that
  // turns around it and the fields to come as skeletons; Stop drops the
  // answer when it lands (the request itself cannot be called back).
  const runRef = useRef(0);
  const [stage, setStage] = useState('prep'); // prep, read
  const [slow, setSlow] = useState(false);
  const [preview, setPreview] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    if (phase !== 'busy') { setSlow(false); return undefined; }
    const id = setTimeout(() => setSlow(true), 20000);
    return () => clearTimeout(id);
  }, [phase]);
  const stop = () => { runRef.current += 1; setPhase('idle'); };

  const read = async (list) => {
    const files = [...(list || [])];
    if (!files.length || phase === 'busy') return;
    if (!mockRead && !paywall.require('import')) return;
    const run = ++runRef.current;
    const live = () => runRef.current === run;
    setPhase('busy');
    setStage('prep');
    setError('');
    setFileName(files[0]?.name || '');
    const img = files.find((f) => (f.type || '').startsWith('image/'));
    try { setPreview(img ? URL.createObjectURL(img) : ''); } catch { setPreview(''); }
    let res;
    if (mockRead) { setStage('read'); res = await mockRead(files); }
    else {
      const payload = await filesToPayload(files);
      if (!live()) return;
      if (payload.error) { setError(errorText(FILE_CODE[payload.error] || 'x', payload.name)); setPhase('error'); return; }
      setStage('read');
      res = await requestBookingImport({ files: payload.files, text: '', context: contextFor(plans.find((p) => p.id === planId)), lang });
    }
    if (!live()) return;
    if (!res?.ok) { setError(errorText(res?.code)); setPhase('error'); return; }
    const got = (res.result?.bookings || []).map((b, i) => ({
      key: `b${i}`,
      kind: KINDS.includes(b.kind) ? b.kind : 'other',
      title: b.title || '',
      city: b.city || '',
      date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : '',
      eur: Number.isFinite(b.eur) ? String(Math.round(b.eur * 100) / 100) : '',
      code: b.code || '',
      link: b.link || '',
      currency: b.currency || '',
      amount: b.amount ?? null,
      unsure: unsureFields(b),
    }));
    if (!got.length) { setError(errorText('nothing_found')); setPhase('error'); return; }
    setRows(got);
    const match = tripForDate(plans, got.find((b) => b.date)?.date);
    setTarget(match?.id || planId || plans[0]?.id || '');
    setPhase('review');
  };

  const patch = (key, field, value) => setRows((cur) => cur.map((r) => (r.key === key
    ? { ...r, [field]: value, unsure: r.unsure.filter((f) => f !== field) } : r)));
  const plan = plans.find((p) => p.id === target) || null;
  const stopIndexFor = (b, p) => {
    const keys = ['flight-out', 'flight-home', ...p.stops.map((_, i) => `stay-${i}`)];
    const k = matchBookingRow({ ...b }, keys, p.stops.map((s) => s.city));
    return k && k.startsWith('stay-') ? Number(k.slice(5)) : -1;
  };

  // A stay against Viantra's estimate for a bed in that town, a person a night.
  const compare = useMemo(() => {
    if (!plan) return [];
    return rows.filter((b) => b.kind === 'stay' && parseAmount(b.eur) > 0).map((b) => {
      const i = stopIndexFor(b, plan);
      const stop = plan.stops[i];
      if (!stop) return null;
      const paid = parseAmount(b.eur) / stop.nights / Math.max(1, plan.party || 1);
      const est = costs?.get?.(stop.id)?.stayEur;
      return { key: b.key, city: stop.city, paid, est: Number.isFinite(est) ? est : null };
    }).filter(Boolean);
  }, [rows, plan, costs]);

  // Attach: fill the trip's booking rows the way the trip page's import does
  // (only empty fields, marked as read), and put a booked ticket on its day.
  const attach = () => {
    if (!plan) return;
    const extras = loadTripExtras(plan.id);
    const keys = ['flight-out', 'flight-home', ...plan.stops.map((_, i) => `stay-${i}`)];
    const cities = plan.stops.map((s) => s.city);
    const bookings = { ...extras.bookings };
    const dayExtras = { ...(extras.dayExtras || {}) };
    const stamp = Date.now();
    rows.forEach((b, i) => {
      const rowKey = matchBookingRow(b, keys, cities) || `custom:${stamp}-${i}`;
      const cur = bookings[rowKey] || {};
      const eur = parseAmount(b.eur);
      const next = { ...cur, ...paidFields(cur, b), ai: true };
      if (!cur.ref && b.code) next.ref = b.code.trim();
      if ((cur.price == null || cur.price === '') && eur > 0) next.price = String(eur);
      if (!cur.url && b.link) next.url = b.link;
      if (rowKey.startsWith('custom:')) Object.assign(next, { label: [b.title, b.city].filter(Boolean).join(', '), kind: b.kind, date: b.date || null });
      // Owner's answer 2: a read that matched a trip row ticks it as booked.
      Object.assign(next, readTick(cur, rowKey));
      bookings[rowKey] = next;
      if (b.kind === 'activity' && b.date && plan.start) {
        const day = daysUntil(b.date, plan.start) + 1;
        if (day >= 1) {
          const list = dayExtras[day] || [];
          if (!list.some((a) => a.name === b.title)) {
            dayExtras[day] = [...list, { id: `bk-${stamp}-${i}`, name: b.title, eur: eur > 0 ? eur : null, day }];
          }
        }
      }
    });
    persistTripExtras(plan.id, { ...extras, bookings, dayExtras });
    setDoneTo(plan.title);
    setPhase('done');
    onAttached?.(plan.id);
  };

  const kindLabel = (k) => (['flight_out', 'flight_home', 'flight', 'stay'].includes(k) ? t(`bk.kind.${k}`) : t(`mt.bkKind.${k}`));

  return (
    <SheetShell title={t('mt.addBooking')} onClose={onClose} labelId="mt-book-title" width={640} className="mt-book mte-book">
      {phase === 'busy' && (
        <div className="bkr" aria-busy="true">
          <div className="bkr-mark" aria-hidden="true">
            <span className="bkr-ring" />
            <span className="bkr-doc">
              {preview ? <img src={preview} alt="" /> : <HouseIcon.upload size={30} />}
              <i className="bkr-scan" />
            </span>
          </div>
          <p className="bkr-t" role="status">{stage === 'prep' ? t('mt.readPrep') : t('pf.tell.reading')}</p>
          {fileName && <p className="bkr-name">{fileName}</p>}
          <div className="bkr-skel" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="bkr-fld" style={{ '--i': i }}>
                <i className="bkr-lbl" />
                <i className="bkr-box" />
              </span>
            ))}
          </div>
          {slow && <p className="bkr-slow" role="status">{t('mt.readSlow')}</p>}
          <Button variant="quiet" onClick={stop}>{t('mt.readStop')}</Button>
        </div>
      )}

      {(phase === 'idle' || phase === 'error') && (
        <>
          {/* K1, checkpoint E: three tinted marks with one word each, as the
              picture. The three ways are the whole view, so a dropped file
              lands anywhere on it; the drop line shows only while one is held
              over it. */}
          <div
            className={`mt-drop mte-ways${over ? ' is-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files); }}
          >
            <Pressable className="mte-way" data-way="file" haptic="tick" onClick={() => fileRef.current?.click()} disabled={phase === 'busy'} aria-busy={phase === 'busy' || undefined}>
              <span className="mte-way-mark" aria-hidden="true"><HouseIcon.upload size={30} /></span>
              <span className="mte-way-t">{t('mt.chooseFile')}</span>
            </Pressable>
            <input ref={fileRef} type="file" accept={IMPORT_ACCEPT} multiple hidden onChange={(e) => { read(e.target.files); e.target.value = ''; }} />
            <Pressable className="mte-way" data-way="photo" haptic="tick" onClick={() => camRef.current?.click()} disabled={phase === 'busy'}>
              <span className="mte-way-mark" aria-hidden="true"><CamGlyph size={30} /></span>
              <span className="mte-way-t">{t('mt.takePhoto')}</span>
            </Pressable>
            <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { read(e.target.files); e.target.value = ''; }} />
            <Pressable className="mte-way" data-way="type" haptic="tick" onClick={() => onTypeIn?.(target || plans[0]?.id || '')} disabled={!plans.length}>
              <span className="mte-way-mark" aria-hidden="true"><HouseIcon.edit size={28} /></span>
              <span className="mte-way-t">{t('mt.typeIn')}</span>
            </Pressable>
            {over && <p className="mte-drop-line">{t('mt.dropTitle')}</p>}
          </div>
          {/* K1 (owner 2026-12-09): a failed read is a notice that rises in,
              not a loose line; signed out, it carries the way to sign in. */}
          {phase === 'error' && (
            <div className="bkr-alert" role="alert" data-code={errCode}>
              <span className="bkr-alert-mark" aria-hidden="true">
                {errCode === 'auth' ? <HouseIcon.profile size={22} /> : <span className="bkr-alert-bang">!</span>}
              </span>
              <p className="bkr-alert-t">{error}</p>
              <div className="bkr-alert-acts">
                {errCode === 'auth' && onSignIn && (
                  <Button variant="primary" size="sm" onClick={() => { onClose?.(); onSignIn(); }}>{t('auth.signIn')}</Button>
                )}
                <Button variant="quiet" size="sm" onClick={() => { setError(''); setErrCode(''); setPhase('idle'); }}>{t('a11y.close')}</Button>
              </div>
            </div>
          )}
        </>
      )}

      {phase === 'review' && (
        <div className="mt-read">
          <p className="mt-read-head">{fileName ? t('mt.readFrom', { name: fileName }) : t('mt.readDone')}</p>
          {rows.map((b) => {
            const Icon = ICON[b.kind] || PlaneIcon;
            const unsure = (f) => b.unsure.includes(f);
            const hint = (f) => (unsure(f) ? <WarnLine>{t(f === 'eur' && b.currency && b.currency !== 'EUR' ? 'mt.checkConverted' : 'mt.checkThis')}</WarnLine> : undefined);
            const cmp = compare.find((c) => c.key === b.key);
            return (
              <section key={b.key} className="mt-read-item" aria-label={b.title || kindLabel(b.kind)}>
                <div className="mt-read-kind"><Icon size={18} /><span>{kindLabel(b.kind)}</span></div>
                <div className="mt-read-fields">
                  <Field as="select" label={t('bk.kind')} value={b.kind} onChange={(e) => patch(b.key, 'kind', e.target.value)}>
                    {KINDS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
                  </Field>
                  <Field label={t('mt.fldName')} value={b.title} onChange={(e) => patch(b.key, 'title', e.target.value)} />
                  <Field label={t('mt.fldTown')} value={b.city} hint={hint('city')} className={unsure('city') ? 'is-unsure' : ''} onChange={(e) => patch(b.key, 'city', e.target.value)} />
                  <Field label={t('mt.fldDate')} type="date" value={b.date} hint={hint('date')} className={unsure('date') ? 'is-unsure' : ''} onChange={(e) => patch(b.key, 'date', e.target.value)} />
                  <Field label={t('bk.paid')} inputMode="decimal" value={b.eur} hint={hint('eur')} className={unsure('eur') ? 'is-unsure' : ''}
                    onChange={(e) => patch(b.key, 'eur', e.target.value.replace(/[^\d.,]/g, ''))} />
                  <Field label={t('mt.fldRef')} value={b.code} hint={hint('code')} className={unsure('code') ? 'is-unsure' : ''} onChange={(e) => patch(b.key, 'code', e.target.value)} />
                </div>
                {cmp && (
                  <p className="mt-read-cmp">
                    {cmp.est != null
                      ? t('mt.paidVsEst', { paid: formatMoney(cmp.paid, { precision: 'cents' }), est: formatMoney(cmp.est), city: cmp.city })
                      : t('mt.paidNight', { paid: formatMoney(cmp.paid, { precision: 'cents' }) })}
                  </p>
                )}
              </section>
            );
          })}
          {plans.length > 0 ? (
            <div className="mt-read-trip">
              <p className="mt-filter-label" id="mt-book-trip">{t('mt.attachTo')}</p>
              <ChipGroup label={t('mt.attachTo')} className="mt-chips">
                {plans.map((p) => (
                  <Chip key={p.id} kind="choice" selected={target === p.id} onClick={() => setTarget(p.id)}>{p.title}</Chip>
                ))}
              </ChipGroup>
            </div>
          ) : (
            <p className="mt-muted">{t('mt.noTripToAttach')}</p>
          )}
          <div className="mt-read-foot">
            <Button variant="primary" disabled={!plan} onClick={attach}>{plan ? t('mt.addTo', { trip: plan.title }) : t('mt.addBooking')}</Button>
            <Button variant="quiet" onClick={() => { setRows([]); setPhase('idle'); }}>{t('mt.readAnother')}</Button>
          </div>
          <p className="mt-book-note">{t('mt.readerNote')}</p>
          {/* Decision 7: no "AI" tag; the fields were read by a model, so the
              disclosure (EU AI Act Article 50, F8) stays as the house words. */}
          <AiMark plain className="mt-read-ai" />
        </div>
      )}

      {phase === 'done' && (
        <div className="mt-read">
          <p className="mt-read-done" role="status">{t('mt.bookingAdded', { trip: doneTo })}</p>
          <div className="mt-read-foot">
            <Button variant="primary" onClick={onClose}>{t('saved.done')}</Button>
            <Button variant="quiet" onClick={() => { setRows([]); setPhase('idle'); }}>{t('mt.readAnother')}</Button>
          </div>
        </div>
      )}
    </SheetShell>
  );
}

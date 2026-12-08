/*
 * "Share these costs" with a link (K1 reel tabs v2, G15 phase 2,
 * build-plan-costs.md sections A and H commit 6; the approved comp's "With a
 * link"). For people without an account: the costs move into a link ledger
 * (migration 079) with one link; the link, Copy and Share, one plain line
 * that says what it gives, then Lock and Remove link. Also: a new link in
 * place of the old one (rotate), another link (at most 3), remove one or
 * all, and the costs' name. Drawn only once 079 answered (useTripCosts'
 * `links`); before that ShareCostsSheet never offers it.
 *
 * The token is a bearer secret: 079 shows it once. This phone keeps it in
 * localStorage under the link's id (plan section A), so Copy works here
 * later; the list from 079 never carries one. It is never logged.
 *
 *   costs      useTripCosts()'s result (links, linkApi, shareLink, moved, ledger)
 *   people     the phone's people (to name them for the guests)
 *   title, tripStart, tripEnd   the trip
 *   onToast(text), onFailed()
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Button } from '../../../components/ui/index.js';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { LinkIcon, LockIcon, CopyIcon, TrashIcon, ShareIcon } from '../../../components/Icons.jsx';
import { haptic } from '../../../lib/haptics.js';
import { linkUrl } from '../../../auth/costLinks.js';
import { personName } from '../../../auth/mytrips/spend/parts.jsx';
import { ChevGlyph } from '../../../auth/mytrips/spend/icons.jsx';

const SLOT = (lid) => `viantra.costsLinks.${lid}`;
const NAME_SLOT = 'viantra.costsMyName';
function readLinkTokens(lid) {
  try { return JSON.parse(window.localStorage.getItem(SLOT(lid)) || '{}') || {}; } catch { return {}; }
}
function writeLinkTokens(lid, map) {
  try { window.localStorage.setItem(SLOT(lid), JSON.stringify(map)); } catch { /* storage blocked: the token stays on screen only */ }
}
const readName = () => { try { return window.localStorage.getItem(NAME_SLOT) || ''; } catch { return ''; } };

function Row({ icon, label, sub, onClick, disabled, testid }) {
  return (
    <Pressable type="button" className="cst-mrow" haptic="tick" onClick={onClick} disabled={disabled} data-testid={testid}>
      <i aria-hidden="true">{icon}</i>
      <span>{label}{sub && <small>{sub}</small>}</span>
      <ChevGlyph size={16} />
    </Pressable>
  );
}

export function ShareLinkSheet({ costs, people, title = '', tripStart = null, tripEnd = null, onToast, onFailed }) {
  const { t } = useI18n();
  const api = costs.linkApi;
  const lid = costs.moved?.backend === 'link' ? costs.moved.id : null;
  const locked = Boolean(costs.ledger?.info?.locked);
  const [links, setLinks] = useState(null);
  const [toks, setToks] = useState(() => (lid ? readLinkTokens(lid) : {}));
  const [busy, setBusy] = useState(false);
  const [meName, setMeName] = useState(readName);
  const [name, setName] = useState(costs.ledger?.title || title);

  const refresh = useCallback(async () => {
    if (!lid || !api) return;
    try { setLinks((await api.listLinks(lid)).links || []); } catch { setLinks([]); onFailed?.(); }
  }, [lid, api]); // eslint-disable-line react-hooks/exhaustive-deps -- onFailed is a fresh function each render
  useEffect(() => { setToks(lid ? readLinkTokens(lid) : {}); refresh(); }, [lid, refresh]);
  useEffect(() => { if (costs.ledger?.title) setName(costs.ledger.title); }, [costs.ledger?.title]);

  const keep = (ledger, link) => {
    if (!link?.token) return;
    const m = { ...readLinkTokens(ledger), [link.id]: link.token };
    writeLinkTokens(ledger, m);
    setToks(m);
  };
  const forget = (ids) => {
    const m = { ...readLinkTokens(lid) };
    ids.forEach((id) => delete m[id]);
    writeLinkTokens(lid, m);
    setToks(m);
  };
  // One write at a time; the haptic is felt only when 079 said yes.
  const act = async (fn, done) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); haptic('confirm'); if (done) onToast?.(done); } catch { onFailed?.(); }
    setBusy(false);
    await refresh();
  };

  const make = async () => {
    const me = meName.trim();
    if (!me || busy) return;
    setBusy(true);
    try { window.localStorage.setItem(NAME_SLOT, me); } catch { /* not kept */ }
    const out = await costs.shareLink({ meName: me, nameOf: (p) => personName(t, p, people), title: title.slice(0, 80), startsOn: tripStart, endsOn: tripEnd });
    setBusy(false);
    if (!out.ok) { onFailed?.(); return; }
    haptic('confirm');
    keep(out.ledger, out.link);
  };

  const urlOf = (token) => linkUrl(`${window.location.origin}/`, token);
  const copy = async (token) => {
    try { await navigator.clipboard.writeText(urlOf(token)); haptic('tick'); onToast?.(t('sp.copied')); } catch { onFailed?.(); }
  };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const share = (token) => { navigator.share({ title: name || title, url: urlOf(token) }).catch(() => {}); };

  if (!lid) {
    return (
      <div className="cst-share cst-lk" data-testid="cst-link">
        <h2 className="sp-ctitle">{t('cst.withLink')}</h2>
        <p className="cst-lk-plain">{t('cst.linkPlain')}</p>
        <label className="cst-lk-f">
          <span>{t('cst.yourName')}</span>
          <input type="text" value={meName} maxLength={40} autoComplete="given-name" onChange={(e) => setMeName(e.target.value)} data-testid="cst-link-me" />
        </label>
        <Button variant="primary" block go className="cst-share-go" disabled={!meName.trim() || busy} onClick={make} data-testid="cst-link-make">
          {busy ? t('cst.making') : t('cst.makeLink')}
        </Button>
      </div>
    );
  }

  const live = links || [];
  return (
    <div className="cst-share cst-lk" data-testid="cst-link" aria-busy={links === null || busy || undefined}>
      <h2 className="sp-ctitle">{t('cst.withLink')}</h2>
      {live.map((l) => (
        <div key={l.id} className="cst-lk-one" data-link={l.id}>
          {toks[l.id] ? (
            <div className="cst-lk-url">
              <LinkIcon size={18} />
              <input type="text" readOnly value={urlOf(toks[l.id])} aria-label={t('cst.theLink')} data-testid="cst-link-url" onFocus={(e) => e.target.select()} />
              <Pressable type="button" className="cst-lk-copy" onClick={() => copy(toks[l.id])} data-testid="cst-link-copy"><CopyIcon size={16} />{t('cst.copy')}</Pressable>
              {canShare && <Pressable type="button" className="cst-lk-sh" haptic="tick" onClick={() => share(toks[l.id])} aria-label={t('cst.shareLink')}><ShareIcon size={18} /></Pressable>}
            </div>
          ) : (
            <p className="cst-lk-else">{t('cst.linkElsewhere')}</p>
          )}
          {live.length > 1 && (
            <Pressable type="button" className="cst-takeback" onClick={() => act(async () => { await api.revokeLink(lid, l.id); forget([l.id]); }, t('cst.linkRemoved'))}>
              {t('cst.removeOne')}
            </Pressable>
          )}
        </div>
      ))}
      {links && !live.length && <p className="cst-lk-else" data-testid="cst-link-none">{t('cst.noLinks')}</p>}
      <p className="cst-lk-plain">{t(locked ? 'cst.lockedPlain' : 'cst.linkPlain')}</p>
      <Row icon={<LockIcon size={20} />} label={t(locked ? 'cst.reopen' : 'cst.lock')} sub={t(locked ? 'cst.reopenSub' : 'cst.lockSub')} disabled={busy} testid="cst-link-lock"
        onClick={() => act(async () => { await api.setLocked(lid, !locked); await costs.ledger.load(); }, t(locked ? 'cst.reopened' : 'cst.lockedToast'))} />
      {live.length === 1 && (
        <Row icon={<LinkIcon size={20} />} label={t('cst.newLink')} sub={t('cst.newLinkSub')} disabled={busy} testid="cst-link-rotate"
          onClick={() => act(async () => { const old = live[0].id; const out = await api.rotateLink(lid, old); forget([old]); keep(lid, out); }, t('cst.linkNew'))} />
      )}
      {live.length !== 1 && live.length < 3 && (
        <Row icon={<LinkIcon size={20} />} label={t(live.length ? 'cst.addLink' : 'cst.makeLink')} disabled={busy} testid="cst-link-add"
          onClick={() => act(async () => keep(lid, await api.createLink(lid)), null)} />
      )}
      {live.length > 0 && (
        <Row icon={<TrashIcon size={20} />} label={t(live.length > 1 ? 'cst.removeAll' : 'cst.removeLink')} sub={t('cst.removeSub')} disabled={busy} testid="cst-link-remove"
          onClick={() => act(async () => { await api.revokeLink(lid, null); forget(live.map((l) => l.id)); }, t('cst.linkRemoved'))} />
      )}
      <label className="cst-lk-f">
        <span>{t('cst.costsName')}</span>
        <span className="cst-lk-name">
          <input type="text" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} data-testid="cst-link-name" />
          <Button variant="secondary" size="sm" disabled={busy || name.trim() === (costs.ledger?.title || '')}
            onClick={() => act(async () => { await api.renameLedger(lid, name); await costs.ledger.load(); }, t('cst.renamed'))}>{t('cst.saveName')}</Button>
        </span>
      </label>
    </div>
  );
}

export default ShareLinkSheet;

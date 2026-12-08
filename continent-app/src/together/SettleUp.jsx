import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/index.jsx';
import { Button, DarkLine } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { ChevronRightIcon, ExternalIcon } from '../components/Icons.jsx';
import { formatMoney } from '../lib/money.js';
import { haptic } from '../lib/haptics.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { payHost, putGroupExpense } from '../auth/groupExpenses.js';
import { groupLedger } from '../costs/backends/group.js';
import { clientIdOf } from '../lib/costs/ledger.js';
import { personSums } from '../lib/costs/costsView.js';
import { ME, kasBalances } from '../lib/spend/model.js';
import { useBalances } from '../planner/trip/costs/useTripCosts.js';
import { Signed } from '../planner/trip/costs/CostsTab.jsx';
import { Sheet, AddSheet, DetailSheet, Go, draftRow } from '../auth/mytrips/spend/SpendSheets.jsx';
import { newDraft } from '../auth/mytrips/spend/drafts.js';
import { eur } from '../auth/mytrips/spend/parts.jsx';
import { UNDO_MS } from '../auth/mytrips/parts.jsx';
import { settleUp } from './settle.js';
import { useTogether, togetherActions } from './useTogether.js';
import { firstName } from './parts.jsx';
import { Face } from './ui/Face.jsx';
import { SubHead } from './ui/SubHead.jsx';
import { UndoLine } from './ui/UndoLine.jsx';
import { usePending } from './usePending.js';
import { IS_FRIENDS_MOCK } from './friendsMock.js';

/**
 * Settle up of a group with no trip (T940, migration 058; K1 reel tabs v2,
 * checkpoint E, `friends-settle-you-owe.png`, `friends-settle-you-are-owed.png`).
 * A group whose trip exists opens that trip's Costs tab instead
 * (TogetherPage `toView`), so this page and the Costs tab never show two
 * balances: both read the same group ledger (costs/backends/group.js), the
 * same `useBalances`, the same signed figures, the same add and cost sheets.
 *
 * The page is a paper receipt that adds up: every shared cost (a tap opens
 * it, with Delete held behind the dark line's Undo), Together, your part,
 * what you paid, and then each payment you are in, red with its minus and
 * "owe" or green with its plus and "get back", with Mark as paid under the
 * tear. Money moves outside Viantra, through the payee's own pay link.
 * Amounts are cents, as on every ledger. Before 058 nothing is drawn.
 */

const EMPTY_LEDGER = Object.freeze({ missing: false, expenses: [], settlements: [], payLinks: new Map() });
const cents = (c) => formatMoney(c / 100, { precision: 'cents' });
const keyOf = (tr) => `${tr.from}>${tr.to}`;

/** The group's ledger from the store, read once when first shown. Null
 *  while it loads; `missing` before 058. */
function useStoreLedger(groupId) {
  const s = useTogether();
  const ledger = s.ledgers?.[groupId] || (IS_FRIENDS_MOCK ? EMPTY_LEDGER : null);
  useEffect(() => {
    if (groupId && !s.ledgers?.[groupId] && !IS_FRIENDS_MOCK) togetherActions.loadLedger(groupId);
  }, [groupId]); // eslint-disable-line react-hooks/exhaustive-deps -- once per group
  return ledger;
}

/**
 * The Costs back end's calls, answered by the Friends store, so every write
 * goes through the same togetherActions as before and the store (the home's
 * waiting card, the group page's total) moves with it. A cost from the add
 * sheet carries 077's columns (its split per person), as on the Costs tab.
 */
function storeApi(groupId, ref) {
  return {
    fetchGroupLedger: async () => ref.current || { ...EMPTY_LEDGER, missing: true },
    async putGroupExpense(gid, uid, p) {
      if (IS_FRIENDS_MOCK) {
        await togetherActions.addExpense(gid, {
          paidBy: p.paid_by, amountCents: p.amount_cents, description: p.description, splitAmong: p.split_among,
          shares: p.shares || null, category: p.category || null, clientId: p.client_id || null,
        });
        return { already: false };
      }
      const r = await putGroupExpense(gid, uid, p);
      await togetherActions.loadLedger(gid);
      return r;
    },
    deleteGroupExpense: (id) => togetherActions.deleteExpense(groupId, id),
    markTransferPaid: (gid, uid, tr) => togetherActions.markPaid(gid, tr),
    deleteSettlement: (id) => togetherActions.deleteSettlement(groupId, id),
  };
}

/** A group trip's Done: a next-step row with what the group spent; the tap
 *  is Settle up (same target). An item of Done's `ol.fr-nxs`. */
export function GroupCosts({ g, onOpen }) {
  const { t } = useI18n();
  const ledger = useStoreLedger(g.id);
  if (!ledger || ledger.missing) return null;
  const { spentCents } = settleUp(ledger.expenses, ledger.settlements);
  return (
    <li>
      <Pressable className="fr-nx fr-gcosts" haptic="tick" onClick={onOpen}>
        <i aria-hidden="true" />
        <span className="fr-nx-t"><b>{t('tg2.sharedCosts')}</b><small className="num">{cents(spentCents)}</small></span>
        <span className="fr-nx-end">{t('tg2.settleUp')}<ChevronRightIcon size={14} /></span>
      </Pressable>
    </li>
  );
}

export function SettleView({ headRef, groupId, onView }) {
  const { t } = useI18n();
  const s = useTogether();
  const g = s.groups.find((x) => x.id === groupId);
  const stored = useStoreLedger(groupId);
  const me = s.userId;
  const pending = usePending();
  const [sheet, setSheet] = useState(null);
  const [draft, setDraft] = useState(newDraft);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  // Mark as paid, per payment: working, done or failed; a payment marked on
  // this visit keeps its line ("Settled") while the ledger moves on.
  const [marks, setMarks] = useState({});
  const storeRef = useRef(stored);
  storeRef.current = stored;
  const api = useMemo(() => storeApi(groupId, storeRef), [groupId]);
  const members = useMemo(() => (g?.members || [])
    .filter((m) => m.status === 'joined' || m.userId === g?.ownerId)
    .map((m) => ({ id: m.userId, name: m.name || '' }))
    .sort((a, b) => Number(b.id === me) - Number(a.id === me)), [g, me]);
  const ledger = useMemo(() => (stored && !stored.missing && me
    ? groupLedger({ groupId, me, isOwner: g?.ownerId === me, people: members, api, initial: stored })
    : null), [stored, me, groupId, g?.ownerId, members, api]);
  const people = ledger ? ledger.people : [];
  // A cost or a payment held for deletion leaves the sums at once.
  const rows = (ledger ? ledger.rows : []).filter((r) => !pending.isHidden(`e:${r.id}`));
  const settled = (ledger ? ledger.settled : []).filter((x) => !pending.isHidden(`s:${x.id}`));
  const { transfers } = useBalances({ ledger: { settled, balances: () => kasBalances(rows, settled, people) }, rows, people });
  // A payment just marked: its row grew the receipt by a line, so the tick
  // is brought back above the pinned pill (the panel's scroll padding).
  const paidKeys = Object.keys(marks).filter((k) => marks[k]?.state === 'done').join('|');
  useEffect(() => {
    const last = paidKeys.split('|').filter(Boolean).pop();
    if (!last) return;
    [...document.querySelectorAll('.fr-rcp-pay')].find((el) => el.dataset.transfer === last)
      ?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [paidKeys]);
  // A long receipt opens with its own pill whole above the pinned "Add a
  // cost" (the last open faults, item 1): the page starts where the pill is
  // clear of the shelf, once, and never moves again under the reader's hand.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !transfers.length) return;
    const go = document.querySelector('.fr-rcp .fr-rcp-go');
    if (!go) return;
    placed.current = true;
    // After the panel's own effects: a view that opens resets its scroll to the top.
    const id = setTimeout(() => go.isConnected && go.scrollIntoView({ block: 'nearest', behavior: 'instant' }), 0);
    return () => clearTimeout(id);
  }, [transfers.length]);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [toast]);

  const byId = (id) => people.find((p) => p.id === id);
  const nameOf = (id) => (id === ME ? t('sp.you') : firstName(byId(id)?.name || ''));
  const uidOf = (id) => (id === ME ? me : id);
  const head = (
    <SubHead headRef={headRef} title={g?.title || t('tg2.settleUp')} line={t('tg2.sharedCosts')}
      backLabel={g?.title || t('tg.title')} onBack={() => onView('group', groupId)} center />
  );
  if (!g || g.myStatus !== 'joined' || !ledger) {
    return (
      <div className="tg-page vr-page fr-page fr-sub-page fr-settle">
        <div className="vr-wash" aria-hidden="true" />
        {head}
        {(!g || stored?.missing) && <p className="fr-gone">{t('tg.groupGone')}</p>}
      </div>
    );
  }

  const mine = personSums(rows, settled, ME);
  const spent = rows.reduce((n, r) => n + r.cents, 0);
  const marked = Object.values(marks).filter((m) => m.state === 'done' && !transfers.some((x) => keyOf(x) === keyOf(m.tr)));
  const pays = [...transfers.filter((x) => x.from === ME || x.to === ME), ...marked.map((m) => m.tr)];
  const others = transfers.filter((x) => x.from !== ME && x.to !== ME);
  const lead = pays[0] || null;
  const canDrop = (by) => by === ME || g.ownerId === me;

  const mark = (tr) => {
    const k = keyOf(tr);
    const cur = marks[k]?.state;
    if (cur === 'working' || cur === 'done') return;
    setMarks((m) => ({ ...m, [k]: { tr, state: 'working' } }));
    ledger.markPaid(tr)
      .then((r) => setMarks((m) => ({ ...m, [k]: { tr, state: r?.notYours ? 'failed' : 'done' } })))
      .catch(() => setMarks((m) => ({ ...m, [k]: { tr, state: 'failed' } })));
  };
  const saveDraft = async () => {
    const id = `${Date.now()}`;
    const row = draftRow(draft, people, { id, date: new Date().toISOString().slice(0, 10) });
    if (!row || busy) return;
    setBusy(true);
    try {
      const r = await ledger.putRow({ ...row, clientId: clientIdOf(`group:${groupId}`, id) });
      if (r?.unmapped) throw new Error('unmapped');
    } catch {
      setBusy(false);
      setToast(t('cst.failed'));
      return;
    }
    setBusy(false);
    setSheet(null);
    setDraft(newDraft({ payer: ME }));
  };
  const dropCost = (row) => {
    haptic('tick');
    setSheet(null);
    pending.hold(`e:${row.id}`, () => togetherActions.deleteExpense(g.id, row.id), t('sp.deleted'), t('cst.failed'));
  };
  const dropPay = (x) => {
    haptic('tick');
    setSheet(null);
    pending.hold(`s:${x.id}`, () => togetherActions.deleteSettlement(g.id, x.id), t('sp.deleted'), t('cst.failed'));
  };
  const openAdd = () => { setDraft(newDraft({ payer: ME })); setSheet({ kind: 'add' }); };

  const line = (label, value, cls = '', sub = '') => (
    <div className={`fr-rl${cls ? ` ${cls}` : ''}`}>
      <span>{label}{sub && <small>{sub}</small>}</span><b className="num">{value}</b>
    </div>
  );
  const face = (id) => {
    const p = byId(id);
    return (
      <span className="fr-coin-p">
        <Face id={uidOf(id)} me={me} name={p?.name || ''} size="l" />
        <small>{nameOf(id)}</small>
      </span>
    );
  };
  const stub = (tr) => {
    const k = keyOf(tr);
    const st = marks[k]?.state || null;
    const out = tr.from === ME;
    const name = nameOf(out ? tr.to : tr.from);
    return (
      <div className="fr-rcp-pay" key={k} data-transfer={k}>
        <div className="fr-rl is-big">
          <span>{out ? t('fr.youOweName', { name }) : t('fr.owesYou', { name })}</span>
          {st === 'done'
            ? <b className="fr-rcp-settled">{t('fr.settled')}</b>
            : <Signed cents={out ? -tr.cents : tr.cents} word={t(out ? 'cst.owe' : 'cst.getBack')} />}
        </div>
        <div className="fr-perf" aria-hidden="true" />
        <Go icon="check" className="fr-rcp-go" haptic="confirm" loading={st === 'working'} state={st}
          aria-label={st ? undefined : t('sp.markPaid', { from: nameOf(tr.from), to: nameOf(tr.to), amount: eur(tr.cents) })}
          onClick={() => mark(tr)}>
          {st === 'done' ? t('sp.paidToast') : st === 'failed' ? t('fr.tryAgain') : t('cst.markPaid')}
        </Go>
        {st === 'failed' && <p className="fr-rcp-fail" role="alert">{t('fr.failLine')}</p>}
      </div>
    );
  };
  const quiet = pays.map((tr) => {
    const link = tr.from === ME && marks[keyOf(tr)]?.state !== 'done' ? stored.payLinks?.get?.(uidOf(tr.to)) : null;
    return link ? (
      <a key={keyOf(tr)} className="fr-quiet-btn fr-rcp-link" href={link} target="_blank" rel="noopener noreferrer"
        onClick={() => haptic('tick')}>
        {t('fr.payNameWith', { name: nameOf(tr.to), site: payHost(link) })}<ExternalIcon size={15} />
      </a>
    ) : null;
  });
  const owedToMe = pays.some((tr) => tr.to === ME);

  let body = null;
  let sheetLabel = '';
  if (sheet?.kind === 'add') {
    sheetLabel = t('cst.add');
    body = <AddSheet draft={draft} setDraft={setDraft} people={people} faces={{}} last={null} busy={busy}
      goLabel={t('cst.addThis')} title={t('cst.add')} onAgain={() => {}} onNext={saveDraft} />;
  } else if (sheet?.kind === 'cost') {
    const row = rows.find((r) => r.id === sheet.id);
    sheetLabel = row ? (row.desc || t(`sp.cat_${row.cat}`)) : '';
    body = row ? <DetailSheet row={row} people={people} faces={{}} photoUrl={null} dayLabel=""
      onDelete={ledger.caps.del(row) ? () => dropCost(row) : null} onEdit={null} /> : null;
  } else if (sheet?.kind === 'pay') {
    const x = settled.find((p) => p.id === sheet.id);
    sheetLabel = x ? t('cst.payRow', { from: nameOf(x.from), to: nameOf(x.to) }) : '';
    body = x ? (
      <>
        <h2 className="sp-ctitle">{sheetLabel}</h2>
        <p className="sp-big">{eur(x.cents)}</p>
        {canDrop(x.by) && (
          <div className="sp-two is-even">
            <Pressable type="button" className="sp-ob is-quiet" onClick={() => dropPay(x)} data-testid="cst-delete">
              <HouseIcon.bin size={16} />{t('sp.delete')}
            </Pressable>
          </div>
        )}
      </>
    ) : null;
  }

  return (
    <div className="tg-page vr-page fr-page fr-sub-page fr-settle">
      <div className="vr-wash" aria-hidden="true" />
      {head}
      {lead && (
        <div className="fr-coin" role="img" aria-label={lead.from === ME ? t('cst.youPayName', { name: nameOf(lead.to) }) : t('cst.paysYou', { name: nameOf(lead.from) })}>
          {face(lead.from)}
          <span className="fr-coin-tr"><i><HouseIcon.coin size={28} /></i></span>
          {face(lead.to)}
        </div>
      )}
      <article className="fr-rcp" aria-label={t('tg2.sharedCosts')}>
        {rows.map((r) => (
          <Pressable key={r.id} type="button" className="fr-rl is-cost" haptic="tick" data-cost={r.id} onClick={() => setSheet({ kind: 'cost', id: r.id })}>
            <span>{r.desc || t(`sp.cat_${r.cat}`)}<small>{r.payer === ME ? t('fr.youPaid') : t('fr.namePaid', { name: nameOf(r.payer) })}</small></span>
            <b className="num">{eur(r.cents)}</b>
          </Pressable>
        ))}
        {line(t('fr.together'), eur(spent), 'is-tot')}
        {/* The sum, apart from the list (owner, checkpoint F note 11): what you paid
            and your part side by side with the minus between them, each said in
            a word, then the equals rule and the result big under it. The same
            figures as before, no new one; what you paid shows at zero too. */}
        <div className="fr-calc" data-testid="fr-calc">
          <div className="fr-calc-terms">
            <p className="fr-calc-t" data-term="paid" data-cents={mine.paidCents}>
              <span>{t('fr.youPaid')}</span><b className="num">{eur(mine.paidCents)}</b><small>{t('fr.paidGloss')}</small>
            </p>
            <i className="fr-calc-op">−</i>
            <p className="fr-calc-t" data-term="part" data-cents={mine.partCents}>
              <span>{t(people.length === 2 ? 'fr.yourHalf' : 'fr.yourPart')}</span><b className="num">{eur(mine.partCents)}</b><small>{t('fr.partGloss', { eur: eur(spent) })}</small>
            </p>
          </div>
          {mine.sentCents > 0 && (
            <p className="fr-calc-x" data-term="sent" data-cents={mine.sentCents}><i className="fr-calc-op">+</i><span>{t('cst.sent')}</span><b className="num">{eur(mine.sentCents)}</b></p>
          )}
          {mine.gotCents > 0 && (
            <p className="fr-calc-x" data-term="got" data-cents={mine.gotCents}><i className="fr-calc-op">−</i><span>{t('cst.got')}</span><b className="num">{eur(mine.gotCents)}</b></p>
          )}
          <div className="fr-calc-eq"><i className="fr-calc-op">=</i></div>
        </div>
        {pays.length > 0 ? pays.map(stub) : (
          <div className="fr-rl is-big is-square"><span>{t('sp.allSquare')}</span><HouseIcon.check size={22} /></div>
        )}
      </article>
      {quiet}
      {owedToMe && !s.payLink && !s.payLinkMissing && (
        <Pressable type="button" className="fr-quiet-btn fr-rcp-link" haptic="tick" onClick={() => onView('me')}>{t('tg2.addPayLink')}</Pressable>
      )}
      {others.length > 0 && (
        <ul className="fr-rcp-others">
          {others.map((x) => (
            <li key={keyOf(x)}><span>{t('tg2.pays', { from: nameOf(x.from), to: nameOf(x.to) })}</span><b className="num">{eur(x.cents)}</b></li>
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        <section className="fr-rcp-made" aria-labelledby="fr-made-h">
          <div className="fr-label"><h2 className="fr-label-h" id="fr-made-h">{t('cst.paymentsMade')}</h2></div>
          {settled.map((x) => (
            <Pressable key={x.id} type="button" className="fr-rl is-cost" haptic="tick" data-settled={x.id} onClick={() => setSheet({ kind: 'pay', id: x.id })}>
              <span>{t('cst.payRow', { from: nameOf(x.from), to: nameOf(x.to) })}</span>
              <b className="num">{eur(x.cents)}</b>
            </Pressable>
          ))}
        </section>
      )}
      <div className="fr-settle-foot">
        <Go icon="plus" className="fr-settle-add" haptic="tick" onClick={openAdd}>{t('cst.add')}</Go>
      </div>
      <UndoLine line={pending.line} onUndo={pending.undo} onClose={pending.dismiss} />
      {sheet && body && createPortal(
        <div className="cst-layer fr-layer">
          <Sheet kind={sheet.kind} label={sheetLabel} onClose={() => setSheet(null)}>{body}</Sheet>
        </div>,
        document.body,
      )}
      {toast && createPortal(<DarkLine className="cst-toast fr-toast" text={toast} onClose={() => setToast(null)} />, document.body)}
    </div>
  );
}

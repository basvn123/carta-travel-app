// K1 trip overview phase 5c: the Notities tab's pinned whole-trip notes and
// the documents wallet, as data. Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';

const { notePlan } = await import('../src/planner/trip/noteRows.js');
const { walletPasses, passKind, passTitle, passKey, fileKind, walletCards, kindsToAdd } = await import('../src/planner/trip/docWallet.js');

test('the whole trip pins on top; the days follow, newest day first', () => {
  const p = notePlan([
    { id: 'n1', day: 4, at: 100 }, { id: 'n2', day: null, at: 300 }, { id: 'n3', day: 3, at: 200 }, { id: 'n4', day: 0, at: 50 },
  ], 'Door code 1234');
  assert.deepEqual(p.whole.map((n) => n.id), ['n2', 'n4', 'trip-text']);
  assert.deepEqual(p.days.map((g) => g.day), [4, 3]);
  assert.equal(p.whole.at(-1).tripText, true);
});

test('old notes keep working: day notes only, the old text only, nothing', () => {
  assert.deepEqual(notePlan([{ id: 'n1', day: 2, at: 1 }]).whole, []);
  assert.deepEqual(notePlan([], 'Wifi casa-rosa').whole.map((n) => n.id), ['trip-text']);
  assert.deepEqual(notePlan([], ''), { whole: [], days: [] });
});

test('a pass: its kind, title and key from the name and type alone', () => {
  assert.equal(passKind({ name: 'Boarding pass LIS BRU.pdf', type: 'application/pdf' }), 'flight');
  assert.equal(passKind({ name: 'Instapkaart.png', type: 'image/png' }), 'flight');
  assert.equal(passKind({ name: 'Reisverzekering.pdf', type: 'application/pdf' }), 'pdf');
  assert.equal(passKind({ name: 'woning.jpg', type: 'image/jpeg' }), 'image');
  assert.equal(passKind({ name: 'notes', type: '' }), 'file');
  assert.equal(passTitle('Hele_woning.png'), 'Hele woning');
  assert.equal(passTitle('.pdf'), '.pdf');
  assert.equal(passKey({ name: 'a.jpeg' }), 'JPEG');
  assert.equal(passKey({ name: 'scan', type: 'application/pdf' }), 'PDF');
  assert.equal(passKey({ name: 'scan', type: 'image/png' }), '');
});

test('the wallet stacks back to front, the newest in front at depth 0', () => {
  const files = [{ id: 'c', name: 'new.pdf' }, { id: 'b', name: 'mid.pdf' }, { id: 'a', name: 'old.pdf' }];
  const w = walletPasses(files);
  assert.deepEqual(w.map((p) => [p.file.id, p.depth]), [['a', 2], ['b', 1], ['c', 0]]);
  assert.deepEqual(walletPasses([]), []);
});

// K1 Reizen round 3 (comp v9, owner W12): Boekingen is a wallet of kinds.
test('the Boekingen wallet: a card a kind, old files find their kind, the + offers the rest', () => {
  assert.equal(fileKind({ name: 'polis.pdf', kind: 'insurance' }), 'insurance');
  assert.equal(fileKind({ name: 'boarding-pass.pdf' }), 'flight');
  assert.equal(fileKind({ name: 'scan.jpg', kind: 'nonsense' }), 'other');
  const none = walletCards([]);
  assert.deepEqual(none.map((c) => c.kind), ['flight', 'stay', 'insurance']);
  assert.deepEqual(kindsToAdd(none), ['id', 'other']);
  const cards = walletCards([
    { id: 'a', name: 'paspoort.jpg', kind: 'id', addedAt: 1 },
    { id: 'b', name: 'old-instap.pdf', addedAt: 2 },
    { id: 'c', name: 'new-ticket.pdf', kind: 'flight', addedAt: 3 },
  ], { custom: 1 });
  assert.deepEqual(cards.map((c) => c.kind), ['flight', 'stay', 'insurance', 'id', 'other']);
  assert.deepEqual(cards[0].files.map((f) => f.id), ['c', 'b']);
  assert.deepEqual(kindsToAdd(cards), []);
  assert.deepEqual(walletCards([], { extra: ['other'] }).map((c) => c.kind), ['flight', 'stay', 'insurance', 'other']);
});

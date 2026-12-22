// K1, the account round: what Account promises that a browser is not needed for.
// Sign-out itself is in signOutScope.test.mjs; the page in a browser is
// scripts/verify_account_panel.mjs.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { profileErrorText, reauthErrorText } from '../src/auth/authErrors.js';
import { askTripsAt, clearTripsAt, peekTripsAt } from '../src/auth/mytrips/openAt.js';
import { EMAILS_ON, PASSES_ON } from '../src/lib/pricing.js';
import { ACCOUNT_VIEWS } from '../src/lib/urlState.js';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const t = (key) => key;

test('only a refusal by the server reads as a wrong password', () => {
  assert.equal(reauthErrorText({ message: 'Invalid login credentials', status: 400 }, t), 'account.errCurrentPassword');
  assert.equal(reauthErrorText(new TypeError('Failed to fetch'), t), 'auth.errNetwork');
  assert.equal(reauthErrorText({ message: 'too many requests', status: 429 }, t), 'auth.errRate');
  assert.equal(reauthErrorText({ message: 'boom' }, t), 'account.errGeneric');
});

test('a lost connection while saving never blames the username', () => {
  assert.equal(profileErrorText({ code: 'HANDLE_TAKEN' }, t), 'profile.errHandleTaken');
  assert.equal(profileErrorText({ code: 'HANDLE_INVALID' }, t), 'profile.errHandleChars');
  assert.equal(profileErrorText(new TypeError('Failed to fetch'), t), 'auth.errNetwork');
  assert.equal(profileErrorText({ message: 'boom' }, t), 'account.errGeneric');
});

test('no sign-out leaves its scope to auth-js, except after the account is deleted', () => {
  const files = readdirSync(new URL('../src/auth/', import.meta.url), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.jsx?$/.test(d.name)).map((d) => `${d.parentPath}/${d.name}`);
  const bare = files.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => /\.signOut\(\)/.test(l)).map((l) => l.trim()));
  assert.deepEqual(bare, ['await supabase.auth.signOut();']);
  const auth = read('auth/AuthContext.jsx');
  assert.ok(auth.indexOf("rpc('delete_user')") < auth.indexOf('await supabase.auth.signOut();'));
});

test('both ways out ask first: the buttons only open the question', () => {
  assert.match(read('auth/AccountPanel.jsx'), /className="ap-out"[^\n]*onClick=\{\(\) => out\.start\('here'\)\}/);
  assert.match(read('auth/account/SecurityView.jsx'), /label=\{t\('acp\.outAll'\)\}[^\n]*onClick=\{\(\) => out\.start\('all'\)\}/);
  // The two calls that end a session are made in one place: the answer.
  const hook = read('auth/account/useSignOut.js');
  assert.match(hook, /const answer = async[\s\S]*ask === 'all' \? signOutEverywhere : signOut/);
  assert.doesNotMatch(hook.match(/const start = [^\n]*/)[0], /signOut/);
});

test('an old address still names a page', () => {
  for (const v of ['travel', 'data', 'yourdata', 'friends', 'prefs', 'security', 'plan', 'ai']) assert.ok(ACCOUNT_VIEWS.includes(v), v);
  assert.match(read('auth/AccountPanel.jsx'), /VIEW_ALIAS = \{ yourdata: 'security', data: 'security', travel: 'home', friends: 'together' \}/);
});

test('passes and e-mails stay out of sight while they are off', () => {
  assert.equal(PASSES_ON, false);
  assert.equal(EMAILS_ON, false);
  assert.match(read('auth/account/FaqView.jsx'), /\.\.\.\(PASSES_ON \? \[\{ group: 'account\.fqgPasses'/);
  assert.match(read('auth/account/PlanView.jsx'), /if \(!PASSES_ON\) return <div className="ap-allow">\{meters\}<\/div>;/);
  assert.match(read('auth/AccountPanel.jsx'), /user && EMAILS_ON && <Row/);
});

test('Account shows nothing of one trip: no photo, name or price', () => {
  for (const f of ['Passport', 'Doors', 'HowYouTravel']) {
    assert.doesNotMatch(read(`auth/account/${f}.jsx`), /formatMoney|HeroImage|SmartImage|trip\.(name|title)|nextTrip/, f);
  }
});

test('a door names the tab Reizen opens on, once', () => {
  clearTripsAt();
  assert.equal(peekTripsAt(), null);
  askTripsAt('saved');
  assert.equal(peekTripsAt()?.tab, 'saved');
  clearTripsAt();
  assert.equal(peekTripsAt(), null);
});

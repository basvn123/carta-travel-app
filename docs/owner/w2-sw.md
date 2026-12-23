# Owner step W2-sw: one stored copy of a page per path (J-16)

The service worker keeps a copy of every page it opened. Today it stores one copy per full address, so every filter or date adds another copy of the same page. You approved this fix on 2026-11-23, but main changed `continent-app/public/sw.js` for something else and took the name `carta-v9`. The file is a protected path, so the merge of 2026-12-23 kept main's version whole.

1. Open `continent-app/public/sw.js` and change `const CACHE_VERSION = 'carta-v9';` to `'carta-v10'`.
2. Paste this above `async function cacheFirst(request) {`:

```js
// J-16: navigations are stored by path, one copy per page, not one per query string.
async function navigationNetworkFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  const u = new URL(request.url);
  const key = new Request(u.origin + u.pathname);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) cache.put(key, fresh.clone());
    return fresh;
  } catch (err) {
    const kept = await cache.match(key);
    if (kept) return kept;
    throw err;
  }
}
```

3. In the `request.mode === 'navigate'` branch, change `networkFirst(request)` to `navigationNetworkFirst(request)`.
4. In `continent-app/tests/swNavigation.test.mjs`, remove `{ todo: true }, ` from the J-16 test and run `node --test tests/swNavigation.test.mjs` in `continent-app/`. It must pass.
5. In `docs/HANDBOOK.md`, change `carta-v9` to `carta-v10; navigations stored once per path, J-16`.

Or tell a session "apply W2-sw, I approve the sw.js change", and it does all five.

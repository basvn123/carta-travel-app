/*
 * The browser half of the bot check (a6; server: functions/_lib/botCheck.js).
 * Loaded only after the server asked for it, which it does only with the flag
 * `ask-bot-check` on and the owner's keys set, so today no traveller ever
 * fetches Cloudflare's script.
 *
 *   botToken(siteKey) -> a one-time token, or null when the check cannot run
 */
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const WAIT_MS = 8000;
let loading = null;

function script() {
  loading ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? ok(window.turnstile) : no(new Error('turnstile')));
    s.onerror = () => { loading = null; no(new Error('turnstile')); };
    document.head.append(s);
  });
  return loading;
}

export async function botToken(siteKey = import.meta.env?.VITE_TURNSTILE_SITE_KEY) {
  if (!siteKey || typeof document === 'undefined') return null;
  let box = null;
  let id = null;
  let api = null;
  try {
    api = await script();
    box = document.createElement('div');
    document.body.append(box);
    return await new Promise((done) => {
      const timer = setTimeout(() => done(null), WAIT_MS);
      const end = (v) => { clearTimeout(timer); done(v); };
      id = api.render(box, {
        sitekey: siteKey, size: 'invisible', callback: end,
        'error-callback': () => end(null), 'timeout-callback': () => end(null),
      });
    });
  } catch {
    return null;
  } finally {
    try { if (id != null) api.remove(id); } catch { /* already gone */ }
    box?.remove();
  }
}

/**
 * Keeps sign-in working on devices with a wrong clock. Supabase sends `expires_at` in server
 * time, and a fast device clock then treats a new session as expired, refreshes it until it is
 * rate limited, and signs the user out. Without `expires_at`, the client counts `expires_in`
 * from its own clock.
 * @module lib/authClock
 */

/**
 * Removes `expires_at` from the address after an OAuth redirect. Call before creating the client.
 * @param {Window} [win]
 */
export function ignoreRedirectExpiry(win = globalThis.window) {
  const hash = win?.location.hash ?? '';
  if (!hash.includes('access_token=') || !hash.includes('expires_at=')) return;
  const params = new URLSearchParams(hash.slice(1));
  params.delete('expires_at');
  const { pathname, search } = win.location;
  win.history.replaceState(win.history.state, '', `${pathname}${search}#${params}`);
}

/**
 * `fetch` that removes `expires_at` from sign-in and token refresh responses.
 * @type {typeof fetch}
 */
export async function clockSafeFetch(input, init) {
  const response = await fetch(input, init);
  if (!response.ok || !/\/auth\/v1\/(token|signup|verify)\b/.test(String(input?.url ?? input))) return response;
  const body = await response.clone().json().catch(() => null);
  if (!body?.expires_at || !body.expires_in) return response;
  delete body.expires_at;
  return new Response(JSON.stringify(body), { status: response.status, headers: response.headers });
}

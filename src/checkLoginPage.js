/**
 * `checkLoginPage`: fetch the public sign-in page with a plain HTTPS request
 * (no browser, no credentials) and check it still has the shape this library
 * expects. Nothing is submitted.
 *
 * The result lists page structure only: field names, script paths and the
 * names of cookies the server set. It never includes a cookie value, a token
 * from the page or the captcha.
 */
const { parseLoginPage } = require('./loginPage');
const { resolvePortal, USER_AGENT } = require('./portal');
const { PortalCompatibilityError, PortalUnreachableError, RateLimitedError, asPortalError } = require('./errors');

const MAX_BODY_CHARS = 2_000_000;
const MAX_REDIRECTS = 3;
const DEFAULT_TIMEOUT_MS = 30_000;

/** Names of the cookies one response sets, from its `Set-Cookie` headers. Values are dropped on the spot. */
function cookieNames(headers) {
  const lines = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  return lines.map((line) => line.split('=')[0].trim()).filter(Boolean);
}

/**
 * @param {object} [options]
 * @param {string} [options.portalUrl] Origin of the portal. Tests point this at a local server.
 * @param {typeof fetch} [options.fetch] Injectable for tests.
 * @param {number} [options.timeoutMs]
 * @returns {Promise<object>} a summary of the page's shape
 */
async function checkLoginPage({ portalUrl, fetch: doFetch = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const portal = resolvePortal(portalUrl);
  let url = new URL(portal.loginUrl);
  const cookies = new Set();

  for (let hop = 0; ; hop += 1) {
    let res;
    try {
      res = await doFetch(url, {
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', 'accept-language': 'en' },
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw asPortalError(err);
    }
    for (const name of cookieNames(res.headers)) cookies.add(name);

    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      if (hop >= MAX_REDIRECTS) throw new PortalCompatibilityError('The portal redirected too many times.');
      const next = new URL(location, url);
      if (next.origin !== portal.origin) throw new PortalCompatibilityError('The portal redirected to another origin; refusing to follow.');
      url = next;
      continue;
    }
    if (res.status === 429) throw new RateLimitedError();
    if (res.status === 502 || res.status === 503 || res.status === 504) throw new PortalUnreachableError(new Error(`HTTP ${res.status}`));
    if (res.status !== 200) throw new PortalCompatibilityError(`The sign-in page answered HTTP ${res.status}.`);

    const text = await res.text();
    if (text.length > MAX_BODY_CHARS) throw new PortalCompatibilityError('The portal returned an unexpectedly large page.');
    const page = parseLoginPage(text, url.href);
    return {
      ok: true,
      url: url.href,
      form_action: page.action.pathname,
      fields: page.fields,
      decoy_fields: page.decoyFieldCount,
      hidden_fields: page.hiddenFieldNames,
      scripts: page.scripts,
      cookies_set: [...cookies].sort(),
    };
  }
}

module.exports = { checkLoginPage, cookieNames };

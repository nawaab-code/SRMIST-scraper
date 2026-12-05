/**
 * Starting the student's own Google Chrome for the sign-in.
 *
 * The sign-in page runs scripts that read the browser (including
 * `navigator.webdriver`) and count mouse and keyboard activity, and it has a
 * captcha. This library does not try to hide that it is automated: it does not
 * change the user agent, mask `navigator.webdriver`, fake input events or
 * touch the page's scripts. It starts a real, visible Chrome by default so the
 * student is present and answers the captcha themselves. Whether the portal
 * accepts an automated browser is something only a real sign-in can show (see
 * docs/portal-notes.md).
 *
 * Each sign-in gets a fresh, empty browser context: nothing is read from or
 * written to a Chrome profile, and everything is discarded on close.
 */
const { BrowserUnavailableError } = require('./errors');

/** Playwright's message when `channel: 'chrome'` finds no Chrome install. */
const CHROME_MISSING = /distribution 'chrome' is not found|Chromium distribution 'chrome'|chrome.*(?:is not installed|not found)|Executable doesn't exist.*chrome/i;

/**
 * Launch options: the installed Google Chrome, visible unless `headless`.
 * Never the bundled Chromium, so a student's own browser is what the portal sees.
 */
function launchOptions({ headless = false } = {}) {
  return { headless, channel: 'chrome' };
}

/**
 * @param {object} [options]
 * @param {import('playwright-core').BrowserType} [options.browserType] Playwright's `chromium`; injectable for tests.
 * @param {boolean} [options.headless] Hide the window. Only sensible when a caller supplies the captcha answer.
 * @param {object} [options.launchOverrides] Extra Playwright launch options (tests).
 * @returns {Promise<import('playwright-core').Browser>}
 */
async function launchBrowser({ browserType, headless = false, launchOverrides = {} } = {}) {
  const type = browserType || require('playwright-core').chromium;
  try {
    return await type.launch({ ...launchOptions({ headless }), ...launchOverrides });
  } catch (err) {
    if (CHROME_MISSING.test(String(err && err.message))) throw new BrowserUnavailableError(err);
    throw err;
  }
}

/**
 * Refuses every request that is not to the portal's own origin (and not a
 * `data:` or `blob:` URL the page makes for itself). The sign-in page loads
 * nothing from other hosts, so this only matters if that changes: a NetID or
 * password must never be sent anywhere else.
 * @returns {Promise<{ blocked: string[] }>} hosts that were refused, for tests and diagnostics
 */
async function restrictToOrigin(context, origin) {
  const state = { blocked: [] };
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) return route.continue();
    let requestOrigin = null;
    try {
      requestOrigin = new URL(url).origin;
    } catch { /* an unparseable URL is refused below */ }
    if (requestOrigin === origin) return route.continue();
    state.blocked.push(requestOrigin || 'unparseable');
    return route.abort('blockedbyclient');
  });
  return state;
}

module.exports = { launchBrowser, launchOptions, restrictToOrigin };

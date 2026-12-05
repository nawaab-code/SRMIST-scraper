/**
 * A signed-in browser session.
 *
 * `createSession` starts Chrome, signs in (see `login.js`) and hands back a
 * `Session` that owns the browser. Always call `close()`: it discards the
 * browser context, cookies and all. Nothing is written to disk.
 *
 * No page behind the sign-in has been seen yet, so the session offers no read
 * helpers; readers (see `readers/index.js`) will use `session.page`.
 */
const { validateCredentials } = require('./credentials');
const { launchBrowser, restrictToOrigin } = require('./browser');
const { signIn } = require('./login');
const { resolvePortal } = require('./portal');

class Session {
  #browser;
  #context;
  #page;
  #closed = false;

  constructor({ browser, context, page, origin }) {
    this.#browser = browser;
    this.#context = context;
    this.#page = page;
    this.origin = origin;
  }

  /** The Playwright page the sign-in ended on. */
  get page() {
    if (this.#closed) throw new Error('The session is closed.');
    return this.#page;
  }

  /** Closes the browser and forgets every cookie. Safe to call twice. */
  async close() {
    if (this.#closed) return;
    this.#closed = true;
    await this.#context.close().catch(() => {});
    await this.#browser.close().catch(() => {});
  }
}

/**
 * Starts Chrome and signs in.
 * @param {object} options
 * @param {{ netid: string, password: string }} options.credentials The student's own NetID and password.
 * @param {'browser' | ((png: Buffer) => Promise<string> | string)} [options.captcha]
 *   `'browser'` (default): the student types the captcha in the visible Chrome window and presses Login.
 *   A function: receives a PNG of the captcha and returns its text.
 * @param {boolean} [options.manualEntry] Type nothing: the student enters the NetID, password and captcha in the window. `credentials` is then not needed. Needs `captcha: 'browser'`.
 * @param {boolean} [options.headless] Hide the window. Not allowed with `captcha: 'browser'`.
 * @param {string} [options.portalUrl] Origin of the portal. Tests point this at a local server; callers should not.
 * @param {object} [options.timings] See `DEFAULT_TIMINGS` in `login.js`.
 * @param {(info: object) => void | Promise<void>} [options.onDiagnostics] Called once with the structure of the page the sign-in landed on (see `reportDiagnostics` in `login.js`), before success or failure is decided. For finding out what the portal does; off by default.
 * @param {import('playwright-core').BrowserType} [options.browserType] Injectable for tests.
 * @returns {Promise<Session>}
 * @throws {ScraperError} see `errors.js`. The browser is closed first.
 */
async function createSession({ credentials, captcha = 'browser', headless = false, portalUrl, timings, browserType, launchOverrides, onDiagnostics, manualEntry = false } = {}) {
  if (manualEntry && captcha !== 'browser') throw new TypeError("manualEntry needs captcha: 'browser', because the student types everything in the window.");
  const valid = manualEntry ? null : validateCredentials(credentials);
  if (captcha === 'browser' && headless) throw new TypeError("captcha: 'browser' needs a visible window; pass a captcha function to run headless.");
  const portal = resolvePortal(portalUrl);

  const browser = await launchBrowser({ browserType, headless, launchOverrides });
  try {
    const context = await browser.newContext();
    await restrictToOrigin(context, portal.origin);
    const page = await context.newPage();
    await signIn(page, { credentials: valid, captcha, loginUrl: portal.loginUrl, timings, onDiagnostics, manualEntry });
    return new Session({ browser, context, page, origin: portal.origin });
  } catch (err) {
    await browser.close().catch(() => {});
    throw err;
  }
}

module.exports = { createSession, Session };

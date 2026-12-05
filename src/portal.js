/**
 * Where the portal is, and how a base address is checked.
 *
 * Callers normally use the defaults. Tests point `portalUrl` at a local fake
 * portal on the loopback interface; nothing else may be plain http.
 */
const { version } = require('../package.json');

const PORTAL_ORIGIN = 'https://sp.srmist.edu.in';
/** The public sign-in page. */
const LOGIN_PATH = '/srmiststudentportal/students/loginManager/youLogin.jsp';
/** What the sign-in form posts to. */
const LOGIN_ACTION_PATH = '/srmiststudentportal/LoginServlet';
/** Says honestly what it is on plain page fetches (the `check` command). A browser sign-in uses the browser's own identity. */
const USER_AGENT = `srmist-scraper/${version} (+https://github.com/nawaab-code/SRMIST-scraper)`;

function isLoopback(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/**
 * @param {string} [portalUrl] Origin of the portal.
 * @returns {{ origin: string, loginUrl: string }}
 * @throws {TypeError} when the origin is not https (loopback excepted)
 */
function resolvePortal(portalUrl = PORTAL_ORIGIN) {
  const base = new URL(portalUrl);
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && isLoopback(base.hostname))) {
    throw new TypeError('The portal must be reached over https.');
  }
  return { origin: base.origin, loginUrl: new URL(LOGIN_PATH, base.origin).href };
}

module.exports = { PORTAL_ORIGIN, LOGIN_PATH, LOGIN_ACTION_PATH, USER_AGENT, resolvePortal, isLoopback };

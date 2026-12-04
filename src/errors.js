/**
 * Errors thrown by the scraper.
 *
 * Every class carries a stable string `code`, so callers can branch on
 * `err.code` without parsing messages or relying on `instanceof` across
 * package copies. Messages are short, neutral descriptions for logs. They
 * never contain a password, a cookie, a captcha answer or text copied from the
 * portal; any text shown to a person is the caller's to write.
 *
 * Besides `code`, errors expose two booleans for retry decisions: `retryable`
 * (trying again later may work) and `rateLimited` (the portal looks like it is
 * turning this connection away, so back off).
 */

/** Stable error codes. */
const ERROR_CODES = Object.freeze({
  INVALID_CREDENTIALS: 'invalid_credentials',
  AUTH_FAILED: 'auth_failed',
  CAPTCHA_UNANSWERED: 'captcha_unanswered',
  PORTAL_CHANGED: 'portal_changed',
  PORTAL_UNREACHABLE: 'portal_unreachable',
  PORTAL_CHALLENGE: 'portal_challenge',
  RATE_LIMITED: 'rate_limited',
  BROWSER_UNAVAILABLE: 'browser_unavailable',
  READER_NOT_IMPLEMENTED: 'reader_not_implemented',
});

class ScraperError extends Error {
  constructor(message, code, { retryable = false, rateLimited = false } = {}) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.retryable = retryable;
    this.rateLimited = rateLimited;
  }
}

/** The caller's credentials are not usable (missing or malformed). Nothing was sent to the portal. */
class InvalidCredentialsError extends ScraperError {
  constructor(message) {
    super(message, ERROR_CODES.INVALID_CREDENTIALS);
  }
}

/**
 * The portal did not sign the student in. The sign-in form has three inputs
 * that can be wrong (NetID, password, captcha) and the portal is assumed not
 * to say which, so this error does not either. Never retried automatically:
 * a failed attempt may count towards a lockout.
 */
class PortalAuthError extends ScraperError {
  constructor(message = 'The portal did not accept the sign-in (NetID, password or captcha).') {
    super(message, ERROR_CODES.AUTH_FAILED);
  }
}

/**
 * The captcha was never answered: no answer was given in time, or the
 * caller's captcha function failed or returned nothing usable. The sign-in form
 * was not submitted.
 */
class CaptchaUnansweredError extends ScraperError {
  constructor(message = 'The captcha was not answered, so the sign-in form was not submitted.') {
    super(message, ERROR_CODES.CAPTCHA_UNANSWERED, { retryable: true });
  }
}

/** The portal returned a page shape the code does not recognise, so its layout has probably changed. */
class PortalCompatibilityError extends ScraperError {
  constructor(message) {
    super(message, ERROR_CODES.PORTAL_CHANGED);
  }
}

/**
 * The sign-in now asks for something this library cannot supply (an extra
 * visible field such as a one-time code), or the page is showing a decoy
 * instead of the real captcha. Nothing is wrong with the credentials.
 */
class PortalChallengeError extends ScraperError {
  constructor(message = 'The sign-in form asks for more than a NetID, a password and its captcha.') {
    super(message, ERROR_CODES.PORTAL_CHALLENGE);
  }
}

/** Google Chrome is not installed (or could not be started), so there is nothing to sign in with. */
class BrowserUnavailableError extends ScraperError {
  constructor(cause) {
    super('Google Chrome could not be started. Install it, then try again.', ERROR_CODES.BROWSER_UNAVAILABLE);
    this.cause = cause;
  }
}

const PORTAL_UNREACHABLE_MESSAGE = 'The portal could not be reached.';

// Connection-level failures: Node socket errors carry a `code`, and undici
// wraps them as `fetch failed` with the socket error as `cause`.
const UNREACHABLE_SOCKET_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
]);

// Playwright reports a failed navigation as a plain Error with a net:: code in the message.
const BROWSER_NETWORK_FAILURE = /net::ERR_(CONNECTION|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|TIMED_OUT|NETWORK|ADDRESS|EMPTY_RESPONSE|SSL|CERT)/;

/**
 * The portal could not be reached at all. `rateLimited` is set on purpose: a
 * refused connection is often a firewall turning this address away, so
 * callers should back off instead of retrying straight away. The original
 * error is kept as `cause`.
 */
class PortalUnreachableError extends ScraperError {
  constructor(cause) {
    super(PORTAL_UNREACHABLE_MESSAGE, ERROR_CODES.PORTAL_UNREACHABLE, { retryable: true, rateLimited: true });
    this.cause = cause;
  }
}

/** The portal answered with a rate-limit status. */
class RateLimitedError extends ScraperError {
  constructor(message = 'The portal is limiting the request rate.') {
    super(message, ERROR_CODES.RATE_LIMITED, { retryable: true, rateLimited: true });
  }
}

/** A reader for this data set has not been written yet (the page behind the login has never been seen). */
class ReaderNotImplementedError extends ScraperError {
  constructor(stage) {
    super(`The "${stage}" reader is not implemented: it needs a signed-in recording of that page.`, ERROR_CODES.READER_NOT_IMPLEMENTED);
    this.stage = stage;
  }
}

function causeChain(err) {
  const out = [];
  for (let e = err, i = 0; e && i < 5; e = e.cause, i += 1) out.push(e);
  return out;
}

/** Returns a PortalUnreachableError for a connection-level failure, otherwise the error unchanged. */
function asPortalError(err) {
  if (err instanceof ScraperError) return err;
  const unreachable = causeChain(err).some((e) => UNREACHABLE_SOCKET_CODES.has(e.code) || BROWSER_NETWORK_FAILURE.test(String(e && e.message)));
  const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
  return unreachable || timedOut ? new PortalUnreachableError(err) : err;
}

module.exports = {
  ERROR_CODES,
  ScraperError,
  InvalidCredentialsError,
  PortalAuthError,
  CaptchaUnansweredError,
  PortalCompatibilityError,
  PortalChallengeError,
  PortalUnreachableError,
  RateLimitedError,
  BrowserUnavailableError,
  ReaderNotImplementedError,
  PORTAL_UNREACHABLE_MESSAGE,
  asPortalError,
};

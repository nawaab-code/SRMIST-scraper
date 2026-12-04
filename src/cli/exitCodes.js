const { ERROR_CODES } = require('../errors');

/** Exit codes of `srmist-scrape`. */
const EXIT = Object.freeze({
  OK: 0,
  FAILED: 1,
  USAGE: 2,
  SIGN_IN_REJECTED: 3,
  PORTAL_CHALLENGE: 4,
  PORTAL_UNREACHABLE: 5,
  PORTAL_CHANGED: 6,
  NOT_IMPLEMENTED: 7,
  BROWSER_UNAVAILABLE: 8,
  CAPTCHA_UNANSWERED: 9,
});

const BY_CODE = {
  [ERROR_CODES.INVALID_CREDENTIALS]: EXIT.USAGE,
  [ERROR_CODES.AUTH_FAILED]: EXIT.SIGN_IN_REJECTED,
  [ERROR_CODES.CAPTCHA_UNANSWERED]: EXIT.CAPTCHA_UNANSWERED,
  [ERROR_CODES.PORTAL_CHALLENGE]: EXIT.PORTAL_CHALLENGE,
  [ERROR_CODES.PORTAL_UNREACHABLE]: EXIT.PORTAL_UNREACHABLE,
  [ERROR_CODES.RATE_LIMITED]: EXIT.PORTAL_UNREACHABLE,
  [ERROR_CODES.PORTAL_CHANGED]: EXIT.PORTAL_CHANGED,
  [ERROR_CODES.READER_NOT_IMPLEMENTED]: EXIT.NOT_IMPLEMENTED,
  [ERROR_CODES.BROWSER_UNAVAILABLE]: EXIT.BROWSER_UNAVAILABLE,
};

/** Exit code for an error `code`; anything unrecognised is a plain failure. */
function exitCodeForErrorCode(code) {
  return BY_CODE[code] ?? EXIT.FAILED;
}

/** Exit code for a result document: the first error decides. */
function exitCodeForResult(result) {
  const first = (result.errors || [])[0];
  return first ? exitCodeForErrorCode(first.code) : EXIT.OK;
}

module.exports = { EXIT, exitCodeForErrorCode, exitCodeForResult };

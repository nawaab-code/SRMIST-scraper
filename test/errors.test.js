const { test } = require('node:test');
const assert = require('node:assert/strict');
const errors = require('../src/errors');

test('every error has a stable code and the retry flags callers rely on', () => {
  const cases = [
    [new errors.InvalidCredentialsError('x'), 'invalid_credentials', false, false],
    [new errors.PortalAuthError(), 'auth_failed', false, false],
    [new errors.CaptchaUnansweredError(), 'captcha_unanswered', true, false],
    [new errors.PortalCompatibilityError('x'), 'portal_changed', false, false],
    [new errors.PortalChallengeError(), 'portal_challenge', false, false],
    [new errors.PortalUnreachableError(new Error('x')), 'portal_unreachable', true, true],
    [new errors.RateLimitedError(), 'rate_limited', true, true],
    [new errors.BrowserUnavailableError(new Error('x')), 'browser_unavailable', false, false],
    [new errors.ReaderNotImplementedError('timetable'), 'reader_not_implemented', false, false],
  ];
  for (const [err, code, retryable, rateLimited] of cases) {
    assert.ok(err instanceof errors.ScraperError);
    assert.equal(err.code, code);
    assert.equal(err.retryable, retryable, code);
    assert.equal(err.rateLimited, rateLimited, code);
    assert.equal(err.name, err.constructor.name);
  }
  assert.deepEqual(Object.values(errors.ERROR_CODES).sort(), cases.map((c) => c[1]).sort());
});

test('asPortalError turns connection failures into portal_unreachable and leaves the rest', () => {
  const socket = Object.assign(new Error('fetch failed'), { cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) });
  assert.equal(errors.asPortalError(socket).code, 'portal_unreachable');
  assert.equal(errors.asPortalError(Object.assign(new Error('t'), { name: 'TimeoutError' })).code, 'portal_unreachable');
  assert.equal(errors.asPortalError(new Error('page.goto: net::ERR_CONNECTION_REFUSED at x')).code, 'portal_unreachable');
  const other = new Error('boom');
  assert.equal(errors.asPortalError(other), other);
  const known = new errors.PortalAuthError();
  assert.equal(errors.asPortalError(known), known);
});

test('messages are fixed text: nothing is copied in from the caller', () => {
  assert.ok(!new errors.BrowserUnavailableError(new Error('secret path /Users/x')).message.includes('/Users'));
  assert.ok(!new errors.PortalUnreachableError(new Error('secret host')).message.includes('secret'));
});

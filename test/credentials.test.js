const { test } = require('node:test');
const assert = require('node:assert/strict');
const util = require('node:util');
const { validateCredentials, MAX_NETID_LENGTH } = require('../src/credentials');
const { InvalidCredentialsError } = require('../src/errors');

const PASSWORD = 'made-up-password-for-tests';

test('accepts a NetID and a password', () => {
  const c = validateCredentials({ netid: 'ab1234', password: PASSWORD });
  assert.equal(c.netid, 'ab1234');
  assert.equal(c.password, PASSWORD);
});

test('drops the mail domain, as the sign-in page asks', () => {
  assert.equal(validateCredentials({ netid: ' ab1234@srmist.edu.in ', password: PASSWORD }).netid, 'ab1234');
  assert.equal(validateCredentials({ netid: 'AB1234@SRMIST.EDU.IN', password: PASSWORD }).netid, 'AB1234');
});

test('refuses a NetID that the page itself would not accept', () => {
  for (const netid of ['', '   ', 'abc def', 'ab-12', 'a@example.test', 'abcdefg', 42, null, undefined]) {
    assert.throws(() => validateCredentials({ netid, password: PASSWORD }), InvalidCredentialsError, String(netid));
  }
  assert.equal(MAX_NETID_LENGTH, 6);
});

test('refuses a missing, empty or oversized password and non-object input', () => {
  for (const password of ['', undefined, 5, 'x'.repeat(257)]) {
    assert.throws(() => validateCredentials({ netid: 'ab1234', password }), InvalidCredentialsError);
  }
  for (const input of [null, undefined, 'ab1234', 7]) assert.throws(() => validateCredentials(input), InvalidCredentialsError);
});

test('the password never shows up in JSON, inspect, string conversion or error messages', () => {
  const c = validateCredentials({ netid: 'ab1234', password: PASSWORD });
  assert.ok(!JSON.stringify(c).includes(PASSWORD));
  assert.ok(!util.inspect(c, { showHidden: true }).includes(PASSWORD));
  assert.ok(!`${util.format('%s %o', c, c)}`.includes(PASSWORD));
  assert.throws(() => Object.defineProperty(c, 'password', { value: 'other' }), TypeError);
  try {
    validateCredentials({ netid: 'not valid!', password: PASSWORD });
  } catch (err) {
    assert.ok(!err.message.includes(PASSWORD));
    assert.ok(!err.message.includes('not valid!'));
  }
});

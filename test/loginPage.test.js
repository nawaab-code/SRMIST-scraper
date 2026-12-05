const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseLoginPage, hasSignInForm } = require('../src/loginPage');
const { PortalChallengeError, PortalCompatibilityError } = require('../src/errors');
const { loginPage, signedInPage } = require('./fixtures/loginPages');

const URL_ = 'https://sp.example.test/srmiststudentportal/students/loginManager/youLogin.jsp';
const page = (options) => loginPage({ action: '/srmiststudentportal/LoginServlet', ...options });

test('describes the form: field names, a decoy input, hidden tokens and scripts', () => {
  const found = parseLoginPage(page(), URL_);
  assert.equal(found.action.href, 'https://sp.example.test/srmiststudentportal/LoginServlet');
  assert.deepEqual(found.fields, { username: 'username', password: 'password', captcha: 'captcha' });
  assert.equal(found.decoyFieldCount, 1);
  assert.deepEqual(found.hiddenFieldNames, ['fpPayload', 'fpToken', 'secureToken']);
  assert.equal(found.captchaImageId, 'secure_captcha');
});

test('the decoy input is found by what it is, so a new random name is still recognised', () => {
  for (let i = 0; i < 5; i += 1) assert.equal(parseLoginPage(page(), URL_).decoyFieldCount, 1);
});

test('a commented-out form is never read as the real one', () => {
  const html = '<!-- <form id="login_form" method="post" action="/evil"><input name="username"><input type="password" name="password"></form> -->';
  assert.throws(() => parseLoginPage(html, URL_), PortalCompatibilityError);
  assert.equal(hasSignInForm(html), false);
});

test('a page without the form, or a signed-in page, is not the sign-in page', () => {
  assert.equal(hasSignInForm(signedInPage), false);
  assert.equal(hasSignInForm(page()), true);
  assert.throws(() => parseLoginPage(signedInPage, URL_), PortalCompatibilityError);
});

test('a missing captcha field or image means the page changed', () => {
  assert.throws(() => parseLoginPage(page({ noCaptcha: true }), URL_), PortalCompatibilityError);
  assert.throws(() => parseLoginPage(page().replace('id="secure_captcha"', 'id="other"'), URL_), PortalCompatibilityError);
});

test('a visible extra field is a challenge this library cannot meet', () => {
  assert.throws(() => parseLoginPage(page({ extraField: 'otp' }), URL_), (err) => err instanceof PortalChallengeError && /otp/.test(err.message));
});

test('the form must post, and only to the portal\'s own servlet', () => {
  assert.throws(() => parseLoginPage(page({ method: 'get' }), URL_), PortalCompatibilityError);
  assert.throws(() => parseLoginPage(page({ action: 'https://other.example.test/srmiststudentportal/LoginServlet' }), URL_), PortalCompatibilityError);
  assert.throws(() => parseLoginPage(page({ action: '/somewhere/else' }), URL_), PortalCompatibilityError);
});

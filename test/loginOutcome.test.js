const { test } = require('node:test');
const assert = require('node:assert/strict');
const { classifyLoginOutcome } = require('../src/loginOutcome');

const BASE = 'https://sp.example.test';
const LOGIN = `${BASE}/srmiststudentportal/students/loginManager/youLogin.jsp`;

test('the sign-in form showing again is a rejection, wherever it shows', () => {
  assert.equal(classifyLoginOutcome({ url: LOGIN, status: 200, hasSignInForm: true }), 'rejected');
  assert.equal(classifyLoginOutcome({ url: `${BASE}/other`, status: 200, hasSignInForm: true }), 'rejected');
});

test('staying on the sign-in page or the servlet without a form is also a rejection', () => {
  assert.equal(classifyLoginOutcome({ url: LOGIN, status: 200, hasSignInForm: false }), 'rejected');
  assert.equal(classifyLoginOutcome({ url: `${BASE}/srmiststudentportal/LoginServlet`, status: 200, hasSignInForm: false }), 'rejected');
});

test('an error status is not a sign-in', () => {
  assert.equal(classifyLoginOutcome({ url: `${BASE}/x`, status: 500, hasSignInForm: false }), 'unexpected');
  assert.equal(classifyLoginOutcome({ url: 'not a url', status: 200, hasSignInForm: false }), 'unexpected');
});

test('a different page with no sign-in form is taken as signed in (an assumption)', () => {
  assert.equal(classifyLoginOutcome({ url: `${BASE}/srmiststudentportal/students/home.jsp`, status: 200, hasSignInForm: false }), 'signed_in');
  assert.equal(classifyLoginOutcome({ url: `${BASE}/x`, status: null, hasSignInForm: false }), 'signed_in');
});

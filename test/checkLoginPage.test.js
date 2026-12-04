const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { checkLoginPage, cookieNames } = require('../src/checkLoginPage');
const { startFakePortal } = require('./helpers/fakePortal');
const { USER_AGENT, resolvePortal } = require('../src/portal');

let portal;
before(async () => { portal = await startFakePortal(); });
after(async () => { await portal.close(); });

test('reads the public page, follows a same-origin redirect and says who it is', async () => {
  const summary = await checkLoginPage({ portalUrl: portal.baseUrl });
  assert.equal(summary.ok, true);
  assert.equal(summary.form_action, '/srmiststudentportal/LoginServlet');
  assert.deepEqual(summary.cookies_set, ['JSESSIONID']);
  assert.equal(summary.decoy_fields, 1);
  const request = portal.requests.find((r) => r.path.includes('youLogin'));
  assert.equal(request.userAgent, USER_AGENT);
  assert.match(request.userAgent, /^srmist-scraper\//);
  assert.equal(request.cookie, '');
});

test('the summary holds structure only: no cookie value, token or captcha', async () => {
  const text = JSON.stringify(await checkLoginPage({ portalUrl: portal.baseUrl }));
  for (const secret of ['fake-session', 'fake-secure-token', 'fake-challenge', 'xK3pQ9']) assert.ok(!text.includes(secret), secret);
});

test('only plain http on the loopback interface is allowed besides https', () => {
  assert.throws(() => resolvePortal('http://sp.example.test'), TypeError);
  assert.equal(resolvePortal('http://127.0.0.1:8080').origin, 'http://127.0.0.1:8080');
  assert.equal(resolvePortal().origin, 'https://sp.srmist.edu.in');
});

test('a redirect to another origin is refused', async () => {
  const fetch = async () => new Response('', { status: 302, headers: { location: 'https://other.example.test/x' } });
  await assert.rejects(checkLoginPage({ portalUrl: portal.baseUrl, fetch }), { code: 'portal_changed' });
});

test('statuses map to the right errors', async () => {
  const answer = (status) => async () => new Response('x', { status });
  await assert.rejects(checkLoginPage({ portalUrl: portal.baseUrl, fetch: answer(429) }), { code: 'rate_limited' });
  await assert.rejects(checkLoginPage({ portalUrl: portal.baseUrl, fetch: answer(503) }), { code: 'portal_unreachable' });
  await assert.rejects(checkLoginPage({ portalUrl: portal.baseUrl, fetch: answer(404) }), { code: 'portal_changed' });
});

test('a refused connection is portal_unreachable and a changed page is portal_changed', async () => {
  const dead = await startFakePortal();
  const url = dead.baseUrl;
  await dead.close();
  await assert.rejects(checkLoginPage({ portalUrl: url, timeoutMs: 3_000 }), { code: 'portal_unreachable' });
  const changed = async () => new Response('<html><body>nothing here</body></html>', { status: 200 });
  await assert.rejects(checkLoginPage({ portalUrl: portal.baseUrl, fetch: changed }), { code: 'portal_changed' });
});

test('cookieNames keeps names only', () => {
  const headers = new Headers();
  headers.append('set-cookie', 'JSESSIONID=abc123; Path=/; Secure; HttpOnly');
  headers.append('set-cookie', 'other=zzz');
  assert.deepEqual(cookieNames(headers), ['JSESSIONID', 'other']);
  assert.deepEqual(cookieNames(new Headers()), []);
});

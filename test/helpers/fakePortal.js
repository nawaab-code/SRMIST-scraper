/**
 * A local fake portal for tests: a plain HTTP server on 127.0.0.1 that serves
 * made-up pages. How it answers a sign-in (success redirects to a home page,
 * failure shows the form again) is an ASSUMPTION used to exercise the client,
 * not a description of the real portal.
 */
const http = require('node:http');
const {
  FAKE_NETID, FAKE_PASSWORD, FAKE_CAPTCHA, loginPage, signedInPage, captchaSvg,
} = require('../fixtures/loginPages');

const LOGIN = '/srmiststudentportal/students/loginManager/youLogin.jsp';
const SERVLET = '/srmiststudentportal/LoginServlet';
const HOME = '/srmiststudentportal/students/home.jsp';

/**
 * @param {object} [options]
 * @param {object} [options.page] Options for `loginPage`.
 * @param {'rerender'|'error500'|'limited'|'errorpage'} [options.onFailure]
 */
async function startFakePortal({ page = {}, onFailure = 'rerender' } = {}) {
  const requests = [];
  const posts = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      requests.push({ method: req.method, path: req.url, userAgent: req.headers['user-agent'], host: req.headers.host, cookie: req.headers.cookie || '' });
      const send = (status, text, headers = {}) => {
        res.writeHead(status, { 'content-type': 'text/html; charset=UTF-8', 'cache-control': 'no-store', ...headers });
        res.end(text);
      };
      const path = req.url.split('?')[0];

      if (req.method === 'GET' && (path === LOGIN || path === '/srmiststudentportal/')) {
        if (path !== LOGIN) return send(302, '', { location: LOGIN });
        return send(200, loginPage(page), { 'set-cookie': 'JSESSIONID=fake-session; Path=/srmiststudentportal; Secure; HttpOnly' });
      }
      if (req.method === 'GET' && path === '/srmiststudentportal/SCaptchaServlet') {
        return send(200, captchaSvg, { 'content-type': 'image/svg+xml' });
      }
      if (req.method === 'POST' && path === SERVLET) {
        const form = new URLSearchParams(body);
        const decoyFilled = [...form.entries()].some(([name, value]) => name.startsWith('ph_') && value !== '');
        const telemetry = JSON.parse(form.get('telemetry') || '{}');
        posts.push({
          netid: form.get('username'),
          passwordMatches: form.get('password') === FAKE_PASSWORD,
          captcha: form.get('captcha'),
          decoyFilled,
          names: [...form.keys()],
          telemetry,
          userAgent: req.headers['user-agent'],
        });
        const ok = form.get('username') === FAKE_NETID && form.get('password') === FAKE_PASSWORD && form.get('captcha') === FAKE_CAPTCHA && !decoyFilled;
        if (ok) return send(302, '', { location: HOME });
        if (onFailure === 'error500') return send(500, '<h1>Server error</h1>');
        if (onFailure === 'limited') return send(429, 'slow down');
        if (onFailure === 'errorpage') return send(200, '<html><body><h1>Invalid request</h1></body></html>');
        return send(200, loginPage({ ...page, error: 'Invalid login.' }));
      }
      if (req.method === 'GET' && path === HOME) return send(200, signedInPage);
      if (path === '/leave') return send(302, '', { location: 'http://other.invalid/x' });
      return send(404, 'not found');
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    baseUrl,
    requests,
    posts,
    close: () => new Promise((resolve) => { server.closeAllConnections?.(); server.close(resolve); }),
  };
}

module.exports = { startFakePortal, LOGIN, SERVLET, HOME };

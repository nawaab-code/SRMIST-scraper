const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PassThrough } = require('node:stream');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { main, parseArgs, HELP } = require('../src/cli/main');
const { EXIT, exitCodeForResult, exitCodeForErrorCode } = require('../src/cli/exitCodes');
const { parseCredentialsJson, promptForCaptcha } = require('../src/cli/input');
const { PortalAuthError, CaptchaUnansweredError } = require('../src/errors');
const { STAGES } = require('../src/readers');

const PASSWORD = 'made-up-password-for-tests';

function harness({ stdinText = JSON.stringify({ netid: 'ab1234', password: PASSWORD }), isTTY = false, lib = {}, ...env } = {}) {
  const stdin = new PassThrough();
  stdin.isTTY = isTTY;
  stdin.end(stdinText);
  const out = [];
  const err = [];
  const stdout = { write: (t) => { out.push(t); } };
  const stderr = { write: (t) => { err.push(t); } };
  const full = { IMPLEMENTED: new Set(), ...lib };
  return { env: { stdin, stdout, stderr, lib: full, ...env }, out, err, text: () => out.join('') + err.join('') };
}

test('parseArgs reads commands, stages and options, and refuses the rest', () => {
  assert.deepEqual(parseArgs(['scrape', '--stage', 'dashboard,academics', '--stage=calendar', '--pretty']).stages, ['dashboard', 'academics', 'calendar']);
  assert.equal(parseArgs(['login']).captcha, 'browser');
  assert.equal(parseArgs(['login']).diagnose, false);
  assert.equal(parseArgs(['login', '--diagnose']).diagnose, true);
  assert.equal(parseArgs(['login', '--captcha=prompt', '--show-browser']).showBrowser, true);
  for (const bad of [['--bogus'], ['login', 'extra'], ['scrape', '--stage'], ['login', '--captcha'], ['login', '--captcha', 'solve']]) assert.ok(parseArgs(bad).error, bad.join(' '));
});

test('--help and --version print and succeed; no command is a usage error', async () => {
  const h = harness();
  assert.equal(await main(['--help'], h.env), EXIT.OK);
  assert.equal(h.out.join(''), HELP);
  const v = harness();
  assert.equal(await main(['--version'], v.env), EXIT.OK);
  assert.match(v.out.join(''), /^\d+\.\d+\.\d+\n$/);
  assert.equal(await main([], harness().env), EXIT.USAGE);
  assert.equal(await main(['frobnicate'], harness().env), EXIT.USAGE);
  assert.equal(await main(['scrape', '--stage', 'nope'], harness().env), EXIT.USAGE);
});

test('the help says the captcha is the student\'s to answer and names every exit code', () => {
  assert.match(HELP, /You answer it, the program never does/);
  assert.match(HELP, /srmist-scrape/);
  for (const code of Object.values(EXIT)) assert.match(HELP, new RegExp(`\\b${code}\\b`));
});

test('--diagnose sends the library a callback that prints to stderr, and is off otherwise', async () => {
  let seen;
  const make = () => ({ createSession: async (options) => { seen = options; return { close: async () => {} }; } });
  const off = harness({ lib: make() });
  await main(['login'], off.env);
  assert.equal(seen.onDiagnostics, undefined);
  const on = harness({ lib: make() });
  await main(['login', '--diagnose'], on.env);
  seen.onDiagnostics({ classified_as: 'rejected' });
  assert.match(on.err.join(''), /^diagnostics: \{"classified_as":"rejected"\}\n$/);
});

test('check prints the page summary as JSON and sends no credentials', async () => {
  const h = harness({ stdinText: 'must not be read', lib: { checkLoginPage: async () => ({ ok: true }) } });
  assert.equal(await main(['check'], h.env), EXIT.OK);
  assert.equal(h.out.join(''), '{"ok":true}\n');
});

test('login passes the credentials and a browser-mode captcha to the library, then closes the session', async () => {
  let closed = false;
  let seen;
  const h = harness({ lib: { createSession: async (options) => { seen = options; return { close: async () => { closed = true; } }; } } });
  assert.equal(await main(['login'], h.env), EXIT.OK);
  assert.equal(seen.credentials.netid, 'ab1234');
  assert.equal(seen.captcha, 'browser');
  assert.equal(seen.headless, false);
  assert.equal(closed, true);
  assert.equal(h.out.join(''), '{"ok":true}\n');
  assert.ok(!h.text().includes(PASSWORD));
});

test('--manual-entry reads no credentials and asks the library to type nothing; it is for login in the window only', async () => {
  let seen;
  const h = harness({ lib: { createSession: async (options) => { seen = options; return { close: async () => {} }; } } });
  assert.equal(await main(['login', '--manual-entry'], h.env), EXIT.OK);
  assert.equal(seen.manualEntry, true);
  assert.equal(seen.credentials, undefined);
  assert.equal(seen.captcha, 'browser');
  for (const bad of [['scrape', '--manual-entry'], ['check', '--manual-entry'], ['login', '--manual-entry', '--captcha', 'prompt']]) {
    const g = harness({ isTTY: true });
    assert.equal(await main(bad, g.env), EXIT.USAGE, bad.join(' '));
  }
});

test('prompt mode needs a terminal, and --show-browser means nothing without it', async () => {
  const piped = harness();
  assert.equal(await main(['login', '--captcha', 'prompt'], piped.env), EXIT.USAGE);
  assert.match(piped.err.join(''), /needs a terminal/);
  const useless = harness({ isTTY: true });
  assert.equal(await main(['login', '--show-browser'], useless.env), EXIT.USAGE);
});

test('errors become messages without secrets and the matching exit codes', async () => {
  const cases = [
    [new PortalAuthError(), EXIT.SIGN_IN_REJECTED],
    [new CaptchaUnansweredError(), EXIT.CAPTCHA_UNANSWERED],
  ];
  for (const [error, code] of cases) {
    const h = harness({ lib: { createSession: async () => { throw error; } } });
    assert.equal(await main(['login'], h.env), code);
    assert.match(h.err.join(''), new RegExp(error.code));
    assert.ok(!h.text().includes(PASSWORD));
  }
  const unknown = harness({ lib: { createSession: async () => { throw new Error(`boom ${PASSWORD}`); } } });
  assert.equal(await main(['login'], unknown.env), EXIT.FAILED);
  assert.ok(!unknown.text().includes(PASSWORD));
  const badInput = harness({ stdinText: 'not json' });
  assert.equal(await main(['login'], badInput.env), EXIT.USAGE);
});

test('scrape with no reader asks for nothing: no credentials are read and the result lists reader_not_implemented', async () => {
  const lib = { scrape: async (options) => ({ schema_version: 0, errors: STAGES.map((stage) => ({ stage, code: 'reader_not_implemented', message: 'x' })), seen: options.credentials }) };
  const h = harness({ stdinText: 'must not be read', lib });
  assert.equal(await main(['scrape'], h.env), EXIT.NOT_IMPLEMENTED);
  const result = JSON.parse(h.out.join(''));
  assert.equal(result.seen, undefined);
  assert.equal(result.errors.length, STAGES.length);
});

test('exit codes follow the first error in a result', () => {
  assert.equal(exitCodeForResult({ errors: [] }), EXIT.OK);
  assert.equal(exitCodeForResult({ errors: [{ code: 'auth_failed' }, { code: 'portal_changed' }] }), EXIT.SIGN_IN_REJECTED);
  assert.equal(exitCodeForErrorCode('browser_unavailable'), EXIT.BROWSER_UNAVAILABLE);
  assert.equal(exitCodeForErrorCode('never_heard_of_it'), EXIT.FAILED);
});

test('piped credentials: only a JSON object with the two fields; the error never echoes the input', () => {
  assert.deepEqual(parseCredentialsJson('{"netid":"ab1234","password":"x"}'), { netid: 'ab1234', password: 'x' });
  for (const bad of ['', 'nope', '[]', '5', 'null']) assert.throws(() => parseCredentialsJson(bad), { code: 'invalid_credentials' });
  try { parseCredentialsJson(`{"password":"${PASSWORD}"`); } catch (e) { assert.ok(!e.message.includes(PASSWORD)); }
});

test('the captcha prompt saves the picture privately, says where, and deletes it afterwards', async () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'srmist-test-'));
  try {
    const stdin = new PassThrough();
    stdin.isTTY = true;
    let picturePath;
    let mode;
    const stderr = new PassThrough();
    stderr.on('data', (chunk) => {
      const m = /captcha picture is at (.+)\n/.exec(String(chunk));
      if (m) { picturePath = m[1]; mode = fs.statSync(picturePath).mode & 0o777; setImmediate(() => stdin.write('xK3pQ9\n')); }
    });
    const answer = await promptForCaptcha({ stdin, stderr, tmpdir: tmp })(Buffer.from([0x89, 0x50]));
    assert.equal(answer, 'xK3pQ9');
    assert.equal(mode, 0o600);
    assert.ok(picturePath.startsWith(tmp));
    assert.equal(fs.existsSync(picturePath), false);
    assert.deepEqual(fs.readdirSync(tmp), [], 'nothing is left behind');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('the real binary prints help and exits 0, and refuses unknown commands with 2', () => {
  const bin = path.join(__dirname, '..', 'bin', 'srmist-scrape.js');
  assert.match(execFileSync(process.execPath, [bin, '--help'], { encoding: 'utf8' }), /srmist-scrape/);
  assert.throws(() => execFileSync(process.execPath, [bin, 'nope'], { stdio: 'pipe' }), (err) => err.status === 2);
});

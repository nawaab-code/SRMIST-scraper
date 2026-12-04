const { test } = require('node:test');
const assert = require('node:assert/strict');
const { scrape, SCHEMA_VERSION } = require('../src/scrape');
const { STAGES, IMPLEMENTED, readers } = require('../src/readers');
const { PortalAuthError } = require('../src/errors');
const { validate } = require('./helpers/schemas');
const docs = require('./fixtures/documents');

const credentials = { netid: 'ab1234', password: 'made-up-password-for-tests' };
const countingOpen = (fake) => {
  const calls = [];
  const open = async (options) => { calls.push(options); if (fake instanceof Error) throw fake; return fake; };
  return { open, calls };
};

test('every stage is a placeholder today, and the registry says so', async () => {
  assert.equal(IMPLEMENTED.size, 0);
  for (const stage of STAGES) await assert.rejects(readers[stage]({}), { code: 'reader_not_implemented', stage });
});

test('a run that could read nothing never signs in, so no captcha is asked for', async () => {
  const { open, calls } = countingOpen(null);
  const result = await scrape({ credentials, createSession: open });
  assert.equal(calls.length, 0);
  assert.equal(result.schema_version, SCHEMA_VERSION);
  assert.deepEqual(result.errors.map((e) => [e.stage, e.code]), STAGES.map((s) => [s, 'reader_not_implemented']));
  validate('result', result);
});

test('unknown stages are a programming mistake and throw', async () => {
  await assert.rejects(scrape({ credentials, stages: ['nope'] }), TypeError);
});

test('with a reader in place it signs in once, reads, closes the session and keeps going past a failing stage', async () => {
  let closed = 0;
  const session = { close: async () => { closed += 1; } };
  const { open, calls } = countingOpen(session);
  const result = await scrape({
    credentials,
    stages: ['dashboard', 'academics', 'timetable'],
    session: { captcha: 'browser' },
    createSession: open,
    implemented: new Set(['dashboard', 'academics']),
    readers: {
      dashboard: async () => docs.dashboard,
      academics: async () => { throw new Error('page text with a secret'); },
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].credentials, credentials);
  assert.equal(calls[0].captcha, 'browser');
  assert.equal(closed, 1);
  assert.deepEqual(result.dashboard, docs.dashboard);
  assert.deepEqual(result.errors.map((e) => [e.stage, e.code]), [['timetable', 'reader_not_implemented'], ['academics', 'unknown']]);
  assert.ok(!JSON.stringify(result.errors).includes('secret'), 'unexpected error text is never passed on');
  validate('result', result);
});

test('a sign-in failure is the only error reported, and is a login error', async () => {
  const { open } = countingOpen(new PortalAuthError());
  const result = await scrape({ credentials, stages: ['dashboard', 'timetable'], createSession: open, implemented: new Set(['dashboard']) });
  assert.deepEqual(result.errors, [{ stage: 'login', code: 'auth_failed', message: new PortalAuthError().message }]);
  validate('result', result);
});

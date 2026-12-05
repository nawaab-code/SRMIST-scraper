/**
 * `scrape`: one sign-in, the chosen stages, one result document.
 *
 * It never throws for a portal problem. A failure is recorded in the
 * document's `errors` (`stage` says where) and that data set is left out, so
 * one broken stage does not discard the others. Only a programming mistake
 * (an unknown stage name) throws.
 *
 * It signs in only when at least one chosen stage has a real reader. Signing
 * in costs the student a captcha, so a run that could read nothing does not
 * ask for one.
 */
const { createSession } = require('./session');
const { STAGES, IMPLEMENTED, readers } = require('./readers');
const { ScraperError, ReaderNotImplementedError } = require('./errors');

/** Version of the result document. 0 means every schema is still a draft. */
const SCHEMA_VERSION = 0;

function describeError(stage, err) {
  if (err instanceof ScraperError) return { stage, code: err.code, message: err.message };
  // An unexpected error is reported without its message, which could carry portal text.
  return { stage, code: 'unknown', message: 'An unexpected error occurred.' };
}

/**
 * @param {object} options
 * @param {{ netid: string, password: string }} options.credentials
 * @param {string[]} [options.stages] Which data sets to read. Defaults to all of them.
 * @param {object} [options.session] Options for `createSession` (captcha, headless, portalUrl, timings).
 * @param {typeof createSession} [options.createSession] Injectable for tests.
 * @param {Record<string, Function>} [options.readers] Injectable for tests.
 * @param {Set<string>} [options.implemented] Injectable for tests.
 * @returns {Promise<object>} A document that validates against `schema/result.schema.json`.
 */
async function scrape({
  credentials, stages = STAGES, session: sessionOptions = {}, createSession: open = createSession, readers: use = readers, implemented = IMPLEMENTED,
} = {}) {
  const unknown = stages.filter((stage) => !STAGES.includes(stage));
  if (unknown.length) throw new TypeError(`Unknown stage: ${unknown.join(', ')}`);

  const result = { schema_version: SCHEMA_VERSION, errors: [] };
  const readable = stages.filter((stage) => implemented.has(stage));
  for (const stage of stages) {
    if (!implemented.has(stage)) result.errors.push(describeError(stage, new ReaderNotImplementedError(stage)));
  }
  if (readable.length === 0) return result;

  let session;
  try {
    session = await open({ ...sessionOptions, credentials });
  } catch (err) {
    result.errors.length = 0;
    result.errors.push(describeError('login', err));
    return result;
  }
  try {
    for (const stage of readable) {
      try {
        result[stage] = await use[stage](session);
      } catch (err) {
        result.errors.push(describeError(stage, err));
      }
    }
  } finally {
    await session.close();
  }
  return result;
}

module.exports = { scrape, SCHEMA_VERSION, describeError };

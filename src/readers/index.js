/**
 * Readers for the pages behind the login: one per data set.
 *
 * Each reader takes a signed-in `Session` and returns the data set that its
 * schema in `schema/` describes. A reader exists only for a page that has been
 * recorded from the real portal; the others throw `ReaderNotImplementedError`
 * because this project does not guess at markup it has not seen.
 *
 * Nobody has signed in yet, so every reader here is a placeholder.
 *
 * To build one: record the page on your own machine, write a pure parser in
 * `src/parse/` (HTML in, data out) with a hand-made fixture of the page's
 * shape, check it against the schema, then register it here and add its stage
 * to `IMPLEMENTED`.
 */
const { ReaderNotImplementedError } = require('../errors');

/** Stage names, in the order a scrape runs them. Each is also the key of its data in a result document. */
const STAGES = Object.freeze(['dashboard', 'academics', 'timetable', 'calendar', 'academic_history']);

/** Stages that have a real reader. Empty until a signed-in page has been recorded. */
const IMPLEMENTED = Object.freeze(new Set());

const notImplemented = (stage) => async () => {
  throw new ReaderNotImplementedError(stage);
};

/** @type {Record<string, (session: import('../session').Session) => Promise<unknown>>} */
const readers = Object.freeze(Object.fromEntries(STAGES.map((stage) => [stage, notImplemented(stage)])));

module.exports = { STAGES, IMPLEMENTED, readers };

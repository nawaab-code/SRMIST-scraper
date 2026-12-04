/**
 * srmist-scraper: read a student's own records from the SRM Institute of
 * Science and Technology student portal with their own credentials.
 *
 * Status: early draft. Only the sign-in is built; every page behind it is
 * unseen (see README.md). Main entry points are `createSession` (one sign-in,
 * then a browser page), `scrape` (one sign-in, chosen stages, one result
 * document) and `checkLoginPage` (no credentials, no browser).
 */
const { createSession, Session } = require('./session');
const { scrape, SCHEMA_VERSION } = require('./scrape');
const { checkLoginPage } = require('./checkLoginPage');
const { STAGES, IMPLEMENTED, readers } = require('./readers');
const { validateCredentials } = require('./credentials');
const { parseLoginPage, hasSignInForm } = require('./loginPage');
const { classifyLoginOutcome } = require('./loginOutcome');
const { PORTAL_ORIGIN } = require('./portal');
const errors = require('./errors');

module.exports = {
  // Main API
  createSession,
  scrape,
  checkLoginPage,
  Session,
  STAGES,
  IMPLEMENTED,
  SCHEMA_VERSION,
  PORTAL_ORIGIN,
  validateCredentials,
  // Readers (all placeholders: no signed-in page has been seen)
  readers,
  // Pure helpers
  parseLoginPage,
  hasSignInForm,
  classifyLoginOutcome,
  // Errors
  ...errors,
};

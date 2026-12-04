/**
 * What happened after the sign-in form was submitted.
 *
 * ASSUMED, not observed: nobody has signed in yet, so what the portal does on
 * success and on failure is a guess. The rules are the most cautious ones
 * that fit what any form post can do:
 *
 *  - the sign-in form is on the page again   -> rejected (wrong NetID,
 *    password or captcha; the portal is assumed not to say which);
 *  - an error status                         -> not a sign-in at all;
 *  - still on the sign-in page or its servlet-> rejected;
 *  - anything else                           -> signed in.
 *
 * "Anything else" is the weak spot: an error page that has no form would count
 * as success. Replace this with the real landing page's markers once a signed-in
 * recording exists.
 */
const { LOGIN_PATH, LOGIN_ACTION_PATH } = require('./portal');

/**
 * @param {{ url: string, status: number | null, hasSignInForm: boolean }} observed
 * @returns {'signed_in' | 'rejected' | 'unexpected'}
 */
function classifyLoginOutcome({ url, status, hasSignInForm }) {
  if (hasSignInForm) return 'rejected';
  if (typeof status === 'number' && status >= 400) return 'unexpected';
  let path = '';
  try {
    path = new URL(url).pathname;
  } catch {
    return 'unexpected';
  }
  if (path === LOGIN_PATH || path === LOGIN_ACTION_PATH) return 'rejected';
  return 'signed_in';
}

module.exports = { classifyLoginOutcome };

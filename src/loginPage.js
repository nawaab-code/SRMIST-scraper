/**
 * Reads the public sign-in page (see docs/portal-notes.md for what it looks
 * like and how this was observed).
 *
 * `parseLoginPage` finds the sign-in form and describes it. It is used by the
 * `check` command and by tests; the browser sign-in itself lets the page's own
 * scripts build the submission and only fills the visible fields.
 *
 * It is deliberately strict about surprises: if the form has grown a visible
 * field this code does not know (a one-time code, say), it throws
 * `PortalChallengeError` instead of describing a form it does not understand.
 *
 * The page randomises some names on every load (a decoy input, two hidden
 * tokens added on submit), so none of those names is ever hard coded: the
 * decoy is recognised by what it is, a text input that a person cannot reach
 * (`tabindex="-1"`).
 */
const { extractForms, extractScriptSources } = require('./html');
const { PortalChallengeError, PortalCompatibilityError } = require('./errors');
const { LOGIN_ACTION_PATH } = require('./portal');

const USERNAME_FIELD = 'username';
const PASSWORD_FIELD = 'password';
const CAPTCHA_FIELD = 'captcha';
const FORM_ID = 'login_form';
const CAPTCHA_IMAGE_ID = 'secure_captcha';
const KNOWN_VISIBLE = new Set([USERNAME_FIELD, PASSWORD_FIELD, CAPTCHA_FIELD]);
const NON_VISIBLE_TYPES = new Set(['hidden', 'submit', 'button', 'image', 'reset']);

const isSignInForm = (form) => form.fields.some((f) => f.type === 'password' && f.name === PASSWORD_FIELD)
  && form.fields.some((f) => f.name === USERNAME_FIELD);

/** True when the page contains the sign-in form. A signed-in page does not; a rejected sign-in is assumed to show it again. */
function hasSignInForm(html) {
  return extractForms(html).some(isSignInForm);
}

/**
 * @param {string} html The page's HTML.
 * @param {string} pageUrl Where it was fetched from; resolves a relative form action.
 * @returns {{
 *   action: URL,
 *   fields: { username: string, password: string, captcha: string },
 *   captchaImageId: string,
 *   decoyFieldCount: number,
 *   hiddenFieldNames: string[],
 *   scripts: string[],
 * }}
 * @throws {PortalCompatibilityError} no usable sign-in form was found
 * @throws {PortalChallengeError} the form asks for more than NetID, password and captcha
 */
function parseLoginPage(html, pageUrl) {
  const candidates = extractForms(html).filter(isSignInForm);
  if (candidates.length === 0) throw new PortalCompatibilityError('The page has no NetID and password sign-in form.');
  const form = candidates.find((f) => f.attrs.id === FORM_ID) || candidates[0];

  if ((form.attrs.method || 'get').toUpperCase() !== 'POST') throw new PortalCompatibilityError('The sign-in form does not post.');
  let action;
  try {
    action = new URL(form.attrs.action || pageUrl, pageUrl);
  } catch {
    throw new PortalCompatibilityError('The sign-in form has an unreadable action.');
  }
  if (action.origin !== new URL(pageUrl).origin) throw new PortalCompatibilityError('The sign-in form posts to another origin.');
  if (action.pathname !== LOGIN_ACTION_PATH) throw new PortalCompatibilityError('The sign-in form posts somewhere new.');

  const named = form.fields.filter((f) => f.name);
  if (!named.some((f) => f.name === CAPTCHA_FIELD)) throw new PortalCompatibilityError('The sign-in form has no captcha field.');
  if (!/<img\b[^>]*\bid\s*=\s*["']?secure_captcha\b/i.test(html)) throw new PortalCompatibilityError('The page has no captcha image.');

  let decoyFieldCount = 0;
  const surprises = [];
  const hiddenFieldNames = [];
  for (const field of named) {
    if (field.type === 'hidden') hiddenFieldNames.push(field.name);
    else if (NON_VISIBLE_TYPES.has(field.type) || KNOWN_VISIBLE.has(field.name)) continue;
    else if (field.attrs.tabindex === '-1') decoyFieldCount += 1;
    else surprises.push(field.name);
  }
  if (surprises.length) {
    // Field names are page structure, not personal data, so they are safe to report.
    throw new PortalChallengeError(`The sign-in form has extra fields: ${surprises.join(', ')}.`);
  }

  return {
    action,
    fields: { username: USERNAME_FIELD, password: PASSWORD_FIELD, captcha: CAPTCHA_FIELD },
    captchaImageId: CAPTCHA_IMAGE_ID,
    decoyFieldCount,
    hiddenFieldNames,
    scripts: extractScriptSources(html),
  };
}

module.exports = {
  parseLoginPage, hasSignInForm, USERNAME_FIELD, PASSWORD_FIELD, CAPTCHA_FIELD, FORM_ID, CAPTCHA_IMAGE_ID,
};

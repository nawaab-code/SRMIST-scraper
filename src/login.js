/**
 * The sign-in, in the student's own Chrome.
 *
 * What it does, in order:
 *  1. opens the public sign-in page and waits for the page's own scripts to
 *     load the captcha image;
 *  2. refuses to go on if the page shows a decoy captcha instead (see below);
 *  3. types the NetID and password into the two visible fields;
 *  4. gets the captcha answer from the student. Either the student types it
 *     in the visible Chrome window and presses Login (`captcha: 'browser'`), or
 *     the caller's function is handed a PNG of the captcha and returns the
 *     text (`captcha: async (png) => 'abc123'`), for example after showing it
 *     to the student;
 *  5. classifies where the form post landed (`loginOutcome.js`).
 *
 * It does not solve the captcha, does not read the page's scripts or tokens,
 * does not touch the hidden decoy input and does not retry. A failed attempt
 * is reported once and is the student's to repeat.
 *
 * Nothing is logged. Neither the password nor the captcha answer is kept
 * after it is typed into the page.
 */
const {
  CaptchaUnansweredError, PortalAuthError, PortalChallengeError, PortalCompatibilityError, RateLimitedError, asPortalError,
} = require('./errors');
const { LOGIN_ACTION_PATH } = require('./portal');
const { classifyLoginOutcome } = require('./loginOutcome');
const { USERNAME_FIELD, PASSWORD_FIELD, CAPTCHA_FIELD, FORM_ID, CAPTCHA_IMAGE_ID } = require('./loginPage');

/** Waits (ms). `pageMs`: loading the page and the captcha. `studentMs`: how long a student has to answer in the window. `outcomeMs`: the portal's reply to the post. */
const DEFAULT_TIMINGS = Object.freeze({ pageMs: 30_000, studentMs: 300_000, outcomeMs: 30_000 });

const FORM = `#${FORM_ID}`;
const sel = {
  form: FORM,
  username: `${FORM} input[name="${USERNAME_FIELD}"]`,
  password: `${FORM} input[name="${PASSWORD_FIELD}"]`,
  captcha: `${FORM} input[name="${CAPTCHA_FIELD}"]`,
  captchaImage: `#${CAPTCHA_IMAGE_ID}`,
  submit: `${FORM} button[type="submit"]`,
};

const isLoginPost = (request) => request.method() === 'POST' && new URL(request.url()).pathname === LOGIN_ACTION_PATH;

/**
 * Opens the sign-in page and waits until the real captcha image is showing.
 * The page loads the captcha with a script and shows it from a `blob:` URL. If
 * the page instead shows an inline `data:` image, it is showing a decoy (the
 * page does that when it thinks it is on a look-alike site), so this stops.
 */
async function openLoginPage(page, loginUrl, timings) {
  let response;
  try {
    response = await page.goto(loginUrl, { waitUntil: 'domcontentloaded', timeout: timings.pageMs });
  } catch (err) {
    throw asPortalError(err);
  }
  if (response && response.status() === 429) throw new RateLimitedError();
  if (response && response.status() >= 500) throw new PortalCompatibilityError(`The sign-in page answered HTTP ${response.status()}.`);
  try {
    await page.waitForSelector(sel.form, { timeout: timings.pageMs });
  } catch {
    throw new PortalCompatibilityError('The page has no sign-in form.');
  }
  try {
    await page.waitForFunction(
      (selector) => {
        const img = document.querySelector(selector);
        return Boolean(img && /^(blob:|data:)/.test(img.getAttribute('src') || '') && img.complete && img.naturalWidth > 0);
      },
      sel.captchaImage,
      { timeout: timings.pageMs },
    );
  } catch {
    throw new PortalCompatibilityError('The captcha image did not load.');
  }
  const src = await page.getAttribute(sel.captchaImage, 'src');
  if (!src.startsWith('blob:')) {
    throw new PortalChallengeError('The page is showing a decoy captcha instead of the real one, so it was not used.');
  }
}

/** A PNG of the captcha as the student would see it. */
const captchaPng = (page) => page.locator(sel.captchaImage).screenshot({ type: 'png' });

/** Types a visible field the way `fill` does: in one step, into the field the student sees. */
const fillField = (page, selector, value) => page.fill(selector, value);

/**
 * @param {import('playwright-core').Page} page A page on a fresh context.
 * @param {object} options
 * @param {{ netid: string, password: string }} options.credentials Already validated.
 * @param {'browser' | ((png: Buffer) => Promise<string> | string)} options.captcha
 * @param {string} options.loginUrl
 * @param {Partial<typeof DEFAULT_TIMINGS>} [options.timings]
 * @returns {Promise<void>} resolves once the portal accepted the sign-in
 */
async function signIn(page, { credentials, captcha, loginUrl, timings: timingOverrides }) {
  const timings = { ...DEFAULT_TIMINGS, ...timingOverrides };
  // The status of the page now showing: the last main-frame document response, after any redirects.
  const landing = { status: null };
  page.on('response', (res) => {
    if (res.request().isNavigationRequest() && res.frame() === page.mainFrame() && !(res.status() >= 300 && res.status() < 400)) landing.status = res.status();
  });
  await openLoginPage(page, loginUrl, timings);

  await fillField(page, sel.username, credentials.netid);
  await fillField(page, sel.password, credentials.password);

  // The next form post to the servlet is the sign-in attempt.
  const nextAttempt = (timeout) => page.waitForRequest(isLoginPost, { timeout }).catch(() => null);
  let attempted;

  if (captcha === 'browser') {
    attempted = nextAttempt(timings.studentMs);
    await page.focus(sel.captcha);
  } else if (typeof captcha === 'function') {
    let answer;
    try {
      answer = await captcha(await captchaPng(page));
    } catch {
      throw new CaptchaUnansweredError('The captcha function failed, so the sign-in form was not submitted.');
    }
    if (typeof answer !== 'string' || answer.trim() === '') throw new CaptchaUnansweredError();
    await fillField(page, sel.captcha, answer.trim());
    attempted = nextAttempt(timings.outcomeMs);
    await page.click(sel.submit);
  } else {
    throw new TypeError("captcha must be 'browser' or a function that returns the captcha text.");
  }

  const request = await attempted;
  if (!request) throw new CaptchaUnansweredError('The sign-in form was never submitted.');

  // The post is a normal form post: the browser navigates to wherever the portal sends it. Wait for that
  // page's `load` (registered now, before the reply can arrive) so the outcome is read from the new page,
  // not from the sign-in page that is still showing.
  const landed = page.waitForEvent('load', { timeout: timings.outcomeMs });
  landed.catch(() => {});
  try {
    await request.response();
    await landed;
  } catch (err) {
    throw asPortalError(err);
  }
  if (landing.status === 429) throw new RateLimitedError();

  const hasSignInForm = (await page.locator(sel.form).count()) > 0 && (await page.locator(sel.password).count()) > 0;
  const outcome = classifyLoginOutcome({ url: page.url(), status: landing.status, hasSignInForm });
  if (outcome === 'rejected') throw new PortalAuthError();
  if (outcome === 'unexpected') throw new PortalCompatibilityError('The portal answered the sign-in with an error page.');
}

module.exports = { signIn, openLoginPage, DEFAULT_TIMINGS, selectors: sel };

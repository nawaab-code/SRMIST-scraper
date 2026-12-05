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

/** Resolves with `promise`'s value, or with `fallback` after `ms`. The timer never keeps the process alive. */
function within(promise, ms, fallback) {
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), ms); timer.unref?.(); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Watches for the sign-in post and for the page that loads after it. The
 * listeners are installed before anything can be submitted, so a fast reply
 * cannot slip past between "the post started" and "start waiting".
 * @returns {{ posted: Promise<import('playwright-core').Request>, landed: Promise<void> }}
 */
function watchSignInAttempt(page) {
  let posted = false;
  let onPosted;
  let onLanded;
  const result = {
    posted: new Promise((resolve) => { onPosted = resolve; }),
    landed: new Promise((resolve) => { onLanded = resolve; }),
  };
  page.on('request', (request) => {
    if (!posted && isLoginPost(request)) {
      posted = true;
      onPosted(request);
    }
  });
  page.on('load', () => { if (posted) onLanded(); });
  return result;
}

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
 * @param {{ netid: string, password: string } | null} options.credentials Already validated. Not used when `manualEntry` is set.
 * @param {'browser' | ((png: Buffer) => Promise<string> | string)} options.captcha
 * @param {string} options.loginUrl
 * @param {Partial<typeof DEFAULT_TIMINGS>} [options.timings]
 * @param {boolean} [options.manualEntry] The program types nothing: the student types the NetID, password and
 *   captcha in the window and presses Login. Only with `captcha: 'browser'`. For finding out whether the portal
 *   treats the program's own typing differently from a person's.
 * @returns {Promise<void>} resolves once the portal accepted the sign-in
 */
async function signIn(page, { credentials, captcha, loginUrl, timings: timingOverrides, onDiagnostics, manualEntry = false }) {
  const timings = { ...DEFAULT_TIMINGS, ...timingOverrides };
  // The status of the page now showing: the last main-frame document response, after any redirects.
  const landing = { status: null };
  // Every main-frame document response in order, redirects included, as status and path only (no query string).
  const chain = [];
  page.on('response', (res) => {
    if (!res.request().isNavigationRequest() || res.frame() !== page.mainFrame()) return;
    chain.push({ status: res.status(), path: new URL(res.url()).pathname });
    if (!(res.status() >= 300 && res.status() < 400)) landing.status = res.status();
  });
  // A JavaScript alert is dismissed, which is what Playwright does when nobody is listening. Only the text is kept, for diagnostics.
  const dialogs = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message().slice(0, 300));
    dialog.dismiss().catch(() => {});
  });
  const attempt = watchSignInAttempt(page);
  await openLoginPage(page, loginUrl, timings);

  if (manualEntry && captcha !== 'browser') throw new TypeError("manualEntry needs captcha: 'browser', because the student types everything in the window.");
  if (!manualEntry) {
    await fillField(page, sel.username, credentials.netid);
    await fillField(page, sel.password, credentials.password);
  }

  let waitMs;

  if (captcha === 'browser') {
    waitMs = timings.studentMs;
    await page.focus(manualEntry ? sel.username : sel.captcha);
  } else if (typeof captcha === 'function') {
    let answer;
    try {
      answer = await captcha(await captchaPng(page));
    } catch {
      throw new CaptchaUnansweredError('The captcha function failed, so the sign-in form was not submitted.');
    }
    if (typeof answer !== 'string' || answer.trim() === '') throw new CaptchaUnansweredError();
    await fillField(page, sel.captcha, answer.trim());
    waitMs = timings.outcomeMs;
    await page.click(sel.submit);
  } else {
    throw new TypeError("captcha must be 'browser' or a function that returns the captcha text.");
  }

  // The post is a normal form post: the browser navigates to wherever the portal sends it. Read the outcome
  // from that page once it has loaded, not from the sign-in page that is still showing until then.
  const request = await within(attempt.posted, waitMs, null);
  if (!request) throw new CaptchaUnansweredError('The sign-in form was never submitted.');
  const loaded = await within(attempt.landed.then(() => true), timings.outcomeMs, false);
  if (!loaded) throw asPortalError(Object.assign(new Error('The portal did not answer the sign-in in time.'), { name: 'TimeoutError' }));
  if (landing.status === 429) throw new RateLimitedError();

  const hasSignInForm = (await page.locator(sel.form).count()) > 0 && (await page.locator(sel.password).count()) > 0;
  const outcome = classifyLoginOutcome({ url: page.url(), status: landing.status, hasSignInForm });
  if (onDiagnostics) await reportDiagnostics(page, { onDiagnostics, outcome, chain, hasSignInForm, dialogs });
  if (outcome === 'rejected') throw new PortalAuthError();
  if (outcome === 'unexpected') throw new PortalCompatibilityError('The portal answered the sign-in with an error page.');
}

/**
 * Hands a caller who asked for diagnostics a description of where the post
 * landed, to find out what the portal does. Structure only: paths without query
 * strings, status codes, the page title and whether the form and a captcha are
 * showing. The page's visible text is included **only** when the sign-in form
 * is showing again (a rejected page holds no student data); a page that might
 * be signed in contributes no text beyond its title, and only a count of any
 * JavaScript alerts. Only text the browser shows is read, not hidden markup. Never includes the
 * NetID, password, captcha answer or cookies.
 */
async function reportDiagnostics(page, { onDiagnostics, outcome, chain, hasSignInForm, dialogs }) {
  try {
    const details = await page.evaluate((formSelector) => {
      const form = document.querySelector(formSelector);
      const flat = (text) => text.replace(/\s+/g, ' ').trim();
      // Text the browser actually shows: hidden elements (the portal keeps a closed dialog in the page) are left out.
      const visible = (root, skipForms) => {
        const parts = [];
        const walk = (node) => {
          if (node.nodeType === Node.TEXT_NODE) { parts.push(node.textContent); return; }
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          const tag = node.tagName.toLowerCase();
          if (['script', 'style', 'noscript', 'input', 'textarea', 'select', 'option'].includes(tag)) return;
          if (skipForms && tag === 'form') return;
          const style = getComputedStyle(node);
          if (style.display === 'none' || style.visibility === 'hidden') return;
          node.childNodes.forEach(walk);
        };
        walk(root);
        return flat(parts.join(' '));
      };
      return {
        title: document.title.slice(0, 120),
        outside_form_text: visible(document.body, true).slice(0, 1500),
        form_text: form ? visible(form, false).slice(0, 600) : '',
        captcha_image_present: Boolean(document.querySelector('img[id*="captcha" i]')),
        form_present: Boolean(form),
      };
    }, sel.form);
    await onDiagnostics({
      classified_as: outcome,
      landed_path: new URL(page.url()).pathname,
      chain,
      title: details.title,
      form_present: hasSignInForm,
      captcha_image_present: details.captcha_image_present,
      page_text: hasSignInForm ? details.outside_form_text : null,
      form_text: hasSignInForm ? details.form_text : null,
      dialogs: hasSignInForm ? dialogs : dialogs.length,
    });
  } catch {
    // Diagnostics must never change the sign-in's result.
  }
}

module.exports = { signIn, openLoginPage, DEFAULT_TIMINGS, selectors: sel };

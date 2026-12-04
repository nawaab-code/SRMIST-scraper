/** Chrome for the tests: the installed Google Chrome, like the library itself. */
const { chromium } = require('playwright-core');

let available;

/** True when Google Chrome can be started here. Cached. The tests that need it skip when it cannot. */
async function chromeAvailable() {
  if (available === undefined) {
    try {
      const browser = await chromium.launch({ channel: 'chrome', headless: true });
      await browser.close();
      available = true;
    } catch {
      available = false;
    }
  }
  return available;
}

/** Short waits for tests that run a whole sign-in against the fake portal. */
const FAST_TIMINGS = Object.freeze({ pageMs: 10_000, studentMs: 15_000, outcomeMs: 10_000 });

module.exports = { chromium, chromeAvailable, FAST_TIMINGS };

/**
 * `srmist-scrape`: the command line.
 *
 *   srmist-scrape check              fetch the public sign-in page and check its shape (no credentials, no browser)
 *   srmist-scrape login              sign in, then close the browser, to test credentials
 *   srmist-scrape scrape [--stage]   sign in and read data sets
 *
 * Credentials come from stdin (JSON) or a terminal prompt, never from
 * arguments. Results are JSON on stdout; diagnostics go to stderr.
 */
const { version } = require('../../package.json');
const { STAGES } = require('../readers');
const { ScraperError } = require('../errors');
const { EXIT, exitCodeForErrorCode, exitCodeForResult } = require('./exitCodes');
const { readCredentials, promptForCaptcha } = require('./input');

const HELP = `srmist-scrape ${version}

Reads your own records from the SRM Institute of Science and Technology
student portal. Early draft: only the sign-in is built.

Usage:
  srmist-scrape check
  srmist-scrape login  [--captcha browser|prompt] [--show-browser] [--diagnose] [--manual-entry]
  srmist-scrape scrape [--stage <name>[,<name>...]] [--captcha browser|prompt] [--show-browser] [--pretty]

Commands:
  check    Fetch the public sign-in page and check it still looks as expected.
           Sends no credentials and starts no browser.
  login    Sign in with your own NetID and password, then close the browser.
  scrape   Sign in and read data sets (${STAGES.join(', ')}).
           No data set has a reader yet, so this reports "reader_not_implemented"
           for each one without signing in.

The sign-in page has a captcha. You answer it, the program never does:
  --captcha browser   (default) Chrome opens; type the captcha in its window
                      and press Login.
  --captcha prompt    The captcha picture is saved to a private temporary folder
                      and you type its text in the terminal. Chrome stays
                      hidden unless you add --show-browser. Needs a terminal.
--diagnose            After the sign-in is submitted, print to stderr where it
                      landed: redirect statuses and paths, page title, whether the
                      sign-in form is showing again and, only then, the page's
                      own text (an error message). Never your NetID, password,
                      captcha answer or cookies, and no text from a signed-in page.
--manual-entry         (login only) The program types nothing: you type your NetID,
                      password and the captcha in the Chrome window and press Login.
                      No credentials are read by the program. For finding out whether
                      the portal treats the program's typing differently from yours.
Needs Google Chrome installed. Requests are not disguised: the portal can see
that an automated browser is signing in.

Credentials:
  Piped on stdin as one JSON object: {"netid": "...", "password": "..."}
  or, in a terminal, asked for (the password is not shown).
  They are never taken from arguments or the environment.

Exit codes:
  0 ok   1 failed   2 usage or bad credentials input   3 sign-in not accepted
  4 sign-in asks for more than NetID, password and captcha   5 portal unreachable or limiting requests
  6 portal changed   7 reader not implemented   8 Chrome not available   9 captcha not answered
`;

function parseArgs(argv) {
  const out = { command: null, stages: null, pretty: false, help: false, version: false, captcha: 'browser', showBrowser: false, diagnose: false, manualEntry: false };
  const stageList = (value) => value.split(',').map((s) => s.trim()).filter(Boolean);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--version' || arg === '-v') out.version = true;
    else if (arg === '--pretty') out.pretty = true;
    else if (arg === '--show-browser') out.showBrowser = true;
    else if (arg === '--diagnose') out.diagnose = true;
    else if (arg === '--manual-entry') out.manualEntry = true;
    else if (arg === '--stage') {
      i += 1;
      if (i >= argv.length) return { error: '--stage needs a value' };
      out.stages = (out.stages || []).concat(stageList(argv[i]));
    } else if (arg.startsWith('--stage=')) out.stages = (out.stages || []).concat(stageList(arg.slice(8)));
    else if (arg === '--captcha' || arg.startsWith('--captcha=')) {
      let value = arg.slice(10);
      if (arg === '--captcha') {
        i += 1;
        if (i >= argv.length) return { error: '--captcha needs a value' };
        value = argv[i];
      }
      if (value !== 'browser' && value !== 'prompt') return { error: '--captcha must be browser or prompt' };
      out.captcha = value;
    } else if (arg.startsWith('-')) return { error: `unknown option ${arg}` };
    else if (out.command === null) out.command = arg;
    else return { error: `unexpected argument ${arg}` };
  }
  return out;
}

/**
 * @param {string[]} argv
 * @param {object} [env] Streams and the library functions, injectable for tests.
 * @returns {Promise<number>} the exit code
 */
async function main(argv, env = {}) {
  const stdout = env.stdout || process.stdout;
  const stderr = env.stderr || process.stderr;
  const stdin = env.stdin || process.stdin;
  const lib = env.lib || require('../index');
  const json = (value, pretty) => stdout.write(`${JSON.stringify(value, null, pretty ? 2 : 0)}\n`);

  const args = parseArgs(argv);
  if (args.error) {
    stderr.write(`srmist-scrape: ${args.error}\n\n${HELP}`);
    return EXIT.USAGE;
  }
  if (args.version) {
    stdout.write(`${version}\n`);
    return EXIT.OK;
  }
  if (args.help || args.command === null) {
    (args.help ? stdout : stderr).write(HELP);
    return args.help ? EXIT.OK : EXIT.USAGE;
  }
  if (!['check', 'login', 'scrape'].includes(args.command)) {
    stderr.write(`srmist-scrape: unknown command ${args.command}\n\n${HELP}`);
    return EXIT.USAGE;
  }
  if (args.stages) {
    const bad = args.stages.filter((s) => !STAGES.includes(s));
    if (bad.length) {
      stderr.write(`srmist-scrape: unknown stage ${bad.join(', ')} (known: ${STAGES.join(', ')})\n`);
      return EXIT.USAGE;
    }
  }
  if (args.manualEntry && (args.command !== 'login' || args.captcha !== 'browser')) {
    stderr.write('srmist-scrape: --manual-entry works only with the login command and the default --captcha browser.\n');
    return EXIT.USAGE;
  }
  if (args.captcha === 'prompt' && args.command !== 'check' && !stdin.isTTY) {
    stderr.write('srmist-scrape: --captcha prompt needs a terminal, because the captcha text is typed there.\n');
    return EXIT.USAGE;
  }
  if (args.showBrowser && args.captcha === 'browser') {
    stderr.write('srmist-scrape: --show-browser only matters with --captcha prompt (the default already shows the browser).\n');
    return EXIT.USAGE;
  }

  try {
    if (args.command === 'check') {
      json(await lib.checkLoginPage({ portalUrl: env.portalUrl, fetch: env.fetch }), args.pretty);
      return EXIT.OK;
    }

    const session = {
      captcha: args.captcha === 'prompt' ? (env.captchaFunction || promptForCaptcha({ stdin, stderr })) : 'browser',
      headless: args.captcha === 'prompt' && !args.showBrowser,
      portalUrl: env.portalUrl,
      timings: env.timings,
      browserType: env.browserType,
      manualEntry: args.manualEntry,
      onDiagnostics: args.diagnose ? (info) => { stderr.write(`diagnostics: ${JSON.stringify(info)}\n`); } : undefined,
    };

    if (args.command === 'scrape') {
      const stages = args.stages || STAGES;
      // A run that could read nothing must not ask for credentials or a captcha.
      const readable = stages.some((stage) => lib.IMPLEMENTED.has(stage));
      const credentials = readable ? await readCredentials({ stdin, stderr }) : undefined;
      const result = await lib.scrape({ credentials, stages, session });
      json(result, args.pretty);
      return exitCodeForResult(result);
    }

    // With --manual-entry the student types everything in the window, so nothing is read here.
    const credentials = args.manualEntry ? undefined : await readCredentials({ stdin, stderr });
    const opened = await lib.createSession({ ...session, credentials });
    await opened.close();
    json({ ok: true }, args.pretty);
    return EXIT.OK;
  } catch (err) {
    if (err instanceof ScraperError) {
      stderr.write(`srmist-scrape: ${err.code}: ${err.message}\n`);
      return exitCodeForErrorCode(err.code);
    }
    // Unknown errors: say only that something broke, since a message could carry portal text.
    stderr.write('srmist-scrape: an unexpected error occurred.\n');
    return EXIT.FAILED;
  }
}

module.exports = { main, parseArgs, HELP };

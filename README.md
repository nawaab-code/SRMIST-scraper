# srmist-scraper

[![licence: PolyForm Strict 1.0.0](https://img.shields.io/badge/licence-PolyForm%20Strict%201.0.0-blue)](LICENSE)

A scraper that reads a student's **own** records from the
[SRM Institute of Science and Technology](https://www.srmist.edu.in) student
portal, with their own credentials, and returns them as plain JSON.

It is part of [Better University](https://github.com/Nawaab-Labs/university-social-apps)'s plan to support more
colleges.

**Portal:** the [student login](https://sp.srmist.edu.in/srmiststudentportal/students/loginManager/youLogin.jsp)
on the [SRMIST site](https://www.srmist.edu.in).

> **Status: early draft. Only the sign-in is built, and even that has never
> been run against the real portal.** The login page was read without signing
> in and the code was tested against a made-up local copy of its shape. Nobody
> has signed in yet, so every page behind the login is unseen: there are no
> readers, and the output schemas are drafts. See
> [What works and what does not](#what-works-and-what-does-not).

## Goals

- Log in the way a student does, with their own credentials, and read what that
  student can already see in the portal.
- Return typed JSON that matches published schemas, so an app does not need to
  know how the portal is laid out.
- Keep the output shape consistent across Better University's scrapers
  (dashboard, attendance and marks, timetable, calendar of events, academic
  history), so one app can support every college with the same models. Where
  this portal's data differs, the schema says so.
- Run the same way for every student: on their own computer, from a terminal or
  inside the Better University desktop app.

## Not goals

- Reading anyone's records but your own. No scraping other students, staff or
  public directories.
- Storing credentials, cookies or any student data. Results go to the caller;
  nothing is kept.
- Solving the portal's captcha for the student, or disguising an automated
  browser as a person's. See [The captcha](#the-captcha).

## What works and what does not

| | State |
| --- | --- |
| Reading the public login page and checking its shape (`check`) | Works, against the real page. Sends no credentials, starts no browser. |
| Sign-in in the student's own Google Chrome (`login`) | **Written and tested against a made-up local portal only.** Never run against the real one. |
| What the portal does on a wrong or a right sign-in | **Assumed** (`src/loginOutcome.js`). Needs a real sign-in to confirm. |
| Dashboard, attendance and marks, timetable, calendar, academic history readers | **Not written.** Every one reports `reader_not_implemented`. No page behind the login has been seen. |
| JSON Schemas in `schema/` | **Drafts**, guessed from what a university portal usually shows. `schema_version` is `0`. |

`scrape` reports `reader_not_implemented` for every data set without signing in,
so nobody is asked for a captcha for nothing.

What is known about the login page, and what is not, is in
[`docs/portal-notes.md`](docs/portal-notes.md).

## The captcha

The sign-in form has a picture captcha, a hidden decoy input, and scripts that
record the browser's user agent, whether it says it is automated
(`navigator.webdriver`) and how much mouse and keyboard activity happened.

This project's rule is that **the student answers the captcha and nothing is
disguised**:

- Chrome opens in a visible window. The program types the NetID and password,
  then waits while **you** type the captcha and press Login
  (`--captcha browser`, the default). Or the captcha picture is handed to you
  (the terminal, or the app that calls the library) and you type its text
  (`--captcha prompt`, or a `captcha` function).
- It does not read the captcha with software, send it to a solving service or
  guess it.
- It does not change the browser's user agent, hide `navigator.webdriver`,
  fake input events, touch the decoy input or reuse the page's tokens.
- It makes **one attempt** per run and never retries a failed sign-in.

If the portal turns an automated browser away even with a human-answered
captcha, that is a finding to report, not something to code around.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer and Google Chrome.

```bash
npm ci
node bin/srmist-scrape.js check --pretty
```

`check` fetches the public login page and prints its shape (field names, scripts,
the name of the session cookie). It is safe to run any time.

To test a sign-in with your own account:

```bash
node bin/srmist-scrape.js login
```

It asks for your NetID (the part of your mail address before `@srmist.edu.in`)
and your password, opens Chrome, and waits for you to type the captcha and press
Login. Credentials come from a terminal prompt or from stdin as
`{"netid": "...", "password": "..."}`; never from arguments or the environment.
On success it prints `{"ok":true}` and closes the browser, which discards
everything.

If it reports `auth_failed`, add `--diagnose` to see where the portal sent the
browser after the submit (redirect statuses and paths, the page title, and the
portal's own error text when the form comes back). It never prints your NetID,
password or captcha answer, or any text from a signed-in page.

If it still fails and you are sure everything was typed right, try
`node bin/srmist-scrape.js login --manual-entry --diagnose`. The program then
types nothing and reads no credentials: you type the NetID, password and captcha
yourself in the Chrome window it opens and press Login. If that works but the
normal run does not, the portal is reacting to how the program fills the
fields; if it fails the same way, it is reacting to the automated browser
itself. Either result is a finding to report, not something to code around.

Exit codes and options are in `node bin/srmist-scrape.js --help`.

### As a library

```js
const { createSession } = require('./src');

const session = await createSession({
  credentials: { netid, password },          // the student's own, from the caller
  captcha: async (png) => askTheStudent(png), // or 'browser' to type it in the window
});
try {
  // session.page is the signed-in Playwright page. No readers exist yet.
} finally {
  await session.close();
}
```

`createSession` throws `ScraperError` subclasses with a stable `code`
(`auth_failed`, `captcha_unanswered`, `portal_challenge`, `portal_changed`,
`portal_unreachable`, `browser_unavailable`, and so on; see `src/errors.js`).
Messages never contain credentials, the captcha answer or text from the portal.

## Layout

```text
src/       sign-in, the public page check, errors, the (empty) readers
schema/    draft JSON Schemas for each data set
test/      unit tests; a made-up local portal stands in for the real one
bin/       the command line tool, srmist-scrape
docs/      portal-notes.md: what the public login page shows
```

`npm test` runs the tests. They never contact the real portal; the ones that
drive Chrome skip themselves when it is not installed.

## What is needed to go further

Everything past the login needs a signed-in session to look at, which this
project does not have:

1. Someone with a student account runs `login` once on their own machine, to
   learn what a right and a wrong sign-in look like and whether the portal
   accepts an automated browser at all.
2. They record the pages they can see (structure, not data) on their own
   machine, outside the repository, so readers and fixtures can be written
   from their shape.

## Privacy

This repository is public. Never commit a real registration number or NetID,
password, cookie, session file, captured portal page, captcha picture,
screenshot of a portal page, or any other student data. Test fixtures must be
made-up or fully anonymised. `.gitignore` blocks the common capture and
credential files, but it is a safety net and not a substitute for checking what
you commit.

The library reads no environment variables, writes no files and keeps no browser
profile. Credentials and cookies go only to the portal's own host.

To report a security problem, use
[GitHub's private vulnerability reporting](https://github.com/nawaab-code/SRMIST-scraper/security/advisories/new)
rather than a public issue.

## Related

- [Better University](https://github.com/Nawaab-Labs/university-social-apps), the app that will use it

## Licence

[PolyForm Strict 1.0.0](LICENSE). It allows
noncommercial use but not redistribution or changes; read the licence for the
exact terms. Copyright Nawaab Labs.

SRM Institute of Science and Technology is not affiliated with this project.

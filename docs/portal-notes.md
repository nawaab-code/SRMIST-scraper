# Portal notes: the public login page

Facts about the **public** sign-in page at
<https://sp.srmist.edu.in/srmiststudentportal/students/loginManager/youLogin.jsp>,
read on 2026-12-04 without signing in. Nothing here comes from a signed-in
session, and nothing here is personal data. If the portal changes, this file is
the first thing to update.

## What was and was not done

- Read with plain `GET` requests: the sign-in page, the three scripts it loads
  from the portal's own host, the portal's two redirects (`http://` and the
  application root) and `/robots.txt`.
- **No credentials of any kind were sent**, not even made-up ones. The form was
  never submitted, the captcha picture was never requested, and no captcha was
  read or answered. Everything about what happens *after* a submit is unknown.
  See [What is not known](#what-is-not-known).
- The scripts are packed (`eval(function(p,a,c,k,e,d){...})`). They were
  unpacked statically, by reading them, to understand what the page collects.
  They were not run outside a browser and nothing in this repository replays,
  copies or imitates them.
- Where the scraper's login code has to make a choice that only a real sign-in
  can confirm, this file says "assumed".

## The page

| | |
| --- | --- |
| Title | `SRM Student Portal` |
| Server | Apache 2.4 on Ubuntu behind a BIG-IP style front end; a Java servlet application (`JSESSIONID`, `.jsp`). |
| Redirects | `http://sp.srmist.edu.in/...` answers `302` to the `https://` address. The application root `/srmiststudentportal/` answers `302` to the sign-in page. The host root `/` answers `200`. `/robots.txt` is `404`. |
| Headers | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a `Content-Security-Policy` that allows only the portal's own origin (plus `unsafe-inline` and `unsafe-eval` for scripts, and `data:` and `blob:` for images). |
| Text on the page | Says students sign in with NetID credentials: if the mail address is `abcd@srmist.edu.in`, the NetID is `abcd` and the password is the mail password. The word "NetID" and the mail domain are the only identity terms used. |
| `<noscript>` | Says JavaScript is required to sign in securely and to load the captcha. |

## The sign-in form

One form, `id="login_form"`, `method="post"`, `autocomplete="off"`, posting to
`/srmiststudentportal/LoginServlet` on the same host.

| Field | Details |
| --- | --- |
| `username` | Text, `maxlength="6"`, class `clsalphanumeric`, label "NetID (without '@srmist.edu.in')". |
| `password` | Password field. |
| `captcha` | Text, `maxlength="8"`, label "Captcha". The picture is `img#secure_captcha`. |
| a decoy input | A text input named `ph_` plus eight hex digits, positioned off screen (`left: -5000px`), `aria-hidden`, `tabindex="-1"`. A person never sees or reaches it, so a program that fills every input is detectable. **The name changes on every page load.** The scraper never fills it. |
| `fpPayload`, `fpToken` | Empty hidden inputs with fixed names. Nothing in the three scripts read here fills them; their purpose is not known. |
| `secureToken` | A hidden input with a per-load value. |
| unnamed hidden inputs | `challengeId`, `fpNonce` and one with a malformed `id`. They have no `name`, so a browser does not submit them. |

Other things on the page:

- The submit button is `#btnLogin`. There is a refresh button for the captcha
  (`#btnRefresh`) and a "Forgot Password?" link to a separate password-reset
  host. The scraper never visits it.
- A second `</form>` closes nothing (the markup is slightly malformed). A
  parser must tolerate that, and strip comments first.
- **The page is generated per request.** Besides the decoy name, these change on
  every load: the secure token, the nonces, the captcha picture's `ts` and
  `token` query values, and four configuration values in an inline script
  (names of two fields added on submit, a delimiter, and a decoy captcha text).
  None of them may be hard coded.

## The captcha

- **A picture captcha is part of every sign-in.** It is an `<img>` whose
  `data-src` is `/srmiststudentportal/SCaptchaServlet?ts=<ms>&token=<uuid>`.
  The page's script fetches it with `XMLHttpRequest`, adds an
  `X-Domain-Proof` request header, and shows the result from a `blob:` URL.
  A plain request for the picture without that header and the session cookie
  is not what the page does; the picture was not requested while writing
  these notes.
- **A decoy exists.** If the page is opened on a host that is not on its list
  of its own hostnames, the script reports the visit to the portal's
  `/api/log-phishing` endpoint, does not fetch the real captcha, and draws a
  fake one as an inline `data:` SVG from a text it was given. The scraper
  treats a `data:` captcha image as a sign that something is wrong and stops
  (`portal_challenge`). On the real host the image comes from a `blob:` URL.
- There is no second factor, one-time code or reCAPTCHA on the page.
- **The scraper does not solve the captcha.** The student types it in the
  visible Chrome window, or a caller hands the student's own answer back. See
  the README.

## What the scripts do

Three scripts, all loaded from the portal's own host, all packed:

| Script | What it does (read, not run) |
| --- | --- |
| `guardlogin.js` | Checks the page's hostname against an allow list (the list is in the page, base64 encoded). On a foreign host it rewrites the form action to the real host's servlet, reports the visit and shows the decoy captcha. On the real host it fetches the captcha picture. Counts mouse moves, key presses and touches since load. On submit it adds two hidden inputs with **random, per-load names**: one holds the base64 of the reversed hostname, the other the base64 of the seconds since load plus a delimiter plus the interaction count. It also blocks the context menu and the F12 and Ctrl+Shift+I shortcuts. |
| `secure2.js` | On submit it adds a hidden input `telemetryPayload`: a base64 JSON blob with the hostname, timezone offset, screen size, colour depth, pixel ratio, platform, **user agent**, language, CPU count, device memory, touch support, **`navigator.webdriver`**, mouse clicks, throttled mouse moves, key presses, typing time, time on page, time of submit and a hash of a canvas drawing. |
| `guardloginbottom.js` | On submit adds the same reversed-hostname input as above, once more. |

What follows from that:

- **The page records whether the browser says it is automated**
  (`navigator.webdriver`), its user agent, and how much a human-like amount of
  input happened before the submit. Whether the server acts on any of it is not
  known. It could do so silently.
- A browser that is driven without any mouse or key events will report zero
  interactions. Typing the captcha by hand in a visible window produces real
  key events.
- The scraper does **not** try to hide any of this. It does not change the user
  agent, does not hide `navigator.webdriver`, does not fake input events and
  does not add or alter the hidden inputs. The page's own scripts run as they
  would for anyone, and the student's own Chrome answers for itself.

## Cookies

- The sign-in page sets one cookie: `JSESSIONID` with `Path=/srmiststudentportal;
  Secure; HttpOnly`. No `SameSite` attribute and no expiry were set, so it is a
  session cookie. The value ends in a worker name (`.worker2` on the one
  response read) which suggests a load-balanced cluster.
- No other cookie is set by the public page.
- Whether `JSESSIONID` changes on a successful sign-in is not known. A browser
  keeps whatever it is given, which is why the scraper uses one.

## How the page reacts to automated or non-Chrome clients

Plain `GET` of the sign-in page was tried with five `User-Agent` values:
`curl/8`, `python-requests/2.32`, `HeadlessChrome`, a desktop Chrome string and
a desktop Firefox string. **All five got the same `200` and the same 15,597
bytes** apart from the per-load values listed above. The public page does not
look at the user agent on the server side.

This was five single requests two seconds apart, not a stress test, and it says
nothing about how the server treats the sign-in `POST`. Because the page's
scripts send the user agent and `navigator.webdriver` with the submit, the
server can still decide there.

Consequences for the scraper:

- A plain HTTP client **cannot** sign in: the form needs the page's scripts to
  run (captcha picture, tokens added on submit). The scraper therefore drives
  the student's installed Google Chrome with Playwright.
- It uses a fresh, empty browser context for each sign-in, in a visible window
  by default, so the student is present to answer the captcha.
- The `check` command, which sends no credentials, fetches the public page with
  a plain HTTPS request that says honestly what it is
  (`srmist-scraper/<version> (+repository url)`).
- Requests are not paced across a session yet, because a run makes one page load
  and one sign-in. A refused connection is reported as "back off", not
  "retry now".

## Assumed until someone signs in

The scraper's classification of the sign-in's result (`src/loginOutcome.js`):

- the sign-in form is on the page again after the post: **rejected**;
- the browser is still on the sign-in page or the servlet: **rejected**;
- an error status: not a sign-in;
- anything else: **signed in**.

This is a guess at what any form post can do, and the last rule is its weak
spot: an error page with no form would count as success.

## First attempts with a real account (2026-12-05)

The account owner ran `srmist-scrape login` on their own machine, typing the
captcha themselves in the visible Chrome window. It ended in `auth_failed`
(the form was classified as rejected) on every attempt, while a sign-in from
Safari with the same account works. Details of what the portal answered are not
yet known; `login --diagnose` was added to record them. Possible causes, none
confirmed:

- the server rejects the automated browser (`navigator.webdriver`, the user
  agent, or missing input events), and answers the same way as a wrong password;
- the success page lands on the servlet's own address, which the outcome rule
  in `src/loginOutcome.js` wrongly counts as a rejection;
- the captcha or a token expires before the submit.

The owner reports the NetID, password and captcha were all right. The portal
answered the post with `200` at `/srmiststudentportal/LoginServlet` (no
redirect), showing the form again with a fresh captcha and the text "Invalid
credentials", and no JavaScript alert. That rules out the second and third
causes above and a script error. It does not separate a rejected automated
browser from a rejected value, since the message does not say which. `login
--manual-entry` exists to split these: the student types all three fields in
the same Chrome, so the only difference left is that the browser is automated.

## What is not known

Everything that needs a real sign-in to see:

- What a **wrong** NetID, password or captcha looks like: status code,
  redirect, error text, whether the portal says which of the three was wrong,
  whether the captcha is renewed, and whether repeated failures lock the
  account. (The scraper makes one attempt and never retries.)
- What a **successful** sign-in lands on, and what is on it.
- Whether the server rejects an automated browser (`navigator.webdriver`), a
  headless browser, a submit with no human-like input, or a submit that came
  quickly after load. The answer decides whether a hands-off sign-in is
  possible at all.
- Whether `JSESSIONID` changes on sign-in, the idle timeout, and whether one
  account can hold more than one session.
- Every page behind the login: profile, attendance, marks, timetable,
  calendar, results. The schemas in `schema/` are drafts for exactly this
  reason.
- How to sign out. The scraper does not look for it; it closes the browser
  context, which throws the cookies away.
- Whether the portal is meant for students on every campus, and whether
  different programmes see different pages.

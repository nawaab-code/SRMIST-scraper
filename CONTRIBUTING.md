# Contributing

Thanks for helping. This library reads a student's own records from the
SRM Institute of Science and Technology student portal. It is an early draft:
the sign-in is built as far as the public page allows, and the pages behind it
are not, because nobody has signed in yet to see them (see the README for the
current status). Most useful changes are parsers that follow the portal's real
markup, once it is known.

## Setup

You need Node.js 22 or newer and Google Chrome. Nothing else: the tests use a
local fake portal and never contact the real one.

```bash
npm ci
npm test
```

The tests that start Chrome skip themselves when Chrome is not installed.

## Ground rules

- **Never commit real student data.** Fixtures in `test/fixtures/` are written
  by hand from a page's *shape*, with made-up names, NetIDs, registration
  numbers, marks and dates (use addresses under `example.test`). Do not paste a
  saved page, a screenshot, a captcha picture, a log or a real value into a
  test, an issue or a pull request.
- **Credentials only come in through the API.** The library reads no
  environment variables, loads no `.env`, and writes credentials nowhere. The
  command line reads them from stdin or a prompt, never from arguments.
- **Credentials and cookies only go to the portal's own host.** The browser
  refuses every request to another origin.
- **The captcha is the student's.** The library never solves, guesses, bypasses
  or outsources it. A caller either lets the student type it in the visible
  Chrome window or hands the student's own answer back through the `captcha`
  function.
- **No disguise.** Do not change the user agent, mask `navigator.webdriver`,
  fake mouse or keyboard events, read or replay the page's security scripts and
  tokens, or fill the hidden decoy input. If the portal turns an automated
  browser away, that is a finding for the maintainers to decide on, not
  something to code around.
- **The library writes no files** and keeps no browser profile. Only the
  command line's captcha prompt saves a picture, to a private temporary folder
  that it deletes straight away.
- **One attempt.** A failed sign-in is reported and never retried
  automatically; repeated failures may lock a student out.
- **Comments explain behaviour**, not history: say what the code does and why
  the portal needs it.
- Anything about the portal that has not been confirmed by a real sign-in is
  marked as assumed in the code and in `docs/portal-notes.md`. Do not turn a
  guess into a fact without a recording to back it.
- Run `npm test` before you open a pull request, and add a test for what you
  change. Output shapes are checked against `schema/`; if a change alters a
  result, update the schema and `test/schemas.test.js` together.

## Building a reader once a page has been seen

A reader exists only for a page someone has looked at while signed in. Read
the page on your own machine, write a pure parser in `src/parse/` (HTML in,
data out), build its test fixture by hand from the page's *shape*, check the
output against the schema, and only then register the reader in
`src/readers/index.js`. Your own saved copy of a page contains your real data:
keep it outside the repository and never commit it.

## Sign your commits (DCO)

This project uses the [Developer Certificate of Origin](https://developercertificate.org/).
Add a `Signed-off-by` line to every commit with `git commit -s`:

```
Signed-off-by: Your Name <you@example.test>
```

By signing off you certify the following (Developer Certificate of Origin 1.1):

> (a) The contribution was created in whole or in part by me and I have the
> right to submit it under the open source license indicated in the file; or
>
> (b) The contribution is based upon previous work that, to the best of my
> knowledge, is covered under an appropriate open source license and I have
> the right under that license to submit that work with modifications,
> whether created in whole or in part by me, under the same open source
> license (unless I am permitted to submit under a different license), as
> indicated in the file; or
>
> (c) The contribution was provided directly to me by some other person who
> certified (a), (b) or (c) and I have not modified it.
>
> (d) I understand and agree that this project and the contribution are
> public and that a record of the contribution (including all personal
> information I submit with it, including my sign-off) is maintained
> indefinitely and may be redistributed consistent with this project or the
> open source license(s) involved.

## Licence of contributions

This project is licensed under the [PolyForm Strict License 1.0.0](LICENSE).
By submitting a contribution you agree that:

- it is accepted under that same licence, and
- the maintainers may relicense your contribution, for example under a
  different licence in a later version of the project.

Only submit work you have the right to submit on these terms.

## Reporting problems

Bugs and feature requests go in GitHub issues. Security problems do not: see
[SECURITY.md](SECURITY.md).

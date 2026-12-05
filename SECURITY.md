# Security policy

## Reporting a vulnerability

Please report security problems **privately**, using GitHub's private
vulnerability reporting: open the repository's **Security** tab and choose
**Report a vulnerability**. Please do not open a public issue or pull request
for a security problem, and do not post credentials, logs, captcha pictures or
saved pages in one.

We will acknowledge a report, keep you updated while we look into it, and
credit you in the fix if you want that.

## What counts

This library handles a student's portal credentials and their personal
records, so reports about these are especially welcome:

- anything that could leak a password, a session cookie or personal data
  (into logs, error messages, result documents, files or the network);
- anything that sends credentials or cookies to a host other than the
  portal's own;
- anything that writes data to disk when the caller did not ask for it, or
  keeps a browser profile, cookies or a session between runs;
- anything that answers the sign-in captcha or hides that the browser is
  automated, which this project deliberately does not do;
- the command line tools reading credentials from anywhere but stdin or a
  prompt;
- dependency or supply-chain problems in this repository or its CI.

## Supported versions

Nothing is released yet. Until 1.0, only the latest release gets fixes.

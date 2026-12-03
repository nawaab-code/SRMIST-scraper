# srmist-scraper

[![licence: PolyForm Strict 1.0.0](https://img.shields.io/badge/licence-PolyForm%20Strict%201.0.0-blue)](LICENSE)

A scraper that reads a student's **own** records from the
[SRM Institute of Science and Technology](https://www.srmist.edu.in) student
portal, with their own credentials, and returns them as plain JSON.

It is the second college in [Better University](https://github.com/Nawaab-Labs/university-social-apps)'s
plan to support more colleges. The first is
[msrit-scraper](https://github.com/nawaab-code/MSRIT-scraper) for MSRIT.

**Portal:** the [student login](https://sp.srmist.edu.in/srmiststudentportal/students/loginManager/youLogin.jsp)
on the [SRMIST site](https://www.srmist.edu.in).

> **Status: just started.** There is no code yet and nothing here can be
> installed or run. This README describes what the project is for and the
> rules it will follow, so the work has a shared starting point.

## Goals

- Log in the way a student does, with their own credentials, and read what that
  student can already see in the portal.
- Return typed JSON that matches published schemas, so an app does not need to
  know how the portal is laid out.
- Keep the output shape close to [msrit-scraper's schemas](https://github.com/nawaab-code/MSRIT-scraper/tree/main/schema)
  (dashboard, attendance and marks, timetable, calendar of events, academic
  history). That way one app can support every college with the same models.
  Where SRM has data MSRIT does not, or the other way round, the schema
  differs and says so.
- Run the same way for every student: on their own computer, from a terminal or
  inside the Better University desktop app.

## Not goals

- Reading anyone's records but your own. No scraping other students, staff or
  public directories.
- Storing credentials, cookies or any student data. Results go to the caller;
  nothing is kept.

## Planned layout

This will change as the work starts.

```text
src/       login, page readers and the public API
schema/    JSON Schemas for each data set
test/      unit tests and recorded fixtures with all personal data removed
bin/       the command line tool
```

## Privacy

This repository is public. Never commit a real USN or registration number,
password, cookie, session file, captured portal page, screenshot of a portal
page, or any other student data. Test fixtures must be made-up or fully
anonymised. `.gitignore` blocks the common capture and credential files, but it
is a safety net and not a substitute for checking what you commit.

To report a security problem, use
[GitHub's private vulnerability reporting](https://github.com/nawaab-code/SRMIST-scraper/security/advisories/new)
rather than a public issue.

## Related

- [msrit-scraper](https://github.com/nawaab-code/MSRIT-scraper), the MSRIT portal scraper this one is modelled on
- [Better University](https://github.com/Nawaab-Labs/university-social-apps), the app that will use it

## Licence

[PolyForm Strict 1.0.0](LICENSE), the same as msrit-scraper. It allows
noncommercial use but not redistribution or changes; read the licence for the
exact terms. Copyright Nawaab Labs.

SRM Institute of Science and Technology is not affiliated with this project.

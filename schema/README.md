# Output schemas (DRAFT)

JSON Schema (draft 2020-12) for the data sets the scraper is meant to return.

**Every schema here is a draft and unverified.** They were written before
anyone signed in to the portal, from what a university student portal is
likely to show, so every field is a guess until it is checked against a real
page. Each schema says `DRAFT` in its description and carries
`"x-status": "draft"`. `schema_version` in a result is `0` for this reason; it
becomes `1` when the schemas have been checked against the real portal.

`test/schemas.test.js` checks that the schemas are well formed and accept
made-up documents of the shape they describe. It cannot tell whether the shape
matches the portal.

| File | Data set | Result key | Kind |
| --- | --- | --- | --- |
| `dashboard.schema.json` | the student and their courses | `dashboard` | identity |
| `academics.schema.json` | attendance and marks, per course | `academics` | academic |
| `timetable.schema.json` | the timetable | `timetable` | shared |
| `calendar.schema.json` | the calendar of events | `calendar` | shared |
| `academic-history.schema.json` | results by semester, SGPA, CGPA | `academic_history` | academic |
| `result.schema.json` | the combined document a scrape returns | | all |
| `common.schema.json` | shared definitions | | none |

## Identity, academic and shared data

- **Identity** data says who a student is. A consumer that does not trust a
  client to say who it is should not accept identity data from one.
- **Academic** data is the student's own record. Both academic schemas are
  **closed** (`additionalProperties: false` on every object) and define no
  field that names a student; a test fails if that changes.
- **Shared** data (`timetable`, `calendar`) may be the same for many students.

## Conventions

- Keys are `snake_case`. Dates are `YYYY-MM-DD`, times `HH:MM`.
- Text the portal leaves blank is `null`, never an empty string.
- A data set missing from a result means it was not read; an error in
  `errors` says why.
- Timetable days and calendar entries may carry a `day_order`. That is a guess
  that this university numbers its working days that way; drop it if the portal
  does not.

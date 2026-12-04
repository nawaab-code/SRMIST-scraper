/**
 * The JSON Schemas in schema/ against made-up documents. They are DRAFTS: this
 * only proves they are well formed and accept what they describe, not that
 * they match the real portal.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { schemas, validate, rejects } = require('./helpers/schemas');
const docs = require('./fixtures/documents');

const clone = (v) => JSON.parse(JSON.stringify(v));
const DATA_SETS = ['dashboard', 'academics', 'timetable', 'calendar', 'academic_history'];
const FILE_FOR = { academic_history: 'academic-history' };

test('every schema compiles in strict mode, belongs to this repo and is marked as a draft', () => {
  assert.deepEqual(Object.keys(schemas).sort(), ['academic-history', 'academics', 'calendar', 'common', 'dashboard', 'result', 'timetable']);
  for (const [name, schema] of Object.entries(schemas)) {
    assert.equal(schema.$id, `https://raw.githubusercontent.com/nawaab-code/SRMIST-scraper/main/schema/${name}.schema.json`);
    assert.equal(schema['x-status'], 'draft', `${name} is a draft until it is checked against the real portal`);
    assert.match(schema.description, /DRAFT/, `${name} description must say DRAFT`);
  }
});

for (const set of DATA_SETS) {
  const file = FILE_FOR[set] || set;
  test(`${set}: accepts a made-up document`, () => validate(file, docs[set]));
  test(`${set}: is closed (rejects an unknown field)`, () => {
    const bad = clone(docs[set]);
    bad.surprise = true;
    rejects(file, bad);
  });
}

test('dashboard: the student needs a name and nothing may be an empty string', () => {
  const noName = clone(docs.dashboard);
  delete noName.student.name;
  rejects('dashboard', noName);
  const empty = clone(docs.dashboard);
  empty.student.programme = '';
  rejects('dashboard', empty);
});

test('academics: counts are not negative, percentages stay within 100', () => {
  const negative = clone(docs.academics);
  negative.courses[0].attendance.hours_absent = -1;
  rejects('academics', negative);
  const over = clone(docs.academics);
  over.courses[0].attendance.percentage = 101;
  rejects('academics', over);
  const kind = clone(docs.academics);
  kind.courses[0].kind = 'seminar';
  rejects('academics', kind);
});

test('timetable and calendar: bad times, days and dates are refused; a day needs a weekday or a day order', () => {
  const time = clone(docs.timetable);
  time.days[0].slots[0].start = '9:00';
  rejects('timetable', time);
  const day = clone(docs.timetable);
  day.days[0].day = 'funday';
  rejects('timetable', day);
  const unnamed = clone(docs.timetable);
  delete unnamed.days[1].day_order;
  rejects('timetable', unnamed);
  const date = clone(docs.calendar);
  date.events[0].start = '03/08/2026';
  rejects('calendar', date);
});

test('the academic schemas can never name a student', () => {
  const identity = ['name', 'email', 'registration_number', 'netid', 'phone', 'mobile', 'photo', 'dob', 'student'];
  for (const file of ['academics', 'academic-history']) {
    const text = JSON.stringify(schemas[file]);
    for (const field of identity) assert.ok(!new RegExp(`"${field}"\\s*:\\s*\\{`).test(text), `${file} must not define ${field}`);
  }
});

test('result: accepts data sets and errors, and refuses a wrong version or stage', () => {
  validate('result', { schema_version: 0, errors: [] });
  validate('result', {
    schema_version: 0,
    dashboard: docs.dashboard,
    academics: docs.academics,
    timetable: docs.timetable,
    calendar: docs.calendar,
    academic_history: docs.academic_history,
    errors: [{ stage: 'login', code: 'auth_failed', message: 'x' }],
  });
  rejects('result', { schema_version: 1, errors: [] });
  rejects('result', { schema_version: 0, errors: [{ stage: 'nope', code: 'x', message: 'x' }] });
  rejects('result', { schema_version: 0, errors: [{ stage: 'login', code: 'Bad Code', message: 'x' }] });
  rejects('result', { schema_version: 0 });
});

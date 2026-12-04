/** Made-up documents of the shape each draft schema describes. Nothing here is real. */
const dashboard = {
  student: {
    name: 'Test Student',
    registration_number: 'XX0000000000000',
    programme: 'B.Tech Example Engineering',
    department: 'Example Department',
    semester: 3,
    section: 'A',
    batch: '1',
  },
  courses: [
    { course_code: 'EX101', title: 'Example Course One', credits: 4, category: 'Core', faculty: 'Example Faculty' },
    { course_code: 'EX102', title: 'Example Course Two' },
  ],
};

const academics = {
  courses: [
    {
      course_code: 'EX101',
      title: 'Example Course One',
      kind: 'theory',
      attendance: { hours_conducted: 40, hours_absent: 4, percentage: 90 },
      marks: { tests: [{ component: 'Test 1', obtained: 8.5, maximum: 10 }, { component: 'Test 2', obtained: null, maximum: 10 }] },
    },
    { course_code: 'EX102' },
  ],
};

const timetable = {
  days: [
    { day: 'monday', slots: [{ start: '09:00', end: '09:50', title: 'Example Course One', course_code: 'EX101', kind: 'lecture', room: 'R-101', faculty: null }] },
    { day_order: 2, slots: [] },
  ],
};

const calendar = {
  events: [
    { title: 'Example holiday', start: '2026-08-15', end: '2026-08-15', day_order: null, category: 'Holiday' },
    { title: 'Example exam period', start: '2026-11-02', end: null, description: 'Made up.' },
  ],
};

const academic_history = {
  cgpa: 8.2,
  terms: [
    {
      semester: 1,
      label: 'Example session',
      sgpa: 8.0,
      courses: [{ course_code: 'EX101', title: 'Example Course One', credits: 4, grade: 'A', grade_point: 9 }, { course_code: null, title: 'Untitled', grade: null }],
    },
  ],
};

module.exports = { dashboard, academics, timetable, calendar, academic_history };

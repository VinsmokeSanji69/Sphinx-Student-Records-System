const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
require('dotenv').config({ quiet: true });

const liveDatabaseName = process.env.DB_NAME;
const testDatabaseName =
  process.env.TEST_DB_NAME || `${liveDatabaseName}_task3_test`;

if (
  !liveDatabaseName ||
  testDatabaseName === liveDatabaseName ||
  !testDatabaseName.endsWith('_task3_test')
) {
  throw new Error(
    'Refusing to run mutating tests without an isolated *_task3_test database.'
  );
}

process.env.DB_NAME = testDatabaseName;
process.env.NODE_ENV = 'test';

const app = require('../app');
const pool = require('../config/db');

let baseUrl;
let server;

async function apiRequest(path, options) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const body = await response.json();
  return { response, body };
}

async function createStudent() {
  const [{ body: sections }, { body: teachers }] = await Promise.all([
    apiRequest('/api/sections'),
    apiRequest('/api/teachers'),
  ]);
  const teacher = teachers.find((candidate) => candidate.assigned_section);
  const section = sections.find(
    (candidate) => candidate.name === teacher.assigned_section
  );
  const name = `Task 6 Searchable ${Date.now()}`;
  const created = await apiRequest('/api/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      grade_level: section.grade_level,
      section: section.name,
      adviser: teacher.name,
      email: 'task6@example.test',
    }),
  });
  assert.equal(created.response.status, 201);
  return created.body;
}

async function cleanStudentHistory(studentId) {
  await pool.query('DELETE FROM activity_logs WHERE student_record_id = $1', [
    studentId,
  ]);
  await pool.query('DELETE FROM students WHERE id = $1', [studentId]);
}

before(async () => {
  const identity = await pool.query('SELECT current_database() AS database');
  assert.equal(identity.rows[0].database, testDatabaseName);
  assert.equal(
    (await pool.query('SELECT COUNT(*)::int AS count FROM activity_logs')).rows[0]
      .count,
    0,
    'Task 6 tests require an empty isolated activity log.'
  );
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await pool.end();
});

test('dashboard reports database counts, zero distributions, and empty history', async () => {
  const { response, body } = await apiRequest('/api/dashboard/overview');
  assert.equal(response.status, 200);
  assert.deepEqual(body.summary, {
    total_enrolled_students: 7,
    total_configured_grade_levels: 6,
    represented_grade_levels: 4,
    total_configured_sections: 12,
    sections_with_enrolled_students: 7,
    total_teachers: 12,
    assigned_class_advisers: 7,
    available_teachers: 5,
  });
  assert.equal(body.enrollment_distribution.by_grade_level.length, 6);
  assert.equal(body.enrollment_distribution.by_section.length, 12);
  assert.equal(
    body.enrollment_distribution.by_section.filter(
      (section) => section.student_count === 0
    ).length,
    5
  );
  assert.equal(
    body.enrollment_distribution.by_grade_level.reduce(
      (sum, grade) => sum + grade.student_count,
      0
    ),
    7
  );
  assert.deepEqual(
    body.enrollment_distribution.by_grade_level.map((grade) => grade.grade_level),
    ['Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12']
  );
  assert.deepEqual(body.recent_enrollments.map((student) => student.id), [7, 6, 5, 4, 3]);
  assert.deepEqual(body.recent_activities, []);
  assert.deepEqual(body.activity_summary, {
    total_activities: 0,
    enrollment_activities: 0,
    update_activities: 0,
    deletion_activities: 0,
  });
});

test('activity API preserves enrollment, update, and deletion history', async () => {
  const student = await createStudent();

  try {
    const updatedName = `${student.name} Updated`;
    const updated = await apiRequest(`/api/students/${student.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: updatedName,
        grade_level: student.grade_level,
        section: student.section,
        adviser: student.adviser,
        email: student.email,
      }),
    });
    assert.equal(updated.response.status, 200);

    const deleted = await apiRequest(`/api/students/${student.id}`, {
      method: 'DELETE',
    });
    assert.equal(deleted.response.status, 200);

    await pool.query(
      `UPDATE activity_logs
       SET created_at = CURRENT_TIMESTAMP
       WHERE student_record_id = $1`,
      [student.id]
    );

    const history = await apiRequest(
      `/api/activities?search=${student.id}&limit=2&page=1`
    );
    assert.equal(history.response.status, 200);
    assert.equal(history.body.pagination.total, 3);
    assert.equal(history.body.pagination.total_pages, 2);
    assert.deepEqual(
      history.body.data.map((activity) => activity.activity_type),
      ['STUDENT_DELETED', 'STUDENT_UPDATED']
    );
    assert.ok(history.body.data.every((activity) => activity.student_id === null));
    assert.equal(history.body.data[0].student_record_id, student.id);
    assert.equal(history.body.data[0].student_snapshot.name, updatedName);
    assert.deepEqual(history.body.data[1].changed_fields, ['name']);

    const activityDate = history.body.data[0].created_at.slice(0, 10);
    const dateRange = await apiRequest(
      `/api/activities?start_date=${activityDate}&end_date=${activityDate}` +
        `&search=${student.id}`
    );
    assert.equal(dateRange.body.pagination.total, 3);

    const enrollment = await apiRequest(
      `/api/activities?type=STUDENT_ENROLLED&search=${encodeURIComponent(student.name)}`
    );
    assert.equal(enrollment.body.pagination.total, 1);

    const summary = await apiRequest('/api/activities/summary');
    assert.deepEqual(summary.body, {
      total_activities: 3,
      enrollment_activities: 1,
      update_activities: 1,
      deletion_activities: 1,
    });
  } finally {
    await cleanStudentHistory(student.id);
  }
});

test('activity validation rejects invalid pagination, filters, dates, and unknown keys', async () => {
  const invalidQueries = [
    '?page=0',
    '?limit=101',
    '?type=ADMIN_LOGIN',
    '?start_date=2026-02-30',
    '?start_date=2026-02-02&end_date=2026-02-01',
    '?sort=description',
  ];
  for (const query of invalidQueries) {
    const result = await apiRequest(`/api/activities${query}`);
    assert.equal(result.response.status, 400);
    assert.equal(result.body.code, 'INVALID_QUERY_PARAMETERS');
  }
});

test('student list supports search, filters, deterministic sorting, and pagination', async () => {
  const legacy = await apiRequest('/api/students');
  assert.equal(legacy.response.status, 200);
  assert.ok(Array.isArray(legacy.body));
  assert.equal(legacy.body.length, 7);

  const first = legacy.body[0];
  const filtered = await apiRequest(
    `/api/students?grade_level=${encodeURIComponent(first.grade_level)}` +
      `&section=${encodeURIComponent(first.section)}` +
      `&adviser=${encodeURIComponent(first.adviser)}` +
      '&sort=name&direction=desc&page=1&limit=2'
  );
  assert.equal(filtered.response.status, 200);
  assert.ok(Array.isArray(filtered.body.data));
  assert.equal(filtered.body.pagination.page, 1);
  assert.equal(filtered.body.pagination.limit, 2);
  assert.ok(filtered.body.data.every((student) => student.section === first.section));

  const search = await apiRequest(
    `/api/students?search=${encodeURIComponent(first.name)}&page=1&limit=10`
  );
  assert.ok(search.body.data.some((student) => student.id === first.id));

  const ordered = await apiRequest(
    '/api/students?page=1&limit=3&sort=id&direction=desc'
  );
  assert.deepEqual(ordered.body.data.map((student) => student.id), [7, 6, 5]);
  assert.equal(ordered.body.pagination.total, 7);
  assert.equal(ordered.body.pagination.total_pages, 3);
});

test('student query values are parameterized and sort input is allowlisted', async () => {
  const shapedSearch = await apiRequest(
    `/api/students?search=${encodeURIComponent("' OR 1=1 --")}`
  );
  assert.equal(shapedSearch.response.status, 200);
  assert.equal(shapedSearch.body.pagination.total, 0);

  const invalidSort = await apiRequest(
    `/api/students?sort=${encodeURIComponent('id; DROP TABLE students')}`
  );
  assert.equal(invalidSort.response.status, 400);
  assert.equal(invalidSort.body.code, 'INVALID_QUERY_PARAMETERS');

  const intact = await apiRequest('/api/students');
  assert.equal(intact.body.length, 7);
});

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

function postStudent(student) {
  return apiRequest('/api/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(student),
  });
}

async function getEnrollmentOptions() {
  const [{ body: sections }, { body: teachers }] = await Promise.all([
    apiRequest('/api/sections'),
    apiRequest('/api/teachers'),
  ]);
  return { sections, teachers };
}

function findAssignedOption(sections, teachers) {
  const teacher = teachers.find((candidate) => candidate.assigned_section);
  const section = sections.find(
    (candidate) => candidate.name === teacher.assigned_section
  );
  return { section, teacher };
}

function findUnassignedOptions(sections, teachers, teacherCount = 1) {
  const assignedSectionNames = new Set(
    teachers.map((teacher) => teacher.assigned_section).filter(Boolean)
  );
  return {
    section: sections.find(
      (candidate) => !assignedSectionNames.has(candidate.name)
    ),
    teachers: teachers
      .filter((candidate) => !candidate.assigned_section)
      .slice(0, teacherCount),
  };
}

async function removeTestStudent(studentId) {
  await pool.query(
    'DELETE FROM activity_logs WHERE student_record_id = $1',
    [studentId]
  );
  await pool.query('DELETE FROM students WHERE id = $1', [studentId]);
}

async function activityCount() {
  const result = await pool.query(
    'SELECT COUNT(*)::int AS count FROM activity_logs'
  );
  return result.rows[0].count;
}

async function expectNoNewActivity(action) {
  const beforeCount = await activityCount();
  const result = await action();
  assert.equal(await activityCount(), beforeCount);
  return result;
}

async function clearTestAssignment(teacherId, sectionId) {
  await pool.query(
    `UPDATE teachers
     SET assigned_section_id = NULL
     WHERE id = $1 AND assigned_section_id = $2`,
    [teacherId, sectionId]
  );
}

before(async () => {
  const identity = await pool.query('SELECT current_database() AS database');
  assert.equal(identity.rows[0].database, testDatabaseName);

  const migrations = await pool.query(
    `SELECT version
     FROM schema_migrations
     WHERE version IN (
       '001_normalize_student_relationships',
       '002_create_activity_logs'
     )
     ORDER BY version`
  );
  assert.deepEqual(
    migrations.rows.map((row) => row.version),
    ['001_normalize_student_relationships', '002_create_activity_logs']
  );

  assert.equal(await activityCount(), 0, 'Tests require an empty activity log');

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await pool.end();
});

test('migration preserves records and enforces normalized relationships', async () => {
  const counts = await pool.query(
    `SELECT (SELECT COUNT(*)::int FROM students) AS students,
            (SELECT COUNT(*)::int FROM sections) AS sections,
            (SELECT COUNT(*)::int FROM teachers) AS teachers`
  );
  assert.deepEqual(counts.rows[0], {
    students: 7,
    sections: 12,
    teachers: 12,
  });

  const ids = await pool.query('SELECT id FROM students ORDER BY id');
  assert.deepEqual(
    ids.rows.map((row) => row.id),
    [1, 2, 3, 4, 5, 6, 7]
  );

  const columns = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = 'students'
     ORDER BY ordinal_position`
  );
  assert.deepEqual(
    columns.rows.map((row) => row.column_name),
    [
      'id',
      'name',
      'legacy_grade_level',
      'legacy_section',
      'legacy_adviser',
      'email',
      'date_enrolled',
      'section_id',
      'adviser_id',
    ]
  );

  const constraints = await pool.query(
    `SELECT constraint_name
     FROM information_schema.table_constraints
     WHERE table_schema = current_schema()
       AND table_name IN ('students', 'teachers')`
  );
  const names = new Set(constraints.rows.map((row) => row.constraint_name));
  for (const required of [
    'teachers_assigned_section_id_key',
    'students_section_id_fkey',
    'students_adviser_id_fkey',
    'students_adviser_section_fkey',
  ]) {
    assert.ok(names.has(required), `Missing constraint ${required}`);
  }

  const activityTable = await pool.query(
    `SELECT to_regclass('activity_logs')::text AS table_name`
  );
  assert.equal(activityTable.rows[0].table_name, 'activity_logs');
});

test('database constraints reject duplicate and mismatched adviser relationships', async () => {
  const assignedTeachers = await pool.query(
    `SELECT id, assigned_section_id
     FROM teachers
     WHERE assigned_section_id IS NOT NULL
     ORDER BY id
     LIMIT 2`
  );
  const unassignedTeacher = await pool.query(
    `SELECT id
     FROM teachers
     WHERE assigned_section_id IS NULL
     ORDER BY id
     LIMIT 1`
  );

  const duplicateClient = await pool.connect();
  try {
    await duplicateClient.query('BEGIN');
    await assert.rejects(
      duplicateClient.query(
        'UPDATE teachers SET assigned_section_id = $1 WHERE id = $2',
        [
          assignedTeachers.rows[0].assigned_section_id,
          unassignedTeacher.rows[0].id,
        ]
      ),
      (error) => error.code === '23505'
    );
  } finally {
    await duplicateClient.query('ROLLBACK');
    duplicateClient.release();
  }

  const mismatchClient = await pool.connect();
  try {
    await mismatchClient.query('BEGIN');
    await assert.rejects(
      mismatchClient.query(
        `INSERT INTO students (name, section_id, adviser_id)
         VALUES ($1, $2, $3)`,
        [
          'Task 3 Constraint Mismatch',
          assignedTeachers.rows[0].assigned_section_id,
          assignedTeachers.rows[1].id,
        ]
      ),
      (error) => error.code === '23503'
    );
  } finally {
    await mismatchClient.query('ROLLBACK');
    mismatchClient.release();
  }
});

test('GET endpoints preserve existing response contracts', async () => {
  const students = await apiRequest('/api/students');
  const sections = await apiRequest('/api/sections');
  const teachers = await apiRequest('/api/teachers');

  assert.equal(students.response.status, 200);
  assert.equal(students.body.length, 7);
  assert.deepEqual(
    students.body.map((student) => student.id),
    [1, 2, 3, 4, 5, 6, 7]
  );
  assert.ok(students.body.every((student) => student.grade_level));
  assert.ok(students.body.every((student) => student.section));
  assert.ok(students.body.every((student) => student.adviser));

  assert.equal(sections.response.status, 200);
  assert.equal(sections.body.length, 12);
  assert.equal(teachers.response.status, 200);
  assert.equal(teachers.body.length, 12);
  assert.equal(
    teachers.body.filter((teacher) => teacher.assigned_section).length,
    7
  );
});

test('local Vite development origin remains allowed by CORS', async () => {
  const response = await fetch(`${baseUrl}/api/students`, {
    headers: { Origin: 'http://localhost:5173' },
  });
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get('access-control-allow-origin'),
    'http://localhost:5173'
  );
});

test('disallowed browser origins receive a generic CORS response without a stack trace', async () => {
  const response = await fetch(`${baseUrl}/api/students`, {
    headers: { Origin: 'https://untrusted.example' },
  });
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.deepEqual(body, { error: 'Origin is not allowed by CORS' });
  assert.equal(JSON.stringify(body).includes('server\\app.js'), false);
});

test('valid enrollment into an assigned section preserves its adviser', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const { section, teacher } = findAssignedOption(sections, teachers);
  const result = await postStudent({
    name: `Task 3 Assigned Section ${Date.now()}`,
    grade_level: section.grade_level,
    section: section.name,
    adviser: teacher.name,
  });

  assert.equal(result.response.status, 201);
  assert.equal(result.body.section, section.name);
  assert.equal(result.body.adviser, teacher.name);

  try {
    const persisted = await pool.query(
      'SELECT section_id, adviser_id FROM students WHERE id = $1',
      [result.body.id]
    );
    assert.deepEqual(persisted.rows[0], {
      section_id: section.id,
      adviser_id: teacher.id,
    });

    const activities = await pool.query(
      `SELECT activity_type,
              student_id,
              student_record_id,
              description,
              student_snapshot
       FROM activity_logs
       WHERE student_record_id = $1`,
      [result.body.id]
    );
    assert.equal(activities.rowCount, 1);
    assert.equal(activities.rows[0].activity_type, 'STUDENT_ENROLLED');
    assert.equal(activities.rows[0].student_id, result.body.id);
    assert.equal(activities.rows[0].student_record_id, result.body.id);
    assert.equal(activities.rows[0].student_snapshot.name, result.body.name);
    assert.equal(activities.rows[0].student_snapshot.email, undefined);
  } finally {
    await removeTestStudent(result.body.id);
  }
});

test('valid enrollment assigns an available teacher to an unassigned section', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const options = findUnassignedOptions(sections, teachers);
  const teacher = options.teachers[0];
  const result = await postStudent({
    name: `Task 3 Unassigned Section ${Date.now()}`,
    grade_level: options.section.grade_level,
    section: options.section.name,
    adviser: teacher.name,
    email: 'task3.student@example.test',
  });

  assert.equal(result.response.status, 201);
  assert.equal(result.body.email, 'task3.student@example.test');

  try {
    const assignment = await pool.query(
      'SELECT assigned_section_id FROM teachers WHERE id = $1',
      [teacher.id]
    );
    assert.equal(assignment.rows[0].assigned_section_id, options.section.id);

    const laterList = await apiRequest('/api/students');
    assert.ok(laterList.body.some((student) => student.id === result.body.id));

    const activity = await pool.query(
      'SELECT id FROM activity_logs WHERE student_record_id = $1',
      [result.body.id]
    );
    assert.equal(activity.rowCount, 1);
  } finally {
    await removeTestStudent(result.body.id);
    await clearTestAssignment(teacher.id, options.section.id);
  }
});

test('activity history survives future student deletion semantics', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const { section, teacher } = findAssignedOption(sections, teachers);
  const result = await postStudent({
    name: `Task 4 Deletion Semantics ${Date.now()}`,
    grade_level: section.grade_level,
    section: section.name,
    adviser: teacher.name,
  });
  assert.equal(result.response.status, 201);

  try {
    await pool.query('DELETE FROM students WHERE id = $1', [result.body.id]);
    const activity = await pool.query(
      `SELECT student_id, student_record_id
       FROM activity_logs
       WHERE student_record_id = $1`,
      [result.body.id]
    );
    assert.equal(activity.rowCount, 1);
    assert.equal(activity.rows[0].student_id, null);
    assert.equal(activity.rows[0].student_record_id, result.body.id);
  } finally {
    await pool.query(
      'DELETE FROM activity_logs WHERE student_record_id = $1',
      [result.body.id]
    );
    await pool.query('DELETE FROM students WHERE id = $1', [result.body.id]);
  }
});

test('missing fields, invalid types, and invalid email return 400 without inserts', async () => {
  const before = await pool.query('SELECT COUNT(*)::int AS count FROM students');
  const cases = [
    {},
    { name: 42, grade_level: 'Grade 7', section: 'St. Jude', adviser: 'Ms. Reyes' },
    { name: 'x'.repeat(101), grade_level: 'Grade 7', section: 'St. Jude', adviser: 'Ms. Reyes' },
    { name: 'Invalid Email', grade_level: 'Grade 7', section: 'St. Jude', adviser: 'Ms. Reyes', email: 'not-an-email' },
  ];

  for (const input of cases) {
    const result = await expectNoNewActivity(() => postStudent(input));
    assert.equal(result.response.status, 400);
    assert.equal(result.body.code, 'INVALID_STUDENT_INPUT');
  }

  const afterCount = await pool.query('SELECT COUNT(*)::int AS count FROM students');
  assert.equal(afterCount.rows[0].count, before.rows[0].count);
});

test('invalid grade-section combination and nonexistent section return 400', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const { section, teacher } = findAssignedOption(sections, teachers);
  const otherGrade = sections.find(
    (candidate) => candidate.grade_level !== section.grade_level
  ).grade_level;

  const mismatch = await expectNoNewActivity(() => postStudent({
    name: 'Invalid Grade Combination',
    grade_level: otherGrade,
    section: section.name,
    adviser: teacher.name,
  }));
  assert.equal(mismatch.response.status, 400);
  assert.equal(mismatch.body.code, 'GRADE_SECTION_MISMATCH');

  const missing = await expectNoNewActivity(() => postStudent({
    name: 'Missing Section',
    grade_level: section.grade_level,
    section: 'Section That Does Not Exist',
    adviser: teacher.name,
  }));
  assert.equal(missing.response.status, 400);
  assert.equal(missing.body.code, 'SECTION_NOT_FOUND');
});

test('nonexistent teacher returns 400 without inserting a student', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const { section } = findAssignedOption(sections, teachers);
  const result = await expectNoNewActivity(() => postStudent({
    name: 'Missing Teacher',
    grade_level: section.grade_level,
    section: section.name,
    adviser: 'Teacher That Does Not Exist',
  }));

  assert.equal(result.response.status, 400);
  assert.equal(result.body.code, 'TEACHER_NOT_FOUND');
});

test('a different adviser cannot replace an assigned section adviser', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const assigned = findAssignedOption(sections, teachers);
  const available = teachers.find((teacher) => !teacher.assigned_section);
  const result = await expectNoNewActivity(() => postStudent({
    name: 'Invalid Section Adviser',
    grade_level: assigned.section.grade_level,
    section: assigned.section.name,
    adviser: available.name,
  }));

  assert.equal(result.response.status, 409);
  assert.equal(result.body.code, 'SECTION_ADVISER_CONFLICT');
});

test('a teacher assigned elsewhere cannot be assigned to another section', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const assigned = findAssignedOption(sections, teachers);
  const unassigned = findUnassignedOptions(sections, teachers);
  const result = await expectNoNewActivity(() => postStudent({
    name: 'Invalid Teacher Assignment',
    grade_level: unassigned.section.grade_level,
    section: unassigned.section.name,
    adviser: assigned.teacher.name,
  }));

  assert.equal(result.response.status, 409);
  assert.equal(result.body.code, 'TEACHER_ASSIGNMENT_CONFLICT');
});

test('concurrent adviser assignment allows one winner and no partial loser', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const options = findUnassignedOptions(sections, teachers, 2);
  assert.equal(options.teachers.length, 2);

  const beforeActivityCount = await activityCount();
  const requests = options.teachers.map((teacher, index) =>
    postStudent({
      name: `Task 3 Concurrent ${index} ${Date.now()}`,
      grade_level: options.section.grade_level,
      section: options.section.name,
      adviser: teacher.name,
    })
  );
  const results = await Promise.all(requests);
  const successes = results.filter((result) => result.response.status === 201);
  const conflicts = results.filter((result) => result.response.status === 409);

  assert.equal(successes.length, 1);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].body.code, 'SECTION_ADVISER_CONFLICT');
  assert.equal(await activityCount(), beforeActivityCount + 1);

  const winner = successes[0].body;
  const winnerTeacher = options.teachers.find(
    (teacher) => teacher.name === winner.adviser
  );

  try {
    const students = await pool.query(
      'SELECT id FROM students WHERE section_id = $1 AND name LIKE $2',
      [options.section.id, 'Task 3 Concurrent%']
    );
    assert.equal(students.rowCount, 1);
  } finally {
    await removeTestStudent(winner.id);
    await clearTestAssignment(winnerTeacher.id, options.section.id);
  }
});

test('forced insert failure rolls back student and teacher assignment', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const options = findUnassignedOptions(sections, teachers);
  const teacher = options.teachers[0];
  const forcedName = 'Task 3 Forced Enrollment Failure';

  await pool.query(`
    CREATE OR REPLACE FUNCTION task3_force_enrollment_failure()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.name = '${forcedName}' THEN
        RAISE EXCEPTION 'Task 3 forced insert failure';
      END IF;
      RETURN NEW;
    END;
    $$;

    CREATE TRIGGER task3_force_enrollment_failure_trigger
    BEFORE INSERT ON students
    FOR EACH ROW
    EXECUTE FUNCTION task3_force_enrollment_failure();
  `);

  try {
    const beforeActivityCount = await activityCount();
    const result = await postStudent({
      name: forcedName,
      grade_level: options.section.grade_level,
      section: options.section.name,
      adviser: teacher.name,
    });
    assert.equal(result.response.status, 500);

    const student = await pool.query(
      'SELECT id FROM students WHERE name = $1',
      [forcedName]
    );
    assert.equal(student.rowCount, 0);

    const assignment = await pool.query(
      'SELECT assigned_section_id FROM teachers WHERE id = $1',
      [teacher.id]
    );
    assert.equal(assignment.rows[0].assigned_section_id, null);
    assert.equal(await activityCount(), beforeActivityCount);
  } finally {
    await pool.query(
      'DROP TRIGGER IF EXISTS task3_force_enrollment_failure_trigger ON students'
    );
    await pool.query(
      'DROP FUNCTION IF EXISTS task3_force_enrollment_failure()'
    );
  }
});

test('forced activity insertion failure rolls back enrollment and assignment', async () => {
  const { sections, teachers } = await getEnrollmentOptions();
  const options = findUnassignedOptions(sections, teachers);
  const teacher = options.teachers[0];
  const forcedName = 'Task 4 Forced Activity Failure';

  await pool.query(`
    CREATE OR REPLACE FUNCTION task4_force_activity_failure()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.student_snapshot->>'name' = '${forcedName}' THEN
        RAISE EXCEPTION 'Task 4 forced activity failure';
      END IF;
      RETURN NEW;
    END;
    $$;

    CREATE TRIGGER task4_force_activity_failure_trigger
    BEFORE INSERT ON activity_logs
    FOR EACH ROW
    EXECUTE FUNCTION task4_force_activity_failure();
  `);

  try {
    const beforeActivityCount = await activityCount();
    const result = await postStudent({
      name: forcedName,
      grade_level: options.section.grade_level,
      section: options.section.name,
      adviser: teacher.name,
    });
    assert.equal(result.response.status, 500);

    const student = await pool.query(
      'SELECT id FROM students WHERE name = $1',
      [forcedName]
    );
    assert.equal(student.rowCount, 0);

    const assignment = await pool.query(
      'SELECT assigned_section_id FROM teachers WHERE id = $1',
      [teacher.id]
    );
    assert.equal(assignment.rows[0].assigned_section_id, null);
    assert.equal(await activityCount(), beforeActivityCount);
  } finally {
    await pool.query(
      'DROP TRIGGER IF EXISTS task4_force_activity_failure_trigger ON activity_logs'
    );
    await pool.query(
      'DROP FUNCTION IF EXISTS task4_force_activity_failure()'
    );
  }
});

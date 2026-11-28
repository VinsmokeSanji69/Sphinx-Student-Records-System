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
  throw new Error('CRUD tests require an isolated *_task3_test database.');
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
  return { body, response };
}

function postStudent(student) {
  return apiRequest('/api/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(student),
  });
}

function putStudent(id, student) {
  return apiRequest(`/api/students/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(student),
  });
}

async function enrollmentOptions() {
  const [{ body: sections }, { body: teachers }] = await Promise.all([
    apiRequest('/api/sections'),
    apiRequest('/api/teachers'),
  ]);
  return { sections, teachers };
}

function assignedOption(sections, teachers, excludedSection) {
  const teacher = teachers.find(
    (candidate) =>
      candidate.assigned_section &&
      candidate.assigned_section !== excludedSection
  );
  return {
    section: sections.find(
      (candidate) => candidate.name === teacher.assigned_section
    ),
    teacher,
  };
}

function unassignedOptions(sections, teachers, count = 1) {
  const assignedNames = new Set(
    teachers.map((teacher) => teacher.assigned_section).filter(Boolean)
  );
  return {
    section: sections.find((section) => !assignedNames.has(section.name)),
    teachers: teachers
      .filter((teacher) => !teacher.assigned_section)
      .slice(0, count),
  };
}

function requestBody(student) {
  return {
    name: student.name,
    grade_level: student.grade_level,
    section: student.section,
    adviser: student.adviser,
    email: student.email,
  };
}

async function createTemporaryStudent(label = 'CRUD Student') {
  const { sections, teachers } = await enrollmentOptions();
  const option = assignedOption(sections, teachers);
  const result = await postStudent({
    name: `${label} ${Date.now()}`,
    grade_level: option.section.grade_level,
    section: option.section.name,
    adviser: option.teacher.name,
  });
  assert.equal(result.response.status, 201);
  return { ...option, student: result.body };
}

async function removeTemporaryStudent(studentId) {
  await pool.query(
    'DELETE FROM activity_logs WHERE student_record_id = $1',
    [studentId]
  );
  await pool.query('DELETE FROM students WHERE id = $1', [studentId]);
}

async function clearAssignment(teacherId, sectionId) {
  await pool.query(
    `UPDATE teachers
     SET assigned_section_id = NULL
     WHERE id = $1 AND assigned_section_id = $2`,
    [teacherId, sectionId]
  );
}

async function activitiesFor(studentId) {
  return (
    await pool.query(
      `SELECT activity_type,
              student_id,
              student_record_id,
              student_snapshot,
              created_at
       FROM activity_logs
       WHERE student_record_id = $1
       ORDER BY id`,
      [studentId]
    )
  ).rows;
}

async function totalActivityCount() {
  return (
    await pool.query('SELECT COUNT(*)::int AS count FROM activity_logs')
  ).rows[0].count;
}

before(async () => {
  const identity = await pool.query('SELECT current_database() AS database');
  assert.equal(identity.rows[0].database, testDatabaseName);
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

test('GET /api/students/:id validates IDs and retrieves complete records', async () => {
  const existing = await apiRequest('/api/students/1');
  assert.equal(existing.response.status, 200);
  assert.equal(existing.body.id, 1);
  for (const field of [
    'name',
    'grade_level',
    'section',
    'adviser',
    'email',
    'date_enrolled',
  ]) {
    assert.ok(Object.hasOwn(existing.body, field));
  }

  for (const invalidId of ['abc', '0', '-1', '1.5']) {
    const invalid = await apiRequest(`/api/students/${invalidId}`);
    assert.equal(invalid.response.status, 400);
    assert.equal(invalid.body.code, 'INVALID_STUDENT_ID');
  }

  const missing = await apiRequest('/api/students/999999999');
  assert.equal(missing.response.status, 404);
  assert.equal(missing.body.code, 'STUDENT_NOT_FOUND');

  const missingUpdate = await putStudent(
    999999999,
    requestBody(existing.body)
  );
  assert.equal(missingUpdate.response.status, 404);
  assert.equal(missingUpdate.body.code, 'STUDENT_NOT_FOUND');
});

test('meaningful update preserves ID/date and creates one update activity', async () => {
  const temporary = await createTemporaryStudent('Information Update');
  const original = temporary.student;

  try {
    const result = await putStudent(original.id, {
      ...requestBody(original),
      name: `${original.name} Updated`,
      email: 'updated.student@example.test',
    });
    assert.equal(result.response.status, 200);
    assert.equal(result.body.id, original.id);
    assert.equal(result.body.date_enrolled, original.date_enrolled);
    assert.equal(result.body.name, `${original.name} Updated`);
    assert.equal(result.body.email, 'updated.student@example.test');

    const activities = await activitiesFor(original.id);
    assert.deepEqual(
      activities.map((activity) => activity.activity_type),
      ['STUDENT_ENROLLED', 'STUDENT_UPDATED']
    );
    assert.deepEqual(
      activities[1].student_snapshot.changedFields,
      ['name', 'email']
    );
  } finally {
    await removeTemporaryStudent(original.id);
  }
});

test('identical PUT is a no-op and creates no update activity', async () => {
  const temporary = await createTemporaryStudent('No Change');
  const student = temporary.student;

  try {
    const before = await activitiesFor(student.id);
    const result = await putStudent(student.id, requestBody(student));
    assert.equal(result.response.status, 200);
    assert.deepEqual(result.body, student);
    const afterActivities = await activitiesFor(student.id);
    assert.equal(afterActivities.length, before.length);
    assert.equal(
      afterActivities.filter(
        (activity) => activity.activity_type === 'STUDENT_UPDATED'
      ).length,
      0
    );
  } finally {
    await removeTemporaryStudent(student.id);
  }
});

test('student transfer assigns an available adviser and preserves old assignment', async () => {
  const temporary = await createTemporaryStudent('Transfer Student');
  const original = temporary.student;
  const { sections, teachers } = await enrollmentOptions();
  const target = unassignedOptions(sections, teachers);
  const targetTeacher = target.teachers[0];

  try {
    const result = await putStudent(original.id, {
      ...requestBody(original),
      grade_level: target.section.grade_level,
      section: target.section.name,
      adviser: targetTeacher.name,
    });
    assert.equal(result.response.status, 200);
    assert.equal(result.body.section, target.section.name);
    assert.equal(result.body.adviser, targetTeacher.name);

    const oldAdviser = await pool.query(
      `SELECT section.name
       FROM teachers teacher
       JOIN sections section ON section.id = teacher.assigned_section_id
       WHERE teacher.name = $1`,
      [temporary.teacher.name]
    );
    assert.equal(oldAdviser.rows[0].name, temporary.section.name);

    const newAdviser = await pool.query(
      'SELECT assigned_section_id FROM teachers WHERE id = $1',
      [targetTeacher.id]
    );
    assert.equal(newAdviser.rows[0].assigned_section_id, target.section.id);

    const activities = await activitiesFor(original.id);
    assert.equal(activities.at(-1).activity_type, 'STUDENT_UPDATED');
    assert.deepEqual(
      [...activities.at(-1).student_snapshot.changedFields].sort(),
      ['adviser', 'grade_level', 'section']
    );
  } finally {
    await removeTemporaryStudent(original.id);
    await clearAssignment(targetTeacher.id, target.section.id);
  }
});

test('invalid update relationships return errors without changes or activities', async () => {
  const temporary = await createTemporaryStudent('Invalid Update');
  const student = temporary.student;
  const { sections, teachers } = await enrollmentOptions();
  const otherGrade = sections.find(
    (section) => section.grade_level !== student.grade_level
  ).grade_level;
  const availableTeacher = teachers.find(
    (teacher) => !teacher.assigned_section
  );
  const unassigned = unassignedOptions(sections, teachers);
  const beforeActivities = await activitiesFor(student.id);

  try {
    const mismatch = await putStudent(student.id, {
      ...requestBody(student),
      grade_level: otherGrade,
    });
    assert.equal(mismatch.response.status, 400);
    assert.equal(mismatch.body.code, 'GRADE_SECTION_MISMATCH');

    const sectionConflict = await putStudent(student.id, {
      ...requestBody(student),
      adviser: availableTeacher.name,
    });
    assert.equal(sectionConflict.response.status, 409);
    assert.equal(sectionConflict.body.code, 'SECTION_ADVISER_CONFLICT');

    const teacherConflict = await putStudent(student.id, {
      ...requestBody(student),
      grade_level: unassigned.section.grade_level,
      section: unassigned.section.name,
      adviser: temporary.teacher.name,
    });
    assert.equal(teacherConflict.response.status, 409);
    assert.equal(teacherConflict.body.code, 'TEACHER_ASSIGNMENT_CONFLICT');

    const unchanged = await apiRequest(`/api/students/${student.id}`);
    assert.deepEqual(unchanged.body, student);
    assert.equal((await activitiesFor(student.id)).length, beforeActivities.length);
  } finally {
    await removeTemporaryStudent(student.id);
  }
});

test('concurrent update and enrollment permit one section-adviser winner', async () => {
  const temporary = await createTemporaryStudent('Concurrent Update');
  const { sections, teachers } = await enrollmentOptions();
  const target = unassignedOptions(sections, teachers, 2);
  const beforeActivities = await totalActivityCount();

  const updateRequest = putStudent(temporary.student.id, {
    ...requestBody(temporary.student),
    grade_level: target.section.grade_level,
    section: target.section.name,
    adviser: target.teachers[0].name,
  });
  const enrollmentRequest = postStudent({
    name: `Concurrent Enrollment ${Date.now()}`,
    grade_level: target.section.grade_level,
    section: target.section.name,
    adviser: target.teachers[1].name,
  });

  const results = await Promise.all([updateRequest, enrollmentRequest]);
  const successes = results.filter((result) =>
    [200, 201].includes(result.response.status)
  );
  const conflicts = results.filter((result) => result.response.status === 409);
  assert.equal(successes.length, 1);
  assert.equal(conflicts.length, 1);
  assert.equal(await totalActivityCount(), beforeActivities + 1);

  const enrollmentResult = results[1];
  try {
    const assigned = await pool.query(
      'SELECT id FROM teachers WHERE assigned_section_id = $1',
      [target.section.id]
    );
    assert.equal(assigned.rowCount, 1);
  } finally {
    if (enrollmentResult.response.status === 201) {
      await removeTemporaryStudent(enrollmentResult.body.id);
    }
    await removeTemporaryStudent(temporary.student.id);
    for (const teacher of target.teachers) {
      await clearAssignment(teacher.id, target.section.id);
    }
  }
});

test('successful deletion preserves history and unrelated database records', async () => {
  const temporary = await createTemporaryStudent('Delete Student');
  const student = temporary.student;
  const beforeCounts = (
    await pool.query(
      `SELECT (SELECT COUNT(*)::int FROM students) students,
              (SELECT COUNT(*)::int FROM sections) sections,
              (SELECT COUNT(*)::int FROM teachers) teachers`
    )
  ).rows[0];

  try {
    const result = await apiRequest(`/api/students/${student.id}`, {
      method: 'DELETE',
    });
    assert.equal(result.response.status, 200);
    assert.equal(result.body.student.id, student.id);
    assert.equal(result.body.student.date_enrolled, student.date_enrolled);

    const missing = await apiRequest(`/api/students/${student.id}`);
    assert.equal(missing.response.status, 404);

    const afterCounts = (
      await pool.query(
        `SELECT (SELECT COUNT(*)::int FROM students) students,
                (SELECT COUNT(*)::int FROM sections) sections,
                (SELECT COUNT(*)::int FROM teachers) teachers`
      )
    ).rows[0];
    assert.equal(afterCounts.students, beforeCounts.students - 1);
    assert.equal(afterCounts.sections, beforeCounts.sections);
    assert.equal(afterCounts.teachers, beforeCounts.teachers);

    const activities = await activitiesFor(student.id);
    assert.deepEqual(
      activities.map((activity) => activity.activity_type),
      ['STUDENT_ENROLLED', 'STUDENT_DELETED']
    );
    assert.ok(activities.every((activity) => activity.student_id === null));
    assert.ok(
      activities.every(
        (activity) => activity.student_record_id === student.id
      )
    );

    const adviser = await apiRequest('/api/teachers');
    assert.equal(
      adviser.body.find((teacher) => teacher.id === temporary.teacher.id)
        .assigned_section,
      temporary.section.name
    );
  } finally {
    await removeTemporaryStudent(student.id);
  }
});

test('deleting a nonexistent student returns 404 and creates no activity', async () => {
  const beforeActivities = await totalActivityCount();
  const result = await apiRequest('/api/students/999999999', {
    method: 'DELETE',
  });
  assert.equal(result.response.status, 404);
  assert.equal(result.body.code, 'STUDENT_NOT_FOUND');
  assert.equal(await totalActivityCount(), beforeActivities);
});

test('forced update activity failure rolls back the student update', async () => {
  const temporary = await createTemporaryStudent('Update Rollback');
  const student = temporary.student;
  const forcedName = 'Task 5 Forced Update Activity Failure';
  const { sections, teachers } = await enrollmentOptions();
  const target = unassignedOptions(sections, teachers);
  const targetTeacher = target.teachers[0];

  await pool.query(`
    CREATE OR REPLACE FUNCTION task5_force_update_activity_failure()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.activity_type = 'STUDENT_UPDATED'
         AND NEW.student_snapshot->>'name' = '${forcedName}' THEN
        RAISE EXCEPTION 'Task 5 forced update activity failure';
      END IF;
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER task5_force_update_activity_failure_trigger
    BEFORE INSERT ON activity_logs
    FOR EACH ROW EXECUTE FUNCTION task5_force_update_activity_failure();
  `);

  try {
    const beforeActivities = await activitiesFor(student.id);
    const result = await putStudent(student.id, {
      ...requestBody(student),
      name: forcedName,
      grade_level: target.section.grade_level,
      section: target.section.name,
      adviser: targetTeacher.name,
    });
    assert.equal(result.response.status, 500);

    const current = await apiRequest(`/api/students/${student.id}`);
    assert.deepEqual(current.body, student);
    assert.equal((await activitiesFor(student.id)).length, beforeActivities.length);

    const assignment = await pool.query(
      'SELECT assigned_section_id FROM teachers WHERE id = $1',
      [targetTeacher.id]
    );
    assert.equal(assignment.rows[0].assigned_section_id, null);
  } finally {
    await pool.query(
      'DROP TRIGGER IF EXISTS task5_force_update_activity_failure_trigger ON activity_logs'
    );
    await pool.query(
      'DROP FUNCTION IF EXISTS task5_force_update_activity_failure()'
    );
    await removeTemporaryStudent(student.id);
    await clearAssignment(targetTeacher.id, target.section.id);
  }
});

test('forced deletion activity failure rolls back the deletion', async () => {
  const temporary = await createTemporaryStudent('Delete Rollback');
  const student = temporary.student;

  await pool.query(`
    CREATE OR REPLACE FUNCTION task5_force_delete_activity_failure()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.activity_type = 'STUDENT_DELETED'
         AND NEW.student_record_id = ${student.id} THEN
        RAISE EXCEPTION 'Task 5 forced deletion activity failure';
      END IF;
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER task5_force_delete_activity_failure_trigger
    BEFORE INSERT ON activity_logs
    FOR EACH ROW EXECUTE FUNCTION task5_force_delete_activity_failure();
  `);

  try {
    const beforeActivities = await activitiesFor(student.id);
    const result = await apiRequest(`/api/students/${student.id}`, {
      method: 'DELETE',
    });
    assert.equal(result.response.status, 500);

    const current = await apiRequest(`/api/students/${student.id}`);
    assert.equal(current.response.status, 200);
    assert.deepEqual(current.body, student);
    assert.equal((await activitiesFor(student.id)).length, beforeActivities.length);
  } finally {
    await pool.query(
      'DROP TRIGGER IF EXISTS task5_force_delete_activity_failure_trigger ON activity_logs'
    );
    await pool.query(
      'DROP FUNCTION IF EXISTS task5_force_delete_activity_failure()'
    );
    await removeTemporaryStudent(student.id);
  }
});

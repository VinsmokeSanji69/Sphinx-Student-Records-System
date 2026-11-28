const assert = require('node:assert/strict');
const test = require('node:test');

const pool = require('../config/db');
const ActivityFactory = require('../factories/ActivityFactory');
const ActivityLogManager = require('../services/ActivityLogManager');

const student = {
  id: 42,
  name: 'Pattern Test Student',
  gradeLevel: 'Grade 10',
  section: 'St. Michael',
  adviser: 'Ms. Reyes',
};

test('ActivityFactory creates enrollment, update, and deletion products', () => {
  const enrolled = ActivityFactory.create(
    ActivityFactory.TYPES.STUDENT_ENROLLED,
    { student }
  );
  const updated = ActivityFactory.create(
    ActivityFactory.TYPES.STUDENT_UPDATED,
    { student, changes: { section: 'St. Luke' } }
  );
  const deleted = ActivityFactory.create(
    ActivityFactory.TYPES.STUDENT_DELETED,
    { student }
  );

  assert.equal(enrolled.activityType, 'STUDENT_ENROLLED');
  assert.equal(updated.activityType, 'STUDENT_UPDATED');
  assert.deepEqual(updated.studentSnapshot.changedFields, ['section']);
  assert.equal(deleted.activityType, 'STUDENT_DELETED');
  assert.equal(enrolled.studentSnapshot.email, undefined);
});

test('ActivityFactory rejects unsupported types and invalid contexts', () => {
  assert.throws(
    () => ActivityFactory.create('UNSUPPORTED', { student }),
    /Unsupported activity type/
  );
  assert.throws(
    () =>
      ActivityFactory.create(ActivityFactory.TYPES.STUDENT_ENROLLED, {
        student: { ...student, id: null },
      }),
    /positive integer/
  );
  assert.throws(
    () =>
      ActivityFactory.create(ActivityFactory.TYPES.STUDENT_UPDATED, {
        student,
        changes: {},
      }),
    /at least one changed field/
  );
});

test('ActivityFactory returns independent activity objects', () => {
  const first = ActivityFactory.create(
    ActivityFactory.TYPES.STUDENT_ENROLLED,
    { student }
  );
  const second = ActivityFactory.create(
    ActivityFactory.TYPES.STUDENT_ENROLLED,
    { student }
  );

  assert.notStrictEqual(first, second);
  assert.notStrictEqual(first.studentSnapshot, second.studentSnapshot);
  first.studentSnapshot.name = 'Changed only in first object';
  assert.equal(second.studentSnapshot.name, student.name);
});

test('ActivityLogManager is one explicit instance using the existing pool', () => {
  const first = ActivityLogManager.getInstance();
  const second = ActivityLogManager.getInstance();

  assert.strictEqual(first, second);
  assert.strictEqual(first.databasePool, pool);
  assert.throws(() => new ActivityLogManager(), /getInstance/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { activityMeta, changedFieldLabel, formatActivityTimestamp, validateDateRange } from '../src/utils/activity.js';

test('activity metadata provides meaningful event labels and tones', () => {
  assert.equal(activityMeta('STUDENT_ENROLLED').tone, 'success');
  assert.equal(activityMeta('STUDENT_UPDATED').label, 'Student updated');
  assert.equal(activityMeta('STUDENT_DELETED').icon, 'trash');
});

test('changed field names are presented without fabricating values', () => {
  assert.equal(changedFieldLabel('grade_level'), 'Grade level');
  assert.equal(changedFieldLabel('email'), 'Email address');
  assert.equal(changedFieldLabel('custom_field'), 'Custom field');
});

test('date range validation rejects only reversed ranges', () => {
  assert.equal(validateDateRange('2026-11-28', '2026-11-27'), 'Start date must not be later than end date.');
  assert.equal(validateDateRange('2026-11-27', '2026-11-27'), null);
  assert.equal(validateDateRange('', '2026-11-27'), null);
});

test('activity timestamps are formatted in Philippine time', () => {
  assert.match(formatActivityTimestamp('2026-11-27T16:30:00.000Z', 'en-US'), /Nov 28, 2026/);
  assert.equal(formatActivityTimestamp('invalid'), 'Time unavailable');
});

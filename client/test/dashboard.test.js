import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCalendarDate, formatTimestamp } from '../src/utils/dashboard.js';

test('formatCalendarDate preserves a database calendar date', () => {
  assert.equal(formatCalendarDate('2026-09-05', 'en-US'), 'Sep 5, 2026');
  assert.equal(formatCalendarDate('2026-09-02T16:00:00.000Z', 'en-US'), 'Sep 3, 2026');
});

test('formatCalendarDate rejects invalid values without shifting the date', () => {
  assert.equal(formatCalendarDate(null), 'Date unavailable');
  assert.equal(formatCalendarDate('not-a-date'), 'Date unavailable');
});

test('formatTimestamp returns a readable value and handles invalid input', () => {
  assert.notEqual(formatTimestamp('2026-09-05T12:30:00.000Z', 'en-US'), 'Time unavailable');
  assert.equal(formatTimestamp('invalid'), 'Time unavailable');
});

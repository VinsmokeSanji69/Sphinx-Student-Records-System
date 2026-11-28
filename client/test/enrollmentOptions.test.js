import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findAdviserForSection,
  getGradeLevels,
  getSectionsForGrade,
  getUnassignedTeachers,
} from '../src/utils/enrollmentOptions.js';

const sections = [
  { id: 1, grade_level: 'Grade 7', name: 'St. Jude' },
  { id: 2, grade_level: 'Grade 7', name: 'St. Paul' },
  { id: 3, grade_level: 'Grade 8', name: 'St. Peter' },
];

const teachers = [
  { id: 1, name: 'Assigned Adviser', assigned_section: 'St. Jude' },
  { id: 2, name: 'Available Teacher', assigned_section: null },
];

test('grade selection returns only sections for that grade', () => {
  assert.deepEqual(getSectionsForGrade(sections, 'Grade 7'), sections.slice(0, 2));
  assert.deepEqual(getSectionsForGrade(sections, 'Grade 8'), [sections[2]]);
  assert.deepEqual(getSectionsForGrade(sections, ''), []);
});

test('grade-level options are derived uniquely from database section rows', () => {
  assert.deepEqual(getGradeLevels(sections), ['Grade 7', 'Grade 8']);
});

test('an existing section adviser is selected automatically', () => {
  assert.equal(
    findAdviserForSection(teachers, 'St. Jude'),
    teachers[0]
  );
  assert.equal(findAdviserForSection(teachers, 'St. Paul'), undefined);
});

test('only teachers without a section are available for assignment', () => {
  assert.deepEqual(getUnassignedTeachers(teachers), [teachers[1]]);
});

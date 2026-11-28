import assert from 'node:assert/strict';
import test from 'node:test';
import { formsMatch, normalizeStudentForm, studentToForm, validateStudentForm } from '../src/utils/studentForm.js';

const validForm = {
  name: 'Juan Dela Cruz',
  email: 'juan@example.com',
  grade_level: 'Grade 10',
  section: 'St. Michael',
  adviser: 'Ms. Reyes',
};

test('student form normalization trims text and converts blank email to null', () => {
  assert.deepEqual(normalizeStudentForm({ ...validForm, name: '  Juan Dela Cruz ', email: '  ' }), {
    ...validForm,
    name: 'Juan Dela Cruz',
    email: null,
  });
});

test('student form validation reports required and invalid fields', () => {
  const errors = validateStudentForm({ name: '', email: 'invalid', grade_level: '', section: '', adviser: '' });
  assert.deepEqual(Object.keys(errors).sort(), ['adviser', 'email', 'grade_level', 'name', 'section']);
});

test('form equality ignores surrounding text whitespace and normalizes missing email', () => {
  const student = { ...validForm, email: null };
  const form = studentToForm(student);
  assert.equal(formsMatch(form, { ...form, name: ` ${form.name} ` }), true);
});

export const emptyStudentForm = Object.freeze({
  name: '',
  email: '',
  grade_level: '',
  section: '',
  adviser: '',
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function studentToForm(student) {
  return {
    name: student?.name || '',
    email: student?.email || '',
    grade_level: student?.grade_level || '',
    section: student?.section || '',
    adviser: student?.adviser || '',
  };
}

export function normalizeStudentForm(form) {
  return {
    name: form.name.trim(),
    email: form.email.trim() || null,
    grade_level: form.grade_level,
    section: form.section,
    adviser: form.adviser,
  };
}

export function validateStudentForm(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = 'Enter the student’s full name.';
  else if (form.name.trim().length > 100) errors.name = 'Name must not exceed 100 characters.';
  if (form.email.trim() && !EMAIL_PATTERN.test(form.email.trim())) errors.email = 'Enter a valid email address.';
  if (form.email.trim().length > 100) errors.email = 'Email must not exceed 100 characters.';
  if (!form.grade_level) errors.grade_level = 'Select a grade level.';
  if (!form.section) errors.section = 'Select a section.';
  if (!form.adviser) errors.adviser = 'Select a class adviser.';
  return errors;
}

export function formsMatch(left, right) {
  return JSON.stringify(normalizeStudentForm(left)) === JSON.stringify(normalizeStudentForm(right));
}

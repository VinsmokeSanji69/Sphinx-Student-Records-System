const { ValidationError } = require('../errors/httpErrors');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requiredString(value, field, maxLength) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ValidationError(
      'INVALID_STUDENT_INPUT',
      `${field} is required and must be a non-empty string.`
    );
  }

  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new ValidationError(
      'INVALID_STUDENT_INPUT',
      `${field} must not exceed ${maxLength} characters.`
    );
  }

  return normalized;
}

function optionalEmail(value) {
  if (value === undefined || value === null || value === '') return null;

  if (typeof value !== 'string') {
    throw new ValidationError(
      'INVALID_STUDENT_INPUT',
      'Email must be a string when provided.'
    );
  }

  const normalized = value.trim();
  if (normalized.length > 100 || !EMAIL_PATTERN.test(normalized)) {
    throw new ValidationError(
      'INVALID_STUDENT_INPUT',
      'Email must be a valid address no longer than 100 characters.'
    );
  }

  return normalized;
}

function validateEnrollmentInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError(
      'INVALID_STUDENT_INPUT',
      'Enrollment data must be an object.'
    );
  }

  return {
    name: requiredString(input.name, 'Student name', 100),
    gradeLevel: requiredString(input.grade_level, 'Grade level', 20),
    sectionName: requiredString(input.section, 'Section', 50),
    adviserName: requiredString(input.adviser, 'Adviser', 100),
    email: optionalEmail(input.email),
  };
}

function validateStudentId(value) {
  const normalized = typeof value === 'number' ? String(value) : value;
  if (typeof normalized !== 'string' || !/^[1-9]\d*$/.test(normalized)) {
    throw new ValidationError(
      'INVALID_STUDENT_ID',
      'Student ID must be a positive integer.'
    );
  }

  const id = Number(normalized);
  if (!Number.isSafeInteger(id)) {
    throw new ValidationError(
      'INVALID_STUDENT_ID',
      'Student ID must be a safe positive integer.'
    );
  }

  return id;
}

module.exports = { validateEnrollmentInput, validateStudentId };

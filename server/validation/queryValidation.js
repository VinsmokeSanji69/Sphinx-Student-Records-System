const { ValidationError } = require('../errors/httpErrors');

const ACTIVITY_TYPES = new Set([
  'STUDENT_ENROLLED',
  'STUDENT_UPDATED',
  'STUDENT_DELETED',
]);

function singleValue(value, field) {
  if (Array.isArray(value)) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      `${field} must be supplied only once.`
    );
  }
  return value;
}

function boundedString(value, field, maxLength) {
  const raw = singleValue(value, field);
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') {
    throw new ValidationError('INVALID_QUERY_PARAMETERS', `${field} must be a string.`);
  }
  const normalized = raw.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      `${field} must contain 1 to ${maxLength} characters.`
    );
  }
  return normalized;
}

function positiveInteger(value, field, defaultValue, maximum) {
  const raw = singleValue(value, field);
  if (raw === undefined) return defaultValue;
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      `${field} must be a positive integer.`
    );
  }
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number > maximum) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      `${field} must not exceed ${maximum}.`
    );
  }
  return number;
}

function dateOnly(value, field) {
  const normalized = boundedString(value, field, 10);
  if (normalized === undefined) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      `${field} must use YYYY-MM-DD format.`
    );
  }
  const date = new Date(`${normalized}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== normalized) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      `${field} must be a valid calendar date.`
    );
  }
  return normalized;
}

function rejectUnknown(query, allowed) {
  const unknown = Object.keys(query).find((key) => !allowed.has(key));
  if (unknown) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      `Unsupported query parameter: ${unknown}.`
    );
  }
}

function validateActivityQuery(query) {
  rejectUnknown(
    query,
    new Set(['page', 'limit', 'search', 'type', 'start_date', 'end_date'])
  );
  const type = boundedString(query.type, 'type', 32);
  if (type && !ACTIVITY_TYPES.has(type)) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      'type must be STUDENT_ENROLLED, STUDENT_UPDATED, or STUDENT_DELETED.'
    );
  }
  const startDate = dateOnly(query.start_date, 'start_date');
  const endDate = dateOnly(query.end_date, 'end_date');
  if (startDate && endDate && startDate > endDate) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      'start_date must not be later than end_date.'
    );
  }
  return {
    page: positiveInteger(query.page, 'page', 1, 1_000_000),
    limit: positiveInteger(query.limit, 'limit', 20, 100),
    search: boundedString(query.search, 'search', 100),
    type,
    startDate,
    endDate,
  };
}

const STUDENT_SORT_FIELDS = Object.freeze({
  id: 'student.id',
  name: 'student.name',
  grade_level: "NULLIF(regexp_replace(section.grade_level, '\\D', '', 'g'), '')::int",
  section: 'section.name',
  adviser: 'teacher.name',
  email: 'student.email',
  date_enrolled: 'student.date_enrolled',
});

function validateStudentListQuery(query) {
  rejectUnknown(
    query,
    new Set([
      'page',
      'limit',
      'search',
      'grade_level',
      'section',
      'adviser',
      'sort',
      'direction',
    ])
  );
  const sort = boundedString(query.sort, 'sort', 30) || 'id';
  if (!Object.hasOwn(STUDENT_SORT_FIELDS, sort)) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      `sort must be one of: ${Object.keys(STUDENT_SORT_FIELDS).join(', ')}.`
    );
  }
  const direction = (boundedString(query.direction, 'direction', 4) || 'asc').toLowerCase();
  if (!['asc', 'desc'].includes(direction)) {
    throw new ValidationError(
      'INVALID_QUERY_PARAMETERS',
      'direction must be asc or desc.'
    );
  }
  return {
    page: positiveInteger(query.page, 'page', 1, 1_000_000),
    limit: positiveInteger(query.limit, 'limit', 20, 100),
    search: boundedString(query.search, 'search', 100),
    gradeLevel: boundedString(query.grade_level, 'grade_level', 20),
    section: boundedString(query.section, 'section', 50),
    adviser: boundedString(query.adviser, 'adviser', 100),
    sortExpression: STUDENT_SORT_FIELDS[sort],
    sort,
    direction,
  };
}

module.exports = {
  ACTIVITY_TYPES,
  validateActivityQuery,
  validateStudentListQuery,
};

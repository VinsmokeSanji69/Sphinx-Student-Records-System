const ACTIVITY_TYPES = Object.freeze({
  STUDENT_ENROLLED: 'STUDENT_ENROLLED',
  STUDENT_UPDATED: 'STUDENT_UPDATED',
  STUDENT_DELETED: 'STUDENT_DELETED',
});

function requiredString(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`${field} is required.`);
  }
  return value.trim();
}

function normalizeStudent(context) {
  if (!context || typeof context !== 'object' || Array.isArray(context)) {
    throw new TypeError('Activity context must be an object.');
  }

  const student = context.student;
  if (!student || typeof student !== 'object' || Array.isArray(student)) {
    throw new TypeError('Activity context must include a student object.');
  }

  if (!Number.isInteger(student.id) || student.id <= 0) {
    throw new TypeError('Student ID must be a positive integer.');
  }

  return {
    id: student.id,
    name: requiredString(student.name, 'Student name'),
    gradeLevel: requiredString(student.gradeLevel, 'Grade level'),
    section: requiredString(student.section, 'Section'),
    adviser: requiredString(student.adviser, 'Adviser'),
  };
}

function baseSnapshot(student) {
  return {
    name: student.name,
    gradeLevel: student.gradeLevel,
    section: student.section,
    adviser: student.adviser,
  };
}

class ActivityFactory {
  static get TYPES() {
    return ACTIVITY_TYPES;
  }

  // Centralized creation chooses and validates the correct activity product.
  static create(type, context) {
    const student = normalizeStudent(context);
    const studentSnapshot = baseSnapshot(student);

    switch (type) {
      case ACTIVITY_TYPES.STUDENT_ENROLLED:
        return {
          activityType: type,
          studentId: student.id,
          description: `${student.name} enrolled in ${student.gradeLevel} - ${student.section}.`,
          studentSnapshot,
        };

      case ACTIVITY_TYPES.STUDENT_UPDATED: {
        const changes = context.changes;
        if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
          throw new TypeError('Updated activity requires a changes object.');
        }
        const changedFields = Object.keys(changes);
        if (changedFields.length === 0) {
          throw new TypeError('Updated activity requires at least one changed field.');
        }
        return {
          activityType: type,
          studentId: student.id,
          description: `${student.name}'s student record was updated.`,
          studentSnapshot: { ...studentSnapshot, changedFields },
        };
      }

      case ACTIVITY_TYPES.STUDENT_DELETED:
        return {
          activityType: type,
          studentId: student.id,
          description: `${student.name}'s student record was deleted.`,
          studentSnapshot,
        };

      default:
        throw new TypeError(`Unsupported activity type: ${String(type)}`);
    }
  }
}

module.exports = ActivityFactory;

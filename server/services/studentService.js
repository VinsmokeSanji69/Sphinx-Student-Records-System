const pool = require('../config/db');
const {
  ConflictError,
  NotFoundError,
  ValidationError,
} = require('../errors/httpErrors');
const ActivityFactory = require('../factories/ActivityFactory');
const {
  validateEnrollmentInput,
  validateStudentId,
} = require('../validation/studentValidation');
const { validateStudentListQuery } = require('../validation/queryValidation');
const ActivityLogManager = require('./ActivityLogManager');

const activityLogManager = ActivityLogManager.getInstance();

const STUDENT_SELECT = `
  SELECT student.id,
         student.name,
         section.grade_level,
         section.name AS section,
         teacher.name AS adviser,
         student.email,
         student.date_enrolled
  FROM students student
  JOIN sections section ON section.id = student.section_id
  JOIN teachers teacher ON teacher.id = student.adviser_id`;

function studentActivityContext(student) {
  return {
    id: student.id,
    name: student.name,
    gradeLevel: student.grade_level,
    section: student.section,
    adviser: student.adviser,
  };
}

async function withTransaction(operation) {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;
    const result = await operation(client);
    await client.query('COMMIT');
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Student transaction rollback failed:', rollbackError.message);
      }
    }

    if (error.code === '23505') {
      throw new ConflictError(
        'ADVISER_ASSIGNMENT_CONFLICT',
        'The adviser assignment changed during the request. Please try again.'
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

async function findStudent(executor, id, lock = false) {
  const result = await executor.query(
    `${STUDENT_SELECT}
     WHERE student.id = $1
     ${lock ? 'FOR UPDATE OF student' : ''}`,
    [id]
  );
  return result.rows[0];
}

function requireStudent(student) {
  if (!student) {
    throw new NotFoundError(
      'STUDENT_NOT_FOUND',
      'The requested student does not exist.'
    );
  }
  return student;
}

async function resolveSectionAndAdviser(client, enrollment) {
  const sectionResult = await client.query(
    `SELECT id, name, grade_level
     FROM sections
     WHERE name = $1
     FOR UPDATE`,
    [enrollment.sectionName]
  );

  if (sectionResult.rowCount === 0) {
    throw new ValidationError(
      'SECTION_NOT_FOUND',
      'The selected section does not exist.'
    );
  }

  const section = sectionResult.rows[0];
  if (section.grade_level !== enrollment.gradeLevel) {
    throw new ValidationError(
      'GRADE_SECTION_MISMATCH',
      'The selected section does not belong to the selected grade level.'
    );
  }

  const selectedTeacherResult = await client.query(
    'SELECT id FROM teachers WHERE name = $1',
    [enrollment.adviserName]
  );
  if (selectedTeacherResult.rowCount === 0) {
    throw new ValidationError(
      'TEACHER_NOT_FOUND',
      'The selected adviser does not exist.'
    );
  }

  const selectedTeacherId = selectedTeacherResult.rows[0].id;
  const relevantTeachersResult = await client.query(
    `SELECT id, name, assigned_section_id
     FROM teachers
     WHERE id = $1 OR assigned_section_id = $2
     ORDER BY id
     FOR UPDATE`,
    [selectedTeacherId, section.id]
  );

  const adviser = relevantTeachersResult.rows.find(
    (teacher) => teacher.id === selectedTeacherId
  );
  const existingAdviser = relevantTeachersResult.rows.find(
    (teacher) => teacher.assigned_section_id === section.id
  );

  if (!adviser) {
    throw new ValidationError(
      'TEACHER_NOT_FOUND',
      'The selected adviser no longer exists.'
    );
  }
  if (existingAdviser && existingAdviser.id !== adviser.id) {
    throw new ConflictError(
      'SECTION_ADVISER_CONFLICT',
      `The selected section is already assigned to ${existingAdviser.name}.`
    );
  }
  if (
    adviser.assigned_section_id !== null &&
    adviser.assigned_section_id !== section.id
  ) {
    throw new ConflictError(
      'TEACHER_ASSIGNMENT_CONFLICT',
      'The selected adviser is already assigned to another section.'
    );
  }

  if (adviser.assigned_section_id === null) {
    await client.query(
      'UPDATE teachers SET assigned_section_id = $1 WHERE id = $2',
      [section.id, adviser.id]
    );
    adviser.assigned_section_id = section.id;
  }

  return { adviser, section };
}

async function listStudents() {
  const result = await pool.query(`${STUDENT_SELECT} ORDER BY student.id ASC`);
  return result.rows;
}

async function listStudentsPaginated(query) {
  const options = validateStudentListQuery(query);
  const values = [];
  const conditions = [];
  const addValue = (value) => {
    values.push(value);
    return `$${values.length}`;
  };

  if (options.search) {
    const placeholder = addValue(`%${options.search}%`);
    conditions.push(
      `(student.name ILIKE ${placeholder}
        OR section.grade_level ILIKE ${placeholder}
        OR section.name ILIKE ${placeholder}
        OR teacher.name ILIKE ${placeholder}
        OR COALESCE(student.email, '') ILIKE ${placeholder})`
    );
  }
  if (options.gradeLevel) {
    conditions.push(`section.grade_level = ${addValue(options.gradeLevel)}`);
  }
  if (options.section) {
    conditions.push(`section.name = ${addValue(options.section)}`);
  }
  if (options.adviser) {
    conditions.push(`teacher.name = ${addValue(options.adviser)}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM students student
     JOIN sections section ON section.id = student.section_id
     JOIN teachers teacher ON teacher.id = student.adviser_id
     ${where}`,
    values
  );
  const total = countResult.rows[0].total;
  const limitPlaceholder = addValue(options.limit);
  const offsetPlaceholder = addValue((options.page - 1) * options.limit);
  const result = await pool.query(
    `${STUDENT_SELECT}
     ${where}
     ORDER BY ${options.sortExpression} ${options.direction.toUpperCase()}, student.id ASC
     LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
    values
  );

  return {
    data: result.rows,
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      total_pages: Math.ceil(total / options.limit),
      sort: options.sort,
      direction: options.direction,
    },
  };
}

async function getStudentById(idValue) {
  const id = validateStudentId(idValue);
  return requireStudent(await findStudent(pool, id));
}

async function enrollStudent(input) {
  return withTransaction(async (client) => {
    const enrollment = validateEnrollmentInput(input);
    const { adviser, section } = await resolveSectionAndAdviser(
      client,
      enrollment
    );

    const result = await client.query(
      `INSERT INTO students (name, section_id, adviser_id, email)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, date_enrolled`,
      [enrollment.name, section.id, adviser.id, enrollment.email]
    );
    const row = result.rows[0];
    const student = {
      id: row.id,
      name: row.name,
      grade_level: section.grade_level,
      section: section.name,
      adviser: adviser.name,
      email: row.email,
      date_enrolled: row.date_enrolled,
    };

    const activity = ActivityFactory.create(
      ActivityFactory.TYPES.STUDENT_ENROLLED,
      { student: studentActivityContext(student) }
    );
    await activityLogManager.record(activity, client);
    return student;
  });
}

async function updateStudent(idValue, input) {
  return withTransaction(async (client) => {
    const id = validateStudentId(idValue);
    const enrollment = validateEnrollmentInput(input);
    const current = requireStudent(await findStudent(client, id, true));
    const { adviser, section } = await resolveSectionAndAdviser(
      client,
      enrollment
    );

    const next = {
      id: current.id,
      name: enrollment.name,
      grade_level: section.grade_level,
      section: section.name,
      adviser: adviser.name,
      email: enrollment.email,
      date_enrolled: current.date_enrolled,
    };
    const changes = {};
    for (const field of ['name', 'grade_level', 'section', 'adviser', 'email']) {
      if (current[field] !== next[field]) changes[field] = true;
    }

    if (Object.keys(changes).length === 0) return current;

    await client.query(
      `UPDATE students
       SET name = $1,
           section_id = $2,
           adviser_id = $3,
           email = $4
       WHERE id = $5`,
      [next.name, section.id, adviser.id, next.email, id]
    );

    const activity = ActivityFactory.create(
      ActivityFactory.TYPES.STUDENT_UPDATED,
      {
        student: studentActivityContext(next),
        changes,
      }
    );
    await activityLogManager.record(activity, client);
    return next;
  });
}

async function deleteStudent(idValue) {
  return withTransaction(async (client) => {
    const id = validateStudentId(idValue);
    const student = requireStudent(await findStudent(client, id, true));
    const activity = ActivityFactory.create(
      ActivityFactory.TYPES.STUDENT_DELETED,
      { student: studentActivityContext(student) }
    );

    await activityLogManager.record(activity, client);
    await client.query('DELETE FROM students WHERE id = $1', [id]);
    return student;
  });
}

module.exports = {
  deleteStudent,
  enrollStudent,
  getStudentById,
  listStudents,
  listStudentsPaginated,
  updateStudent,
};

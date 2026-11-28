const pool = require('../config/db');
const ActivityLogManager = require('./ActivityLogManager');

const activityLogManager = ActivityLogManager.getInstance();
const GRADE_ORDER =
  "NULLIF(regexp_replace(section.grade_level, '\\D', '', 'g'), '')::int";

async function getDashboardOverview() {
  const [summaryResult, gradeResult, sectionResult, recentResult, activities, activitySummary] =
    await Promise.all([
      pool.query(
        `SELECT (SELECT COUNT(*)::int FROM students) AS total_enrolled_students,
                (SELECT COUNT(DISTINCT grade_level)::int FROM sections)
                  AS total_configured_grade_levels,
                (SELECT COUNT(DISTINCT section.grade_level)::int
                   FROM students student
                   JOIN sections section ON section.id = student.section_id)
                  AS represented_grade_levels,
                (SELECT COUNT(*)::int FROM sections) AS total_configured_sections,
                (SELECT COUNT(DISTINCT section_id)::int FROM students)
                  AS sections_with_enrolled_students,
                (SELECT COUNT(*)::int FROM teachers) AS total_teachers,
                (SELECT COUNT(*)::int FROM teachers WHERE assigned_section_id IS NOT NULL)
                  AS assigned_class_advisers,
                (SELECT COUNT(*)::int FROM teachers WHERE assigned_section_id IS NULL)
                  AS available_teachers`
      ),
      pool.query(
        `SELECT section.grade_level,
                COUNT(student.id)::int AS student_count
         FROM sections section
         LEFT JOIN students student ON student.section_id = section.id
         GROUP BY section.grade_level
         ORDER BY ${GRADE_ORDER}, section.grade_level`
      ),
      pool.query(
        `SELECT section.id AS section_id,
                section.name AS section,
                section.grade_level,
                COUNT(student.id)::int AS student_count
         FROM sections section
         LEFT JOIN students student ON student.section_id = section.id
         GROUP BY section.id, section.name, section.grade_level
         ORDER BY ${GRADE_ORDER}, section.name, section.id`
      ),
      pool.query(
        `SELECT student.id,
                student.name,
                section.grade_level,
                section.name AS section,
                student.date_enrolled::text AS date_enrolled
         FROM students student
         JOIN sections section ON section.id = student.section_id
         ORDER BY student.date_enrolled DESC, student.id DESC
         LIMIT 5`
      ),
      activityLogManager.list({ page: 1, limit: 5 }),
      activityLogManager.summary(),
    ]);

  return {
    summary: summaryResult.rows[0],
    enrollment_distribution: {
      by_grade_level: gradeResult.rows,
      by_section: sectionResult.rows,
    },
    recent_enrollments: recentResult.rows,
    recent_activities: activities.data,
    activity_summary: activitySummary,
  };
}

module.exports = { getDashboardOverview };

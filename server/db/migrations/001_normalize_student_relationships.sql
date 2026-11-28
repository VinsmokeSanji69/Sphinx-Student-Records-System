BEGIN;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Prevent relationship changes between preflight validation and ID backfill.
LOCK TABLE students, teachers, sections IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM schema_migrations
        WHERE version = '001_normalize_student_relationships'
    ) THEN
        RAISE EXCEPTION 'Migration 001_normalize_student_relationships is already applied';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM students st
        LEFT JOIN sections sec
            ON sec.name = st.section
           AND sec.grade_level = st.grade_level
        WHERE st.section IS NULL OR sec.id IS NULL
    ) THEN
        RAISE EXCEPTION 'Cannot map every student to an existing grade-section pair';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM students st
        LEFT JOIN teachers teacher ON teacher.name = st.adviser
        WHERE st.adviser IS NULL OR teacher.id IS NULL
    ) THEN
        RAISE EXCEPTION 'Cannot map every student to an existing adviser';
    END IF;

    IF EXISTS (
        SELECT assigned_section
        FROM teachers
        WHERE assigned_section IS NOT NULL
        GROUP BY assigned_section
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Multiple teachers are assigned to the same section';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM teachers teacher
        LEFT JOIN sections sec ON sec.name = teacher.assigned_section
        WHERE teacher.assigned_section IS NOT NULL AND sec.id IS NULL
    ) THEN
        RAISE EXCEPTION 'Cannot map every teacher assignment to an existing section';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM students st
        JOIN teachers teacher ON teacher.name = st.adviser
        WHERE teacher.assigned_section IS DISTINCT FROM st.section
    ) THEN
        RAISE EXCEPTION 'A student adviser is not assigned to the student section';
    END IF;
END $$;

ALTER TABLE teachers
    ADD COLUMN assigned_section_id INTEGER;

ALTER TABLE students
    ADD COLUMN section_id INTEGER,
    ADD COLUMN adviser_id INTEGER;

UPDATE teachers teacher
SET assigned_section_id = sec.id
FROM sections sec
WHERE sec.name = teacher.assigned_section;

UPDATE students st
SET section_id = sec.id,
    adviser_id = teacher.id
FROM sections sec,
     teachers teacher
WHERE sec.name = st.section
  AND sec.grade_level = st.grade_level
  AND teacher.name = st.adviser;

ALTER TABLE teachers
    ADD CONSTRAINT teachers_assigned_section_id_fkey
        FOREIGN KEY (assigned_section_id)
        REFERENCES sections (id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,
    ADD CONSTRAINT teachers_assigned_section_id_key
        UNIQUE (assigned_section_id),
    ADD CONSTRAINT teachers_id_assigned_section_id_key
        UNIQUE (id, assigned_section_id);

ALTER TABLE students
    ALTER COLUMN section_id SET NOT NULL,
    ALTER COLUMN adviser_id SET NOT NULL,
    ADD CONSTRAINT students_section_id_fkey
        FOREIGN KEY (section_id)
        REFERENCES sections (id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,
    ADD CONSTRAINT students_adviser_id_fkey
        FOREIGN KEY (adviser_id)
        REFERENCES teachers (id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,
    ADD CONSTRAINT students_adviser_section_fkey
        FOREIGN KEY (adviser_id, section_id)
        REFERENCES teachers (id, assigned_section_id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT;

ALTER TABLE students
    RENAME COLUMN grade_level TO legacy_grade_level;
ALTER TABLE students
    RENAME COLUMN section TO legacy_section;
ALTER TABLE students
    RENAME COLUMN adviser TO legacy_adviser;
ALTER TABLE students
    ALTER COLUMN legacy_grade_level DROP NOT NULL;

ALTER TABLE teachers
    RENAME COLUMN assigned_section TO legacy_assigned_section;

COMMENT ON COLUMN students.legacy_grade_level IS
    'Preserved pre-normalization value; section_id is authoritative.';
COMMENT ON COLUMN students.legacy_section IS
    'Preserved pre-normalization value; section_id is authoritative.';
COMMENT ON COLUMN students.legacy_adviser IS
    'Preserved pre-normalization value; adviser_id is authoritative.';
COMMENT ON COLUMN teachers.legacy_assigned_section IS
    'Preserved pre-normalization value; assigned_section_id is authoritative.';

INSERT INTO schema_migrations (version)
VALUES ('001_normalize_student_relationships');

COMMIT;

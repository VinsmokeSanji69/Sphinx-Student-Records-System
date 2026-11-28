-- Schema for Sphinx Highschool Student Records System

CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Sections table (12 sections: 2 per grade level from Grade 7 to 12)
CREATE TABLE IF NOT EXISTS sections (
    id SERIAL PRIMARY KEY,
    grade_level VARCHAR(20) NOT NULL,
    name VARCHAR(50) NOT NULL UNIQUE
);

-- Teachers table (12 teachers)
CREATE TABLE IF NOT EXISTS teachers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(100),
    legacy_assigned_section VARCHAR(50),
    assigned_section_id INTEGER UNIQUE,
    CONSTRAINT teachers_assigned_section_id_fkey
        FOREIGN KEY (assigned_section_id)
        REFERENCES sections (id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,
    CONSTRAINT teachers_id_assigned_section_id_key
        UNIQUE (id, assigned_section_id)
);

-- Students table. Grade level and display names are derived through joins.
CREATE TABLE IF NOT EXISTS students (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    legacy_grade_level VARCHAR(20),
    legacy_section VARCHAR(50),
    legacy_adviser VARCHAR(100),
    section_id INTEGER NOT NULL,
    adviser_id INTEGER NOT NULL,
    email VARCHAR(100),
    date_enrolled DATE DEFAULT CURRENT_DATE,
    CONSTRAINT students_section_id_fkey
        FOREIGN KEY (section_id)
        REFERENCES sections (id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,
    CONSTRAINT students_adviser_id_fkey
        FOREIGN KEY (adviser_id)
        REFERENCES teachers (id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,
    CONSTRAINT students_adviser_section_fkey
        FOREIGN KEY (adviser_id, section_id)
        REFERENCES teachers (id, assigned_section_id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS activity_logs (
    id BIGSERIAL PRIMARY KEY,
    activity_type VARCHAR(32) NOT NULL,
    student_id INTEGER,
    student_record_id INTEGER NOT NULL,
    description VARCHAR(255) NOT NULL,
    student_snapshot JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT activity_logs_activity_type_check
        CHECK (activity_type IN (
            'STUDENT_ENROLLED',
            'STUDENT_UPDATED',
            'STUDENT_DELETED'
        )),
    CONSTRAINT activity_logs_student_id_fkey
        FOREIGN KEY (student_id)
        REFERENCES students (id)
        ON UPDATE RESTRICT
        ON DELETE SET NULL,
    CONSTRAINT activity_logs_student_record_id_check
        CHECK (student_record_id > 0),
    CONSTRAINT activity_logs_student_identity_check
        CHECK (student_id IS NULL OR student_id = student_record_id),
    CONSTRAINT activity_logs_description_check
        CHECK (BTRIM(description) <> ''),
    CONSTRAINT activity_logs_snapshot_check
        CHECK (JSONB_TYPEOF(student_snapshot) = 'object')
);

CREATE INDEX IF NOT EXISTS activity_logs_created_at_idx
    ON activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS activity_logs_student_record_id_created_at_idx
    ON activity_logs (student_record_id, created_at DESC);
CREATE INDEX IF NOT EXISTS activity_logs_activity_type_idx
    ON activity_logs (activity_type);

COMMENT ON COLUMN students.legacy_grade_level IS
    'Preserved pre-normalization value; section_id is authoritative.';
COMMENT ON COLUMN students.legacy_section IS
    'Preserved pre-normalization value; section_id is authoritative.';
COMMENT ON COLUMN students.legacy_adviser IS
    'Preserved pre-normalization value; adviser_id is authoritative.';
COMMENT ON COLUMN teachers.legacy_assigned_section IS
    'Preserved pre-normalization value; assigned_section_id is authoritative.';

-- Seed sections
INSERT INTO sections (grade_level, name) VALUES
('Grade 7', 'St. Jude'),
('Grade 7', 'St. Paul'),
('Grade 8', 'St. Peter'),
('Grade 8', 'St. John'),
('Grade 9', 'St. Raphael'),
('Grade 9', 'St. Matthew'),
('Grade 10', 'St. Michael'),
('Grade 10', 'St. Luke'),
('Grade 11', 'St. Gabriel'),
('Grade 11', 'St. Mark'),
('Grade 12', 'Rose'),
('Grade 12', 'Lily')
ON CONFLICT (name) DO NOTHING;

-- Seed fictional demonstration teachers. Reserved .example addresses prevent
-- fresh public installations from containing real staff contact information.
INSERT INTO teachers (name, email) VALUES
('Ms. Aurelia North', 'aurelia.north@sphinx.example'),
('Mr. Theo Rivers', 'theo.rivers@sphinx.example'),
('Ms. Lina Hart', 'lina.hart@sphinx.example'),
('Mr. Adrian Vale', 'adrian.vale@sphinx.example'),
('Ms. Celeste Rowan', 'celeste.rowan@sphinx.example'),
('Mr. Jonah Blake', 'jonah.blake@sphinx.example'),
('Ms. Mira Solis', 'mira.solis@sphinx.example'),
('Mr. Elias Quinn', 'elias.quinn@sphinx.example'),
('Ms. Nadia Bloom', 'nadia.bloom@sphinx.example'),
('Mr. Owen Brooks', 'owen.brooks@sphinx.example'),
('Ms. Clara Bennett', 'clara.bennett@sphinx.example'),
('Mr. Lucas Reed', 'lucas.reed@sphinx.example')
ON CONFLICT (name) DO NOTHING;

UPDATE teachers teacher
SET assigned_section_id = section.id
FROM sections section
WHERE (teacher.name, section.name) IN (
    ('Ms. Aurelia North', 'St. Michael'),
    ('Mr. Theo Rivers', 'St. Gabriel'),
    ('Ms. Lina Hart', 'St. Raphael'),
    ('Mr. Adrian Vale', 'Rose')
)
  AND teacher.assigned_section_id IS NULL;

INSERT INTO schema_migrations (version)
VALUES
    ('001_normalize_student_relationships'),
    ('002_create_activity_logs')
ON CONFLICT (version) DO NOTHING;

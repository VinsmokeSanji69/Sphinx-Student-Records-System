BEGIN;

LOCK TABLE schema_migrations IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM schema_migrations
        WHERE version = '001_normalize_student_relationships'
    ) THEN
        RAISE EXCEPTION 'Migration 001_normalize_student_relationships must be applied first';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM schema_migrations
        WHERE version = '002_create_activity_logs'
    ) THEN
        RAISE EXCEPTION 'Migration 002_create_activity_logs is already applied';
    END IF;
END $$;

CREATE TABLE activity_logs (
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

CREATE INDEX activity_logs_created_at_idx
    ON activity_logs (created_at DESC);
CREATE INDEX activity_logs_student_record_id_created_at_idx
    ON activity_logs (student_record_id, created_at DESC);
CREATE INDEX activity_logs_activity_type_idx
    ON activity_logs (activity_type);

INSERT INTO schema_migrations (version)
VALUES ('002_create_activity_logs');

COMMIT;

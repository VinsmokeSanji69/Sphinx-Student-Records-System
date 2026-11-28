const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ quiet: true });

const databaseName = process.env.VERIFY_DB_NAME;

if (
  !databaseName ||
  !/^[a-z][a-z0-9_]*_publication_test$/.test(databaseName) ||
  databaseName === process.env.DB_NAME
) {
  throw new Error(
    'VERIFY_DB_NAME must be a distinct lowercase *_publication_test database.'
  );
}

const connection = {
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
};

const quoteIdentifier = (value) => `"${value.replaceAll('"', '""')}"`;

async function main() {
  const admin = new Client({
    ...connection,
    database: process.env.DB_ADMIN_NAME || 'postgres',
  });
  let created = false;

  try {
    await admin.connect();
    const existing = await admin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [databaseName]
    );
    if (existing.rowCount) {
      throw new Error(`Refusing to overwrite existing database: ${databaseName}`);
    }

    await admin.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    created = true;

    const database = new Client({ ...connection, database: databaseName });
    try {
      await database.connect();
      const schemaPath = path.resolve(__dirname, '..', 'db', 'schema.sql');
      await database.query(await readFile(schemaPath, 'utf8'));

      const result = await database.query(`
        SELECT
          (SELECT COUNT(*)::int FROM sections) AS sections,
          (SELECT COUNT(*)::int FROM teachers) AS teachers,
          (SELECT COUNT(*)::int FROM students) AS students,
          (SELECT COUNT(*)::int FROM activity_logs) AS activities,
          (SELECT COUNT(*)::int FROM schema_migrations) AS migrations,
          (SELECT BOOL_AND(email LIKE '%@sphinx.example') FROM teachers)
            AS fictional_teacher_emails
      `);
      const expected = {
        sections: 12,
        teachers: 12,
        students: 0,
        activities: 0,
        migrations: 2,
        fictional_teacher_emails: true,
      };
      if (JSON.stringify(result.rows[0]) !== JSON.stringify(expected)) {
        throw new Error(`Unexpected fresh database state: ${JSON.stringify(result.rows[0])}`);
      }
      process.stdout.write(`Fresh database verified: ${JSON.stringify(result.rows[0])}\n`);
    } finally {
      await database.end();
    }
  } finally {
    if (created) {
      await admin.query(`DROP DATABASE ${quoteIdentifier(databaseName)}`);
    }
    await admin.end();
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});

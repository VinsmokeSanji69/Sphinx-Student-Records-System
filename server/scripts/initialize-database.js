const { readFile } = require('node:fs/promises');
const path = require('node:path');
require('dotenv').config({ quiet: true });

const pool = require('../config/db');

async function main() {
  if (!process.env.DB_NAME) {
    throw new Error('DB_NAME must identify an existing PostgreSQL database.');
  }

  const schemaPath = path.resolve(__dirname, '..', 'db', 'schema.sql');
  const schema = await readFile(schemaPath, 'utf8');
  const identity = await pool.query('SELECT current_database() AS database');

  if (identity.rows[0].database !== process.env.DB_NAME) {
    throw new Error('Connected database does not match DB_NAME.');
  }

  await pool.query(schema);

  const counts = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM sections) AS sections,
      (SELECT COUNT(*)::int FROM teachers) AS teachers,
      (SELECT COUNT(*)::int FROM students) AS students,
      (SELECT COUNT(*)::int FROM activity_logs) AS activities
  `);

  process.stdout.write(
    `Initialized ${identity.rows[0].database}: ${JSON.stringify(counts.rows[0])}\n`
  );
}

main()
  .catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

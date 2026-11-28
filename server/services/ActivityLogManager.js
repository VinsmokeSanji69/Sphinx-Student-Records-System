const pool = require('../config/db');

const CONSTRUCTION_TOKEN = Symbol('ActivityLogManager construction token');
let sharedInstance;

class ActivityLogManager {
  constructor(token) {
    if (token !== CONSTRUCTION_TOKEN) {
      throw new Error('Use ActivityLogManager.getInstance().');
    }
    this.databasePool = pool;
  }

  // CommonJS caches this module, so this accessor returns one instance per
  // Node.js process/module graph. PostgreSQL remains the durable source of truth.
  static getInstance() {
    if (!sharedInstance) {
      sharedInstance = new ActivityLogManager(CONSTRUCTION_TOKEN);
    }
    return sharedInstance;
  }

  async record(activity, transactionClient = this.databasePool) {
    if (!activity || typeof activity !== 'object') {
      throw new TypeError('A valid activity object is required.');
    }
    if (!transactionClient || typeof transactionClient.query !== 'function') {
      throw new TypeError('A PostgreSQL query client is required.');
    }

    const result = await transactionClient.query(
      `INSERT INTO activity_logs (
         activity_type,
         student_id,
         student_record_id,
         description,
         student_snapshot
       )
       VALUES ($1, $2, $2, $3, $4::jsonb)
       RETURNING id,
                 activity_type,
                 student_id,
                 student_record_id,
                 description,
                 student_snapshot,
                 created_at`,
      [
        activity.activityType,
        activity.studentId,
        activity.description,
        JSON.stringify(activity.studentSnapshot),
      ]
    );

    return result.rows[0];
  }

  async list(options, executor = this.databasePool) {
    const values = [];
    const conditions = [];
    const addValue = (value) => {
      values.push(value);
      return `$${values.length}`;
    };

    if (options.search) {
      const placeholder = addValue(`%${options.search}%`);
      conditions.push(
        `(activity.student_snapshot->>'name' ILIKE ${placeholder}
          OR activity.student_record_id::text ILIKE ${placeholder}
          OR activity.description ILIKE ${placeholder})`
      );
    }
    if (options.type) {
      conditions.push(`activity.activity_type = ${addValue(options.type)}`);
    }
    if (options.startDate) {
      conditions.push(`activity.created_at >= ${addValue(options.startDate)}::date`);
    }
    if (options.endDate) {
      conditions.push(
        `activity.created_at < (${addValue(options.endDate)}::date + INTERVAL '1 day')`
      );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const countResult = await executor.query(
      `SELECT COUNT(*)::int AS total FROM activity_logs activity ${where}`,
      values
    );
    const total = countResult.rows[0].total;
    const limitPlaceholder = addValue(options.limit);
    const offsetPlaceholder = addValue((options.page - 1) * options.limit);
    const result = await executor.query(
      `SELECT activity.id,
              activity.activity_type,
              activity.student_id,
              activity.student_record_id,
              activity.description,
              activity.student_snapshot,
              activity.created_at
       FROM activity_logs activity
       ${where}
       ORDER BY activity.created_at DESC, activity.id DESC
       LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
      values
    );

    return {
      data: result.rows.map((row) => {
        const { changedFields, ...studentSnapshot } = row.student_snapshot;
        return {
          id: row.id,
          activity_type: row.activity_type,
          student_id: row.student_id,
          student_record_id: row.student_record_id,
          description: row.description,
          student_snapshot: studentSnapshot,
          changed_fields: changedFields || [],
          created_at: row.created_at,
        };
      }),
      pagination: {
        page: options.page,
        limit: options.limit,
        total,
        total_pages: Math.ceil(total / options.limit),
      },
    };
  }

  async summary(executor = this.databasePool) {
    const result = await executor.query(
      `SELECT COUNT(*)::int AS total_activities,
              COUNT(*) FILTER (
                WHERE activity_type = 'STUDENT_ENROLLED'
              )::int AS enrollment_activities,
              COUNT(*) FILTER (
                WHERE activity_type = 'STUDENT_UPDATED'
              )::int AS update_activities,
              COUNT(*) FILTER (
                WHERE activity_type = 'STUDENT_DELETED'
              )::int AS deletion_activities
       FROM activity_logs`
    );
    return result.rows[0];
  }
}

module.exports = ActivityLogManager;

const ActivityLogManager = require('../services/ActivityLogManager');
const { validateActivityQuery } = require('../validation/queryValidation');

const activityLogManager = ActivityLogManager.getInstance();

function sendError(res, error, fallback) {
  if (error.status) {
    return res.status(error.status).json({ error: error.message, code: error.code });
  }
  console.error(error.message);
  return res.status(500).json({ error: fallback });
}

async function getActivities(req, res) {
  try {
    const options = validateActivityQuery(req.query);
    res.json(await activityLogManager.list(options));
  } catch (error) {
    sendError(res, error, 'Failed to fetch activities');
  }
}

async function getActivitySummary(req, res) {
  try {
    res.json(await activityLogManager.summary());
  } catch (error) {
    sendError(res, error, 'Failed to fetch activity summary');
  }
}

module.exports = { getActivities, getActivitySummary };

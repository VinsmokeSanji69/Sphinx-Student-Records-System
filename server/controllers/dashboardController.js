const { getDashboardOverview } = require('../services/dashboardService');

async function getOverview(req, res) {
  try {
    res.json(await getDashboardOverview());
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: 'Failed to fetch dashboard overview' });
  }
}

module.exports = { getOverview };

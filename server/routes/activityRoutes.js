const express = require('express');
const {
  getActivities,
  getActivitySummary,
} = require('../controllers/activityController');

const router = express.Router();
router.get('/', getActivities);
router.get('/summary', getActivitySummary);

module.exports = router;

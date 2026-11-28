const pool = require('../config/db');

// GET /api/sections
const getAllSections = async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM sections ORDER BY id ASC');
        res.json(result.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send({ error: 'Failed to fetch sections' });
    }
};

module.exports = { getAllSections };

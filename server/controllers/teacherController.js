const pool = require('../config/db');

// GET /api/teachers
const getAllTeachers = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT teacher.id,
                    teacher.name,
                    teacher.email,
                    section.name AS assigned_section
             FROM teachers teacher
             LEFT JOIN sections section
               ON section.id = teacher.assigned_section_id
             ORDER BY teacher.id ASC`
        );
        res.json(result.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send({ error: 'Failed to fetch teachers' });
    }
};

module.exports = { getAllTeachers };

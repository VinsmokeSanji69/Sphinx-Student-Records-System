const {
    deleteStudent,
    enrollStudent,
    getStudentById,
    listStudents,
    listStudentsPaginated,
    updateStudent,
} = require('../services/studentService');

function sendServiceError(res, err, fallbackMessage) {
    if (err.status) {
        return res.status(err.status).json({
            error: err.message,
            code: err.code,
        });
    }

    console.error(err.message);
    return res.status(500).json({ error: fallbackMessage });
}

//Get api/students
const getAllStudents = async (req, res) => {
    try {
        const hasQuery = Object.keys(req.query).length > 0;
        res.json(hasQuery ? await listStudentsPaginated(req.query) : await listStudents());
    } catch (err) {
        sendServiceError(res, err, 'Failed to fetch students');
    }
};

const getStudent = async (req, res) => {
    try {
        res.json(await getStudentById(req.params.id));
    } catch (err) {
        sendServiceError(res, err, 'Failed to fetch student');
    }
};

//Post api/students
const addStudent = async (req, res) => {
    try {
        const student = await enrollStudent(req.body);
        res.status(201).json(student);
    } catch (err) {
        sendServiceError(res, err, 'Failed to add student');
    }
};

const editStudent = async (req, res) => {
    try {
        res.json(await updateStudent(req.params.id, req.body));
    } catch (err) {
        sendServiceError(res, err, 'Failed to update student');
    }
};

const removeStudent = async (req, res) => {
    try {
        const student = await deleteStudent(req.params.id);
        res.json({ message: 'Student deleted successfully.', student });
    } catch (err) {
        sendServiceError(res, err, 'Failed to delete student');
    }
};

module.exports = {
    addStudent,
    editStudent,
    getAllStudents,
    getStudent,
    removeStudent,
};

const express = require("express");
const router = express.Router();
const {
    getAllStudents,
    getStudent,
    addStudent,
    editStudent,
    removeStudent,
} = require("../controllers/studentController");

router.get("/", getAllStudents);
router.post("/", addStudent);
router.get("/:id", getStudent);
router.put("/:id", editStudent);
router.delete("/:id", removeStudent);

module.exports = router;

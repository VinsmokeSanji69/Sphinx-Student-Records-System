const express = require("express");
const router = express.Router();
const { getAllSections } = require("../controllers/sectionController");

router.get("/", getAllSections);

module.exports = router;

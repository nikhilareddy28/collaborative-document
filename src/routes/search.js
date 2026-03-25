const express = require("express");
const { searchDocuments } = require("../controllers/searchController");

const router = express.Router();

router.get("/api/search", searchDocuments);

module.exports = router;
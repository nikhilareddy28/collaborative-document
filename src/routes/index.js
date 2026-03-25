const express = require("express");
const documentRoutes = require("./documents");
const searchRoutes = require("./search");
const analyticsRoutes = require("./analytics");

const router = express.Router();

router.use(documentRoutes);
router.use(searchRoutes);
router.use(analyticsRoutes);

module.exports = router;
const express = require("express");
const {
  getMostEdited,
  getTagCooccurrence
} = require("../controllers/analyticsController");

const router = express.Router();

router.get("/api/analytics/most-edited", getMostEdited);
router.get("/api/analytics/tag-cooccurrence", getTagCooccurrence);

module.exports = router;
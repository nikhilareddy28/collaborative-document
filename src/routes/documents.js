const express = require("express");
const {
  createDocument,
  getDocumentBySlug,
  updateDocumentWithOcc,
  deleteDocumentBySlug
} = require("../controllers/documentsController");

const router = express.Router();

router.post("/api/documents", createDocument);
router.get("/api/documents/:slug", getDocumentBySlug);
router.put("/api/documents/:slug", updateDocumentWithOcc);
router.delete("/api/documents/:slug", deleteDocumentBySlug);

module.exports = router;
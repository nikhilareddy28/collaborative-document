const { getDb } = require("../db/mongo");
const { transformLegacyAuthorOnRead } = require("./documentsController");

async function searchDocuments(req, res, next) {
  try {
    const q = String(req.query.q || "").trim();
    const tagsInput = String(req.query.tags || "").trim();

    if (!q) {
      return res.status(400).json({ message: "q query parameter is required" });
    }

    const db = getDb();
    const collection = db.collection("documents");

    const query = {
      $text: { $search: q }
    };

    if (tagsInput) {
      const tags = tagsInput
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);

      if (tags.length > 0) {
        query.tags = { $all: tags };
      }
    }

    const results = await collection
      .find(query, {
        projection: {
          slug: 1,
          title: 1,
          content: 1,
          tags: 1,
          version: 1,
          metadata: 1,
          revision_history: 1,
          score: { $meta: "textScore" }
        }
      })
      .sort({ score: { $meta: "textScore" } })
      .limit(50)
      .toArray();

    return res.status(200).json(results.map(transformLegacyAuthorOnRead));
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  searchDocuments
};
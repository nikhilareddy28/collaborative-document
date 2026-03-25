const { getDb } = require("../db/mongo");
const {
  normalizeAuthor,
  makeSlug,
  estimateWordCount,
  summarizeDiff
} = require("../utils/document");

function transformLegacyAuthorOnRead(document) {
  if (!document) {
    return document;
  }

  if (typeof document?.metadata?.author === "string") {
    return {
      ...document,
      metadata: {
        ...document.metadata,
        author: normalizeAuthor(document.metadata.author)
      }
    };
  }

  return document;
}

async function createDocument(req, res, next) {
  try {
    const { title, content, tags, authorName, authorEmail } = req.body || {};

    if (!title || !content || !Array.isArray(tags) || !authorName) {
      return res.status(400).json({
        message: "title, content, tags, and authorName are required"
      });
    }

    const db = getDb();
    const collection = db.collection("documents");

    const baseSlug = makeSlug(title);
    let slug = baseSlug;
    let suffix = 1;

    while (await collection.findOne({ slug }, { projection: { _id: 1 } })) {
      suffix += 1;
      slug = `${baseSlug}-${suffix}`;
    }

    const now = new Date();
    const author = normalizeAuthor({
      id: null,
      name: authorName,
      email: authorEmail || null
    });

    const document = {
      slug,
      title,
      content,
      version: 1,
      tags,
      metadata: {
        author,
        createdAt: now,
        updatedAt: now,
        wordCount: estimateWordCount(content)
      },
      revision_history: [
        {
          version: 1,
          updatedAt: now,
          authorId: author.id,
          contentDiff: "Initial creation"
        }
      ]
    };

    await collection.insertOne(document);

    return res.status(201).json(document);
  } catch (error) {
    return next(error);
  }
}

async function getDocumentBySlug(req, res, next) {
  try {
    const db = getDb();
    const collection = db.collection("documents");

    const document = await collection.findOne({ slug: req.params.slug });

    if (!document) {
      return res.status(404).json({ message: "Document not found" });
    }

    return res.status(200).json(transformLegacyAuthorOnRead(document));
  } catch (error) {
    return next(error);
  }
}

async function updateDocumentWithOcc(req, res, next) {
  try {
    const db = getDb();
    const collection = db.collection("documents");

    const { title, content, tags, version } = req.body || {};
    if (!title || !content || typeof version !== "number") {
      return res
        .status(400)
        .json({ message: "title, content, and numeric version are required" });
    }

    const current = await collection.findOne(
      { slug: req.params.slug },
      { projection: { content: 1, metadata: 1, tags: 1 } }
    );

    if (!current) {
      return res.status(404).json({ message: "Document not found" });
    }

    const now = new Date();
    const nextVersion = version + 1;
    const effectiveTags = Array.isArray(tags) ? tags : current.tags || [];

    const updateResult = await collection.findOneAndUpdate(
      { slug: req.params.slug, version },
      {
        $set: {
          title,
          content,
          tags: effectiveTags,
          "metadata.updatedAt": now,
          "metadata.wordCount": estimateWordCount(content)
        },
        $inc: { version: 1 },
        $push: {
          revision_history: {
            $each: [
              {
                version: nextVersion,
                updatedAt: now,
                authorId: current?.metadata?.author?.id || null,
                contentDiff: summarizeDiff(current.content, content)
              }
            ],
            $slice: -20
          }
        }
      },
      { returnDocument: "after" }
    );

    if (!updateResult) {
      const latest = await collection.findOne({ slug: req.params.slug });
      return res.status(409).json(transformLegacyAuthorOnRead(latest));
    }

    return res.status(200).json(transformLegacyAuthorOnRead(updateResult));
  } catch (error) {
    return next(error);
  }
}

async function deleteDocumentBySlug(req, res, next) {
  try {
    const db = getDb();
    const collection = db.collection("documents");

    const result = await collection.deleteOne({ slug: req.params.slug });
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Document not found" });
    }

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  transformLegacyAuthorOnRead,
  createDocument,
  getDocumentBySlug,
  updateDocumentWithOcc,
  deleteDocumentBySlug
};
const fs = require("fs/promises");
const path = require("path");
const { Parser } = require("xml2js");
const { getDb } = require("../db/mongo");
const config = require("../config/env");
const {
  normalizeAuthor,
  makeSlug,
  estimateWordCount
} = require("../utils/document");

const TAG_POOL = [
  "mongodb",
  "guide",
  "api",
  "api-design",
  "search",
  "analytics",
  "wiki",
  "concurrency",
  "backend",
  "scaling",
  "nosql",
  "content",
  "revisions"
];

function pickTags(index) {
  return [
    TAG_POOL[index % TAG_POOL.length],
    TAG_POOL[(index + 3) % TAG_POOL.length],
    TAG_POOL[(index + 7) % TAG_POOL.length]
  ];
}

async function loadSeedTemplates() {
  const xmlPath = path.join(process.cwd(), "data", "wikipedia_stub.xml");
  const xml = await fs.readFile(xmlPath, "utf8");
  const parser = new Parser();
  const parsed = await parser.parseStringPromise(xml);
  return parsed.mediawiki.page || [];
}

function buildSeedDocument(templates, index) {
  const template = templates[index % templates.length];
  const baseTitle = template.title?.[0] || `Seeded Doc ${index}`;
  const baseContent =
    template.revision?.[0]?.text?.[0] ||
    "Sample collaborative content for seeded wiki document.";

  const title = `${baseTitle} ${index + 1}`;
  const content = `${baseContent}\n\nIteration: ${index + 1}`;
  const slug = `${makeSlug(title)}-${index + 1}`;

  const now = new Date();
  const authorName = `Author ${index % 50}`;
  const authorEmail = `author${index % 50}@example.com`;
  const authorObject = normalizeAuthor({
    id: `user-${index % 50}`,
    name: authorName,
    email: authorEmail
  });

  const useLegacySchema = index % 10 === 0;

  return {
    slug,
    title,
    content,
    version: 1,
    tags: pickTags(index),
    metadata: {
      author: useLegacySchema ? authorName : authorObject,
      createdAt: now,
      updatedAt: now,
      wordCount: estimateWordCount(content)
    },
    revision_history: [
      {
        version: 1,
        updatedAt: now,
        authorId: authorObject.id,
        contentDiff: "Initial creation"
      }
    ]
  };
}

async function ensureIndexes(collection) {
  await collection.createIndex({ slug: 1 }, { unique: true, name: "slug_unique" });
  await collection.createIndex(
    { title: "text", content: "text" },
    { name: "title_content_text" }
  );
}

async function seedDatabaseIfNeeded() {
  const db = getDb();
  const documentsCollection = db.collection("documents");

  await ensureIndexes(documentsCollection);

  const count = await documentsCollection.estimatedDocumentCount();
  if (count > 0) {
    return { seeded: false, count };
  }

  const templates = await loadSeedTemplates();
  const total = Math.max(config.seedCount, 1000);
  const batchSize = 1000;

  for (let start = 0; start < total; start += batchSize) {
    const batch = [];
    const end = Math.min(start + batchSize, total);

    for (let i = start; i < end; i += 1) {
      batch.push(buildSeedDocument(templates, i));
    }

    await documentsCollection.insertMany(batch, { ordered: false });
  }

  return { seeded: true, count: total };
}

module.exports = {
  seedDatabaseIfNeeded,
  ensureIndexes
};
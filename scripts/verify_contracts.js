const { MongoClient } = require("mongodb");

const base = "http://localhost:3000";

async function assert(name, condition, details) {
  if (!condition) {
    throw new Error(`${name} FAILED: ${details}`);
  }
  console.log(`PASS: ${name}`);
}

async function waitForHealth() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`${base}/health`);
      if (r.ok) return;
    } catch (e) {}
    await new Promise((res) => setTimeout(res, 1000));
  }
  throw new Error("Health endpoint did not become ready");
}

async function run() {
  await waitForHealth();

  const mongo = new MongoClient("mongodb://localhost:27017");
  await mongo.connect();
  const db = mongo.db("collaborative_wiki");
  const col = db.collection("documents");

  const count = await col.countDocuments();
  await assert("Seeded at least 1000 documents", count >= 1000, `count=${count}`);

  const indexes = await col.indexes();
  const hasSlugUnique = indexes.some((i) => i.name === "slug_unique" && i.unique && i.key.slug === 1);
  const hasText = indexes.some((i) => i.name === "title_content_text" && i.key._fts === "text");
  await assert("Unique slug index exists", hasSlugUnique, JSON.stringify(indexes));
  await assert("Text index on title/content exists", hasText, JSON.stringify(indexes));

  const sample = await col.findOne({}, { projection: { _id: 0 } });
  await assert("Sample document has required top-level schema",
    typeof sample.slug === "string" &&
    typeof sample.title === "string" &&
    typeof sample.content === "string" &&
    typeof sample.version === "number" &&
    Array.isArray(sample.tags) &&
    typeof sample.metadata === "object" &&
    Array.isArray(sample.revision_history),
    JSON.stringify(sample)
  );

  const postPayload = {
    title: "OCC Test Document",
    content: "Initial content for OCC test",
    tags: ["mongodb", "guide"],
    authorName: "Jane",
    authorEmail: "jane@example.com"
  };

  const postRes = await fetch(`${base}/api/documents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(postPayload)
  });
  await assert("POST /api/documents returns 201", postRes.status === 201, `status=${postRes.status}`);
  const created = await postRes.json();
  await assert("Created document has version 1", created.version === 1, JSON.stringify(created));

  const inserted = await col.findOne({ slug: created.slug });
  await assert("Created document inserted in DB", !!inserted, `slug=${created.slug}`);

  const getRes = await fetch(`${base}/api/documents/${created.slug}`);
  await assert("GET existing document returns 200", getRes.status === 200, `status=${getRes.status}`);
  const got = await getRes.json();
  await assert("GET payload matches created slug", got.slug === created.slug, JSON.stringify(got));

  const getMissing = await fetch(`${base}/api/documents/this-slug-should-not-exist-123456`);
  await assert("GET missing document returns 404", getMissing.status === 404, `status=${getMissing.status}`);

  await col.updateOne({ slug: created.slug }, { $set: { version: 5 } });

  const putOkRes = await fetch(`${base}/api/documents/${created.slug}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "OCC Test Document Updated",
      content: "Updated content",
      version: 5
    })
  });
  await assert("PUT with matching version returns 200", putOkRes.status === 200, `status=${putOkRes.status}`);
  const putOkBody = await putOkRes.json();
  await assert("PUT increments version to 6", putOkBody.version === 6, JSON.stringify(putOkBody));
  await assert(
    "PUT appends revision history",
    Array.isArray(putOkBody.revision_history) && putOkBody.revision_history.some((r) => r.version === 6),
    JSON.stringify(putOkBody.revision_history)
  );

  const beforeConflict = await col.findOne({ slug: created.slug });
  const putConflictRes = await fetch(`${base}/api/documents/${created.slug}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "Conflict Write",
      content: "This should fail",
      version: 4
    })
  });
  await assert("PUT with stale version returns 409", putConflictRes.status === 409, `status=${putConflictRes.status}`);
  const conflictBody = await putConflictRes.json();
  await assert("409 response contains latest document version", conflictBody.version === 6, JSON.stringify(conflictBody));
  const afterConflict = await col.findOne({ slug: created.slug });
  await assert("Conflict does not modify DB document", afterConflict.version === beforeConflict.version, `${beforeConflict.version} -> ${afterConflict.version}`);

  await col.insertMany([
    {
      slug: "search-mongo-guide-1",
      title: "Mongo guide alpha",
      content: "mongo search relevance content",
      version: 1,
      tags: ["guide", "mongodb"],
      metadata: { author: { id: null, name: "A", email: null }, createdAt: new Date(), updatedAt: new Date(), wordCount: 4 },
      revision_history: []
    },
    {
      slug: "search-mongo-api-1",
      title: "Mongo api beta",
      content: "mongo api content",
      version: 1,
      tags: ["api", "mongodb"],
      metadata: { author: { id: null, name: "B", email: null }, createdAt: new Date(), updatedAt: new Date(), wordCount: 3 },
      revision_history: []
    }
  ], { ordered: false }).catch(() => {});

  const searchRes = await fetch(`${base}/api/search?q=mongo`);
  await assert("Search endpoint returns 200", searchRes.status === 200, `status=${searchRes.status}`);
  const searchBody = await searchRes.json();
  await assert("Search returns array", Array.isArray(searchBody), typeof searchBody);
  await assert("Search results include score field", searchBody.length === 0 || typeof searchBody[0].score === "number", JSON.stringify(searchBody[0]));

  const taggedSearchRes = await fetch(`${base}/api/search?q=mongo&tags=guide`);
  await assert("Search with tags returns 200", taggedSearchRes.status === 200, `status=${taggedSearchRes.status}`);
  const taggedSearchBody = await taggedSearchRes.json();
  await assert(
    "Search with tags only returns docs containing all tags",
    taggedSearchBody.every((d) => Array.isArray(d.tags) && d.tags.includes("guide")),
    JSON.stringify(taggedSearchBody.slice(0, 3))
  );

  const mostEditedRes = await fetch(`${base}/api/analytics/most-edited`);
  await assert("Most-edited analytics returns 200", mostEditedRes.status === 200, `status=${mostEditedRes.status}`);
  const mostEditedBody = await mostEditedRes.json();
  await assert("Most-edited returns <=10 entries", Array.isArray(mostEditedBody) && mostEditedBody.length <= 10, JSON.stringify(mostEditedBody));
  await assert(
    "Most-edited sorted desc",
    mostEditedBody.every((item, idx, arr) => idx === 0 || item.editCount <= arr[idx - 1].editCount),
    JSON.stringify(mostEditedBody)
  );

  const cooccurrenceRes = await fetch(`${base}/api/analytics/tag-cooccurrence`);
  await assert("Tag-cooccurrence analytics returns 200", cooccurrenceRes.status === 200, `status=${cooccurrenceRes.status}`);
  const cooccurrenceBody = await cooccurrenceRes.json();
  await assert("Tag-cooccurrence returns array", Array.isArray(cooccurrenceBody), typeof cooccurrenceBody);

  await col.insertOne({
    slug: "legacy-author-doc",
    title: "Legacy author schema",
    content: "legacy schema check",
    version: 1,
    tags: ["legacy"],
    metadata: {
      author: "Old Author Name",
      createdAt: new Date(),
      updatedAt: new Date(),
      wordCount: 3
    },
    revision_history: []
  }).catch(() => {});

  const legacyRes = await fetch(`${base}/api/documents/legacy-author-doc`);
  await assert("Legacy schema read returns 200", legacyRes.status === 200, `status=${legacyRes.status}`);
  const legacyBody = await legacyRes.json();
  await assert(
    "Legacy author is transformed to object in response",
    legacyBody && legacyBody.metadata && legacyBody.metadata.author && typeof legacyBody.metadata.author === "object" && legacyBody.metadata.author.name === "Old Author Name",
    JSON.stringify(legacyBody)
  );

  await mongo.close();
  console.log("ALL CONTRACT CHECKS PASSED");
}

run().catch(async (err) => {
  console.error(err.message || err);
  process.exit(1);
});

#!/usr/bin/env node
const { MongoClient } = require("mongodb");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017";
const DATABASE_NAME = process.env.DATABASE_NAME || "collaborative_wiki";
const BATCH_SIZE = Number(process.env.MIGRATION_BATCH_SIZE || 1000);

async function migrateAuthorSchema() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();

  const db = client.db(DATABASE_NAME);
  const collection = db.collection("documents");

  let processed = 0;

  while (true) {
    const batch = await collection
      .find({ "metadata.author": { $type: "string" } }, { projection: { _id: 1, metadata: 1 } })
      .limit(BATCH_SIZE)
      .toArray();

    if (batch.length === 0) {
      break;
    }

    const operations = batch.map((doc) => ({
      updateOne: {
        filter: { _id: doc._id, "metadata.author": { $type: "string" } },
        update: {
          $set: {
            "metadata.author": {
              id: null,
              name: doc.metadata.author,
              email: null
            }
          }
        }
      }
    }));

    const result = await collection.bulkWrite(operations, { ordered: false });
    processed += result.modifiedCount;

    // eslint-disable-next-line no-console
    console.log(
      `Migrated batch size=${batch.length}, modified=${result.modifiedCount}, totalProcessed=${processed}`
    );
  }

  // eslint-disable-next-line no-console
  console.log(`Migration complete. Total documents updated: ${processed}`);

  await client.close();
}

migrateAuthorSchema().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Migration failed", error);
  process.exit(1);
});

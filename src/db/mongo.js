const { MongoClient } = require("mongodb");
const config = require("../config/env");

let client;
let db;

async function connectToDatabase() {
  if (db) {
    return db;
  }

  client = new MongoClient(config.mongoUri);
  await client.connect();
  db = client.db(config.databaseName);

  return db;
}

function getDb() {
  if (!db) {
    throw new Error("Database connection has not been initialized.");
  }
  return db;
}

async function closeDatabase() {
  if (client) {
    await client.close();
  }
}

module.exports = {
  connectToDatabase,
  getDb,
  closeDatabase
};
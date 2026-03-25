const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const config = {
  port: Number(process.env.PORT || 3000),
  mongoUri: process.env.MONGO_URI || "mongodb://localhost:27017",
  databaseName: process.env.DATABASE_NAME || "collaborative_wiki",
  seedCount: Number(process.env.SEED_COUNT || 10000),
  nodeEnv: process.env.NODE_ENV || "development"
};

module.exports = config;
const config = require("./config/env");
const { connectToDatabase, closeDatabase } = require("./db/mongo");
const { seedDatabaseIfNeeded } = require("./seed/seedDatabase");
const { createApp } = require("./app");

async function bootstrap() {
  await connectToDatabase();
  const seedResult = await seedDatabaseIfNeeded();
  // eslint-disable-next-line no-console
  console.log("Seed status:", seedResult);

  const app = createApp();
  const server = app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`API listening on port ${config.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Failed to bootstrap app", error);
  process.exit(1);
});

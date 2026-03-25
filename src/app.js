const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const routes = require("./routes");

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "2mb" }));
  app.use(morgan("dev"));

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.use(routes);

  app.use((req, res) => {
    res.status(404).json({ message: "Route not found" });
  });

  app.use((error, _req, res, _next) => {
    // eslint-disable-next-line no-console
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  });

  return app;
}

module.exports = { createApp };

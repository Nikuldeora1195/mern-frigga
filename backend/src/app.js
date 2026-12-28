const express = require("express");
const mongoose = require("mongoose");
const { api } = require("./api");

function createApp({
  databaseReady = () => mongoose.connection.readyState === 1,
  jwtSecret,
  jwtExpiresIn = "7d",
} = {}) {
  const app = express();
  app.use(express.json());
  app.get("/api/health", (_req, res) => {
    const ready = databaseReady();
    res
      .status(ready ? 200 : 503)
      .json({
        status: ready ? "ok" : "degraded",
        database: ready ? "connected" : "disconnected",
      });
  });
  app.use("/api/v1", api({ jwtSecret, jwtExpiresIn }));
  app.use(
    express.static(require("path").resolve(__dirname, "../../frontend/dist")),
  );
  app.use((_req, res) =>
    res
      .status(404)
      .json({ error: { code: "NOT_FOUND", message: "Route not found" } }),
  );
  app.use((err, _req, res, _next) => {
    if (err.type === "entity.parse.failed") {
      return res
        .status(400)
        .json({
          error: { code: "INVALID_JSON", message: "Invalid JSON body" },
        });
    }
    if (err.code === 11000)
      return res
        .status(409)
        .json({
          error: { code: "CONFLICT", message: "Record already exists" },
        });
    if (!err.status || err.status >= 500)
      return res
        .status(500)
        .json({
          error: { code: "INTERNAL_ERROR", message: "Internal server error" },
        });
    return res
      .status(err.status)
      .json({
        error: {
          code: err.code || "INTERNAL_ERROR",
          message: err.status ? err.message : "Internal server error",
          ...(err.details ? { details: err.details } : {}),
        },
      });
  });
  return app;
}

module.exports = { createApp };

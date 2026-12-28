// Persistent, loopback-only replica set for Windows development.
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const path = require("path");
const fs = require("fs");
const dbPath = path.resolve(__dirname, "../.local-db");
fs.mkdirSync(dbPath, { recursive: true });
MongoMemoryReplSet.create({
  instanceOpts: [{ port: 27018, dbPath }],
  replSet: { count: 1, name: "rs0", storageEngine: "wiredTiger" },
})
  .then((db) => {
    console.log("Local replica set ready", db.getUri("opsdesk"));
    process.once("SIGINT", async () => {
      await db.stop({ doCleanup: false });
      process.exit();
    });
  })
  .catch(() => {
    console.error("Could not start local MongoDB");
    process.exitCode = 1;
  });

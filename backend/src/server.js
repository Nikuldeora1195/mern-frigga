const mongoose = require("mongoose");
const { createApp } = require("./app");
const { loadConfig } = require("./config");

const { port, mongoUri, jwtSecret, jwtExpiresIn } = loadConfig();
async function connect() {
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  } catch {
    console.error(
      "MongoDB connection failed; health endpoint will report degraded.",
    );
    setTimeout(connect, 5000);
  }
}
connect();
createApp({ jwtSecret, jwtExpiresIn }).listen(port, () =>
  console.log(`OpsDesk API listening on port ${port}`),
);

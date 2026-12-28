require("dotenv").config();

function loadConfig(env = process.env) {
  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }
  const mongoUri = env.MONGODB_URI;
  if (!mongoUri || !/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) {
    throw new Error("MONGODB_URI must be a MongoDB connection URI");
  }
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.startsWith("replace-") || jwtSecret.length < 24)
    throw new Error("JWT_SECRET must be at least 24 characters");
  if (env.JWT_EXPIRES_IN && !/^[1-9]\d{0,5}[smhd]$/.test(env.JWT_EXPIRES_IN))
    throw Error("Invalid JWT_EXPIRES_IN");
  const authLimit = Number(env.AUTH_RATE_LIMIT || 20),
    authWindowMs = Number(env.AUTH_WINDOW_MS || 900000);
  if (
    !Number.isSafeInteger(authLimit) ||
    authLimit < 1 ||
    !Number.isInteger(authWindowMs) ||
    authWindowMs < 1000 ||
    authWindowMs > 86400000
  )
    throw Error("Invalid authentication rate limit");
  return {
    authLimit,
    authWindowMs,
    port,
    mongoUri,
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || "8h",
  };
}

module.exports = { loadConfig };

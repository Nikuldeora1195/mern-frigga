const { randomUUID } = require("node:crypto");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { createApp } = require("../src/app");
const { loadConfig } = require("../src/config");
const { Session, User } = require("../src/models");
const jwtSecret = randomUUID();
const app = request(createApp({ jwtSecret }));
const sign = (expiresIn) =>
  jwt.sign({ sub: "1234567890abcdef12345678", jti: randomUUID() }, jwtSecret, {
    expiresIn,
  });
const me = (token) =>
  app.get("/api/v1/auth/me").set("Authorization", "Bearer " + token);
afterEach(() => jest.restoreAllMocks());
test.each([
  ["malformed", "bad-token"],
  ["expired", sign(-10)],
])("%s JWT is rejected before database access", async (_, token) => {
  const lookup = jest.spyOn(Session, "exists").mockResolvedValue(null);
  await me(token).expect(401);
  expect(lookup).not.toHaveBeenCalled();
});
test.each(["session", "user"])(
  "%s database outage returns a safe 500 instead of invalidating authentication",
  async (target) => {
    const error = Error("private data");
    const lookup = jest.spyOn(Session, "exists").mockResolvedValue(true);
    if (target === "session") lookup.mockRejectedValue(error);
    else jest.spyOn(User, "findById").mockRejectedValue(error);
    const res = await me(sign(60)).expect(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(res.text).not.toContain(error.message);
  },
);
test("registration and login share a client quota, independent of health and protected endpoints", async () => {
  const client = request(
    createApp({ jwtSecret, authLimit: 2, authWindowMs: 60000 }),
  );
  const attempt = (path) => client.post("/api/v1/auth/" + path).send({});
  await attempt("login").expect(400);
  await attempt("register").expect(400);
  await attempt("login").expect(429).expect("Retry-After", /\d+/);
  await attempt("register").expect(429);
  await client.get("/api/v1/auth/me").expect(401);
  await client.get("/api/health").expect(503);
});
test("invalid throttle settings fail at startup", () => {
  const env = {
    JWT_SECRET: jwtSecret,
    MONGODB_URI: "mongodb://localhost/test",
  };
  expect(() => loadConfig({ ...env, AUTH_RATE_LIMIT: "0" })).toThrow(
    /rate limit/,
  );
  expect(() => loadConfig({ ...env, AUTH_WINDOW_MS: "invalid" })).toThrow(
    /rate limit/,
  );
});

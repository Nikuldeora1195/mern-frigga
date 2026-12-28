const request = require("supertest");
const { createApp } = require("../src/app");
const { loadConfig } = require("../src/config");

describe("foundation", () => {
  const app = createApp();
  afterEach(() => jest.restoreAllMocks());

  test("reports an unavailable database", async () => {
    const response = await request(
      createApp({ databaseReady: () => false }),
    ).get("/api/health");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "degraded",
      database: "disconnected",
    });
  });

  test("reports a connected database", async () => {
    const response = await request(
      createApp({ databaseReady: () => true }),
    ).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body.database).toBe("connected");
  });

  test("returns structured errors", async () => {
    expect((await request(app).get("/missing")).status).toBe(404);
    const response = await request(app)
      .post("/missing")
      .set("Content-Type", "application/json")
      .send("{");
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_JSON");
  });

  test("validates configuration", () => {
    expect(() =>
      loadConfig({ PORT: "0", MONGODB_URI: "mongodb://localhost/db" }),
    ).toThrow("PORT");
    expect(() => loadConfig({})).toThrow("MONGODB_URI");
  });
});

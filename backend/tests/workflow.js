const { expect } = require("expect");
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const mongoose = require("mongoose");
const request = require("supertest")(
  require("../src/app").createApp({
    jwtSecret: require("crypto").randomBytes(32),
  }),
);
let db;
async function run() {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(db.getUri(), { serverSelectionTimeoutMS: 4000 });
  await Promise.all(
    Object.values(require("../src/models")).map((m) => m.init()),
  );
  async function send(
    path,
    token,
    fields,
    status = 200,
    method = fields ? "post" : "get",
  ) {
    const r = await request[method]("/api/v1" + path)
      .set("Authorization", "Bearer " + (token || ""))
      .send(fields);
    expect([r.status, r.status !== status ? r.body.error : null]).toEqual([
      status,
      null,
    ]);
    return r.body.data;
  }

  await send("/workspaces", null, null, 401);
  const credentials = {
    email: "one@example.com",
    password: "valid-test-password",
  };
  const register = (email) =>
    send(
      "/auth/register",
      null,
      { ...credentials, email, displayName: "Tester" },
      201,
    );
  const a = await register(credentials.email),
    b = await register("two@example.com");
  expect((await send("/auth/login", null, credentials)).user).toEqual(a.user);
  await send("/auth/login", null, { ...credentials, password: "wrong" }, 401);
  expect(await send("/auth/me", a.token)).not.toHaveProperty("passwordHash");
  const workspace = async (t) =>
    "/workspaces/" + (await send("/workspaces", t, { name: "Test" }, 201)).id;
  const w = await workspace(a.token),
    other = await workspace(b.token);
  await send(w + "/dashboard", b.token, null, 404);
  const fields = {
    title: "Latency [api]",
    description: "Delayed",
    severity: "High",
    affectedService: "API",
    assigneeId: b.user.id,
  };
  await send(w + "/incidents", a.token, fields, 400);
  await send(w + "/members", a.token, { email: b.user.email }, 404);
  const invitation = await send(
    w + "/invitations",
    a.token,
    { email: b.user.email },
    201,
  );
  await send("/invitations/accept", b.token, { token: invitation.token }, 201);
  await send(w + "/invitations", b.token, { email: a.user.email }, 403);
  await send(w + "/members/" + a.user.id, a.token, null, 409, "delete");
  const incidents = await Promise.all(
    [a, b].map((u) => send(w + "/incidents", u.token, fields, 201)),
  );
  expect(incidents[0].reference).not.toEqual(incidents[1].reference);
  const suffix = "/incidents/" + incidents[0].id,
    path = w + suffix;
  await send(other + suffix, b.token, null, 404);
  await send(other + suffix + "/comments", b.token, { body: "x" }, 404);
  let revision = 0;
  const patch = async (data, status = 200) => {
    const result = await send(
      path,
      b.token,
      { revision, ...data },
      status,
      "patch",
    );
    if (status === 200) revision = result.revision;
    return result;
  };
  await patch({ status: "Resolved", severity: "Low" }, 409);
  expect((await send(path + "/activity", a.token)).length).toBe(1);
  await patch({
    status: "Investigating",
    severity: "Critical",
    assigneeId: null,
  });
  expect((await patch({ status: "Resolved" })).resolvedAt).toBeTruthy();
  expect((await patch({ status: "Closed" })).closedAt).toBeTruthy();
  const concurrent = await Promise.all(
    [a, b].map((account, n) =>
      request
        .patch("/api/v1" + path)
        .set("Authorization", "Bearer " + account.token)
        .send({ revision, title: "Latency [api] " + n }),
    ),
  );
  expect(concurrent.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(concurrent.find((r) => r.status === 409).body.error.code).toBe(
    "STALE_INCIDENT",
  );
  expect((await send(path, a.token)).title).toBe(
    concurrent.find((r) => r.status === 200).body.data.title,
  );
  await send(path + "/comments", b.token, { body: "Recovered" }, 201);
  expect((await send(path + "/comments", a.token))[0].body).toBe("Recovered");
  expect(
    (await send(path + "/activity", a.token)).map((e) => e.event),
  ).toContain("assignee_changed");
  expect(await send(w + "/dashboard", a.token)).toMatchObject({
    total: 2,
    active: 1,
    bySeverity: { Critical: 1 },
    averageResolutionMs: expect.any(Number),
  });
  expect(
    await send(w + "/incidents?severity=Critical&search=%5B&limit=1", a.token),
  ).toHaveLength(1);
  await require("./hardening")({ a, b, credentials, send, workspace, request });
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
    await db?.stop();
  });

const { expect } = require("expect");
const { createHash } = require("node:crypto");
const { Activity, Invitation, Membership, Incident } = require("../src/models");
module.exports = async ({ a, b, credentials, send, workspace, request }) => {
  const another = await send("/auth/login", null, credentials);
  await send("/auth/logout", another.token, {}, 204);
  await send("/auth/me", another.token, null, 401);
  await send("/auth/me", a.token);
  const w = await workspace(a.token),
    other = await workspace(a.token);
  const path = w + "/invitations";
  const create = (role = "Member") =>
    send(path, a.token, { email: b.user.email.toUpperCase(), role }, 201);
  const accept = (invite, status) =>
    send("/invitations/accept", b.token, { token: invite.token }, status);
  const expired = await create();
  const record = await Invitation.findById(expired.id).select("+tokenHash");
  expect(
    record.tokenHash ===
      createHash("sha256").update(expired.token).digest("hex"),
  ).toBe(true);
  expect(JSON.stringify(record).includes(expired.token)).toBe(false);
  const listed = (await send(path, a.token))[0];
  expect("token" in listed || "tokenHash" in listed).toBe(false);
  await Invitation.updateOne({ _id: expired.id }, { expiresAt: new Date(0) });
  await accept(expired, 404);
  const rotated = await create("Admin");
  const revoked = await create();
  await accept(rotated, 404);
  await send(
    other + "/invitations/" + revoked.id,
    a.token,
    null,
    404,
    "delete",
  );
  await send(path + "/" + revoked.id, a.token, null, 204, "delete");
  await accept(revoked, 404);
  const invite = await create();
  await send("/invitations/accept", null, { token: invite.token }, 401);
  await send("/invitations/accept", a.token, { token: invite.token }, 404);
  await send(
    "/invitations/accept",
    b.token,
    { token: invite.token, role: "Admin" },
    400,
  );
  await send(path, b.token, null, 404);
  const simultaneous = await Promise.all(
    [1, 2].map(() =>
      request
        .post("/api/v1/invitations/accept")
        .set("Authorization", "Bearer " + b.token)
        .send({ token: invite.token }),
    ),
  );
  expect(simultaneous.map((r) => r.status).sort()).toEqual([201, 404]);
  await accept(invite, 404);
  await send(path, b.token, null, 403);
  await send(path + "/" + invite.id, b.token, null, 403, "delete");
  await send(path, a.token, { email: b.user.email, role: "Admin" }, 409);
  await send(w + "/members/" + b.user.id, a.token, null, 204, "delete");
  await send(w + "/dashboard", b.token, null, 404);
  await send(
    w + "/incidents",
    b.token,
    { title: "test", description: "test" },
    404,
  );
  await accept(invite, 404);
  await accept(await create("Admin"), 201);
  const invitations = await Promise.all(
    [a, b].map((u, n) =>
      send(path, u.token, { email: "pending" + n + "@example.com" }, 201),
    ),
  );
  // Both admins demote themselves from the same initial state. One must remain.
  const demotions = await Promise.all(
    [a, b].map((u) =>
      request
        .patch("/api/v1" + w + "/members/" + u.user.id)
        .set("Authorization", "Bearer " + u.token)
        .send({ role: "Member" }),
    ),
  );
  expect(demotions.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(
    (await send(w + "/members", a.token)).filter((m) => m.role === "Admin"),
  ).toHaveLength(1);

  const remaining = demotions.findIndex((r) => r.status === 409);
  expect(
    (await send(path, [a, b][remaining].token)).map((invite) => invite.id),
  ).toEqual([invitations[remaining].id]);
  const base = other + "/incidents";
  const fields = {
    title: "Response times",
    description: "Slow requests",
    assigneeId: a.user.id,
  };
  const i = await send(base, a.token, fields, 201);
  const url = base + "/" + i.id;
  const edit = (body, status) => send(url, a.token, body, status, "patch");
  await edit({ title: "missing revision" }, 400);
  await edit({ revision: 0, affectedService: "X".repeat(201) }, 400);
  const unchanged = await edit({
    revision: 0,
    status: "Open",
    assigneeId: a.user.id.toUpperCase(),
  });
  expect(unchanged.revision).toBe(0);
  expect(await send(url + "/activity", a.token)).toHaveLength(1);
  const changes = {
    revision: 0,
    title: "Latency",
    description: "Details",
    affectedService: "API",
    severity: "High",
    status: "Investigating",
    assigneeId: null,
  };
  // Fail after one history write to exercise rollback of earlier writes.
  const original = Activity.create;
  let calls = 0;
  try {
    Activity.create = async function (...args) {
      if (++calls === 2) throw Error("Simulated activity failure");
      return original.apply(this, args);
    };
    await edit(changes, 500);
  } finally {
    Activity.create = original;
  }
  expect(calls).toBe(2);
  expect(await send(url, a.token)).toMatchObject({
    revision: 0,
    status: "Open",
    title: fields.title,
    assignee: { _id: a.user.id },
  });
  expect(await send(url + "/activity", a.token)).toHaveLength(1);
  expect((await edit(changes)).revision).toBe(1);
  const history = await send(url + "/activity", a.token);
  expect(history.map((e) => e.event).sort()).toEqual([
    "assignee_changed",
    "description_changed",
    "incident_created",
    "service_changed",
    "severity_changed",
    "status_changed",
    "title_changed",
  ]);
  expect(history.find((e) => e.event === "title_changed").details).toEqual({
    before: fields.title,
    after: "Latency",
  });
  expect(
    (await edit({ revision: 1, affectedService: "  " })).affectedService,
  ).toBe("");
  await send(base, a.token, fields, 201);
  const tied = new Date("2025-01-01");
  for (const [model, filter, endpoint, reverse] of [
    [Incident, { workspace: i.workspace }, base, true],
    [Activity, { incident: i.id }, url + "/activity", false],
    [Membership, { workspace: w.split("/").pop() }, w + "/members", false],
  ]) {
    await model.collection.updateMany(
      { _id: { $in: await model.distinct("_id", filter) } },
      { $set: { createdAt: tied } },
    );
    expect(
      await model.countDocuments({ ...filter, createdAt: tied }),
    ).toBeGreaterThan(1);
    const expected = (
      await model.find(filter).sort({ _id: reverse ? -1 : 1 })
    ).map((row) => row.id);
    const ids = [];
    for (let page = 1; page <= expected.length; page++)
      ids.push((await send(endpoint + "?limit=1&page=" + page, a.token))[0].id);
    expect(ids).toEqual(expected);
  }
};

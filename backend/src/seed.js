const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { loadConfig } = require("./config");
const models = require("./models");
const { User, Membership, Workspace, Incident, Comment, Activity } = models;
const examples = [
  [
    "Checkout requests timing out",
    "Payments API",
    "Critical",
    "Investigating",
    "Payment authorization exceeds the upstream timeout.",
    "Routing traffic to the secondary provider.",
  ],
  [
    "Search indexing delayed",
    "Product search",
    "High",
    "Open",
    "New products take over ten minutes to appear.",
    "Consumer lag started during the last import.",
  ],
  [
    "Password reset emails delayed",
    "Notifications",
    "Medium",
    "Resolved",
    "Delivery queue exceeded its latency target.",
    "Workers restarted and the queue drained.",
  ],
  [
    "Missing chart labels",
    "Analytics",
    "Low",
    "Closed",
    "Axis labels disappeared after a release.",
    "Verified the fix on smaller screens.",
  ],
  [
    "Elevated sign-in errors",
    "Identity",
    "High",
    "Investigating",
    "Sign-in fails intermittently for SSO users.",
    "Checking token exchange latency.",
  ],
  [
    "Stale inventory counts",
    "Warehouse sync",
    "Medium",
    "Open",
    "Stock levels differ between regions.",
    "Replication delay confirmed.",
  ],
  [
    "Edge cache misses",
    "CDN",
    "Low",
    "Resolved",
    "Static assets bypassed the edge cache.",
    "Corrected the cache headers.",
  ],
  [
    "Webhook delivery failures",
    "Integrations",
    "High",
    "Resolved",
    "Webhook retries are piling up.",
    "Replayed the failed batch.",
  ],
  [
    "Order queue stalled",
    "Orders",
    "Critical",
    "Closed",
    "Orders stopped reaching fulfillment.",
    "Failover and reconciliation completed.",
  ],
  [
    "Slow report exports",
    "Analytics",
    "Medium",
    "Investigating",
    "CSV downloads time out for large organizations.",
    "Profiling the export query.",
  ],
  [
    "Health check flapping",
    "Gateway",
    "Low",
    "Closed",
    "A single zone reported intermittent timeouts.",
    "Replaced an unhealthy instance.",
  ],
  [
    "File upload retries",
    "Storage",
    "Medium",
    "Resolved",
    "Large documents need multiple attempts.",
    "Increased the upload timeout.",
  ],
];
async function seed(password) {
  if (!password || password.length < 8 || Buffer.byteLength(password) > 72)
    throw Error("Set DEMO_PASSWORD (8 characters minimum, 72 bytes maximum)");
  mongoose.set("transactionAsyncLocalStorage", true);
  await Promise.all(Object.values(models).map((m) => m.init()));
  const passwordHash = await bcrypt.hash(password, 12);
  return mongoose.connection.transaction(async () => {
    const people = [];
    for (const [displayName, email] of [
      ["Alex Morgan", "alex@opsdesk.demo"],
      ["Sam Patel", "sam@opsdesk.demo"],
      ["Kai Chen", "kai@opsdesk.demo"],
    ]) {
      if (await User.exists({ email }))
        throw Error("Demo account exists. Use an empty demo database.");
      people.push(await User.create({ displayName, email, passwordHash }));
    }
    const creator = people[0]._id,
      workspace = (
        await Workspace.create({
          name: "Acme Engineering",
          creator,
          sequence: examples.length,
        })
      )._id;
    for (const user of people)
      await Membership.create({
        workspace,
        user: user._id,
        role: user === people[0] ? "Admin" : "Member",
      });
    for (const [
      n,
      [title, affectedService, severity, status, description, body],
    ] of examples.entries()) {
      const createdAt = new Date(Date.now() - (n * 6 + 2) * 3600000);
      const at = (m) => new Date(+createdAt + m * 60000);
      const actor = people[(n + 1) % 3]._id;
      const resolvedAt = ["Closed", "Resolved"].includes(status)
        ? at(32 + n * 7)
        : undefined;
      const closedAt = status === "Closed" ? at(150) : undefined;
      const incident = (
        await Incident.create({
          workspace,
          creator,
          reporter: creator,
          assignee: actor,
          title,
          affectedService,
          severity,
          status,
          description,
          createdAt,
          resolvedAt,
          closedAt,
          reference: "INC-" + String(n + 1).padStart(4, "0"),
        })
      )._id;
      const scope = { workspace, incident };
      await Comment.create({
        ...scope,
        author: actor,
        body,
        createdAt: at(12),
      });
      const events = [
        { actor: creator, event: "incident_created", createdAt },
        { actor, event: "comment_added", createdAt: at(12) },
      ];
      const order = ["Open", "Investigating", "Resolved", "Closed"];
      for (let j = 1; j <= order.indexOf(status); j++)
        events.push({
          actor,
          event: "status_changed",
          details: { before: order[j - 1], after: order[j] },
          createdAt: [null, at(5), resolvedAt, closedAt][j],
        });
      await Activity.insertMany(events.map((e) => ({ ...scope, ...e })));
    }
  });
}
async function main() {
  const { mongoUri } = loadConfig();
  if (process.env.NODE_ENV === "production")
    throw Error("Demo seeding disabled in production");
  await mongoose.connect(mongoUri);
  await seed(process.env.DEMO_PASSWORD);
  console.log("Created Acme Engineering and 12 incidents.");
}
if (require.main === module)
  main()
    .catch((e) => {
      console.error(e.name === "Error" ? e.message : "Demo seed failed");
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
module.exports = { seed };

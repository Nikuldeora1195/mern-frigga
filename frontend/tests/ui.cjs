// Run from the repository root after building frontend/dist.
const backend = require("node:module").createRequire(
  require("node:path").resolve(__dirname, "../../backend/package.json"),
);
const { chromium } = backend("playwright-core");
const { MongoMemoryReplSet } = backend("mongodb-memory-server-core");
const mongoose = backend("mongoose");
const { randomUUID } = require("crypto");
const assert = require("node:assert/strict");
let db, browser, server;
async function run() {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(db.getUri());
  const password = randomUUID();
  await backend("./src/seed").seed(password);
  server = backend("./src/app")
    .createApp({ jwtSecret: randomUUID() })
    .listen(0, "127.0.0.1");
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const visible = (text) =>
    page.getByText(text, { exact: true }).first().waitFor();
  const fill = (name, value) => page.locator("[name=" + name + "]").fill(value);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("http://127.0.0.1:" + server.address().port);
  await fill("email", "alex@opsdesk.demo");
  await fill("password", password);
  await click("Sign in");
  await visible("Recent incidents");
  await click("Toggle sidebar");
  await click("Use dark theme");
  await page.reload();
  await visible("Recent incidents");
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  assert.equal(await page.locator(".compact aside").count(), 1);
  await click("Toggle sidebar");
  await click("Account menu");
  await page.locator("#profile button").first().click();
  await page.locator(".content").getByText("alex@opsdesk.demo").waitFor();
  await click("Overview");
  await visible("Recent incidents");
  await click("Use light theme");
  await click("View all");
  await visible("1–10 of 12");
  await click("Next");
  await visible("11–12 of 12");
  await fill("search", "INC-0001");
  await visible("1–1 of 1");
  await page.locator("[name=severity]").selectOption("Low");
  await visible("No matching incidents");
  await click("Clear filters");
  await page.locator("[name=status]").selectOption("Investigating");
  await visible("1–3 of 3");
  await page.locator("[name=assigneeId]").selectOption({ label: "Sam Patel" });
  await visible("1–2 of 2");
  await click("Checkout requests timing out");
  await visible("Incident information");
  await click("Edit");
  await page.locator("[name=severity]").selectOption("High");
  await page.locator("[name=assigneeId]").selectOption({ label: "Kai Chen" });
  await click("Save changes");
  await visible("Sam Patel → Kai Chen");
  await visible("Critical → High");
  page.on("dialog", (dialog) => dialog.accept());
  await click("Move to Resolved");
  await click("Move to Closed");
  await page.locator(".Closed").waitFor();
  assert.equal(await page.getByRole("button", { name: /Move to/ }).count(), 0);
  await visible("Resolved → Closed");
  await click("Overview");
  assert.deepEqual(errors, []);
  console.log("UI checks passed");
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server?.close();
    await mongoose.disconnect();
    await db?.stop();
  });

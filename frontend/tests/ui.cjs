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
  await page.keyboard.press("Escape");
  await page.locator("#profile").waitFor({ state: "hidden" });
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
  await page.locator("tbody button").first().click();
  await visible("Incident information");
  await page.locator(".detailActions").getByText("Incidents").click();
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
  await page.locator(".detailActions").getByText("Incidents").click();
  await visible("1–2 of 2");
  assert.equal(
    await page.locator("[name=status]").inputValue(),
    "Investigating",
  );
  await click("Checkout requests timing out");
  await click("Edit");
  await fill("description", "Local draft");
  const peer = await browser.newPage();
  peer.setDefaultTimeout(6000);
  await peer.goto(page.url());
  await peer.fill("[name=email]", "sam@opsdesk.demo");
  await peer.fill("[name=password]", password);
  const peerClick = (name) =>
    peer.getByRole("button", { name, exact: true }).click();
  await peerClick("Sign in");
  await peerClick("Checkout requests timing out");
  await peerClick("Edit");
  await peer.fill("[name=affectedService]", "Updated payments");
  await peerClick("Save changes");
  await peer.getByText("Updated payments", { exact: true }).waitFor();
  await peer.close();
  const outgoing = page.waitForRequest((r) => r.method() === "PATCH");
  await click("Save changes");
  assert.deepEqual(Object.keys((await outgoing).postDataJSON()).sort(), [
    "description",
    "revision",
  ]);
  await page
    .getByRole("alert")
    .filter({ hasText: /This incident has changed/ })
    .waitFor();
  assert.equal(
    await page.locator("[name=description]").inputValue(),
    "Local draft",
  );
  await click("Discard draft and refresh");
  await visible("Updated payments");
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
  await click("Settings");
  await fill("name", "Renamed team");
  await click("Save workspace name");
  await page.locator("aside .switcher b").getByText("Renamed team").waitFor();
  await click("Sign out");
  await click("New to OpsDesk? Create an account");
  await fill("displayName", "New operator");
  await fill("email", "operator@example.com");
  await fill("password", password);
  await click("Create account");
  await visible("Your first workspace");
  await fill("name", "Operations");
  await click("Create workspace");
  await visible("Recent incidents");
  await click("Create workspace");
  await fill("name", "Support");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create workspace" })
    .click();
  await page.locator("aside .switcher b").getByText("Support").waitFor();
  await page.locator("aside select").selectOption({ label: "Operations" });
  await page.locator("aside .switcher b").getByText("Operations").waitFor();
  await click("Team");
  await visible("Members (1)");
  await click("Invite member");
  await fill("email", "sam@opsdesk.demo");
  await click("Generate invitation");
  const url = await page.getByLabel("Invitation link").inputValue();
  await click("Done");
  await visible("Members (1)");
  const recipient = await browser.newPage();
  recipient.setDefaultTimeout(6000);
  await recipient.goto(url);
  await recipient.locator("[name=email]").fill("sam@opsdesk.demo");
  await recipient.locator("[name=password]").fill(password);
  await recipient.getByRole("button", { name: "Sign in" }).click();
  await recipient.getByRole("button", { name: "Accept invitation" }).click();
  await recipient
    .locator("aside .switcher b")
    .getByText("Operations")
    .waitFor();
  await recipient.close();
  await page.reload();
  await click("Team");
  await visible("Members (2)");
  const sam = page.getByRole("row").filter({ hasText: "Sam Patel" });
  await sam.getByText("Change role").click();
  await page.locator("[name=role]").selectOption("Admin");
  await click("Save role");
  await sam.getByText("Admin", { exact: true }).waitFor();
  await click("Remove Sam Patel");
  await click("Remove member");
  await visible("Members (1)");
  await click("Sign out");
  await fill("email", "sam@opsdesk.demo");
  await fill("password", password);
  await click("Sign in");
  await click("Team");
  await visible("Members (3)");
  assert.equal(
    await page.getByRole("button", { name: "Invite member" }).count(),
    0,
  );
  await click("Settings");
  await page.getByText(/Only admins/).waitFor();
  await click("Overview");
  await visible("Recent incidents");
  for (const width of [1280, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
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

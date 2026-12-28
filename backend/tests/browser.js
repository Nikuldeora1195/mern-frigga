const { chromium } = require("playwright-core");
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const mongoose = require("mongoose");
const { randomUUID } = require("crypto");
let db, browser, server;
async function smoke() {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(db.getUri());
  const password = randomUUID();
  await require("../src/seed").seed(password);
  server = require("../src/app")
    .createApp({ jwtSecret: randomUUID() })
    .listen(0, "127.0.0.1");
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto("http://127.0.0.1:" + server.address().port);
  const fill = (name, value) => page.locator("[name=" + name + "]").fill(value);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await fill("email", "alex@opsdesk.demo");
  await fill("password", password);
  await click("Sign in");
  await page.getByText("Recent incidents").waitFor();
  await click("New incident");
  await fill("title", "Browser smoke test");
  await fill("affectedService", "Checkout");
  await fill("description", "Check latency");
  await click("Create incident");
  await click("Edit");
  await fill("title", "Updated checkout");
  await click("Save changes");
  await page.getByRole("heading", { name: "Updated checkout" }).waitFor();
  await page.getByText("Browser smoke test → Updated checkout").waitFor();
  page.on("dialog", (d) => d.accept());
  await click("Move to Investigating");
  await click("Move to Resolved");
  await fill("body", "All good");
  await click("Post comment");
  await page.getByText("All good", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Menu");
  await click("Team");
  await page.getByText("Members (3)").waitFor();
  await click("Menu");
  await click("Sign out");
  await page.getByText("Welcome back").waitFor();
  console.log("Browser smoke passed");
}
smoke()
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

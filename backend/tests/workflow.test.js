test("authenticated team workflow, authorization and isolation", async () => {
  // Run the Mongo driver in Node's native realm outside Jest's VM.
  await require("util").promisify(require("child_process").execFile)(
    process.execPath,
    [require.resolve("./workflow")],
  );
}, 600000);

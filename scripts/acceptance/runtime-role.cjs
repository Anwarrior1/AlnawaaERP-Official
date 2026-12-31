// Loaded only by the acceptance runner. Keep existing HTTP fixtures on a non-owner connection.
"use strict";
const cp = require("node:child_process");
const path = require("node:path");
const spawn = cp.spawn;
const execFileSync = cp.execFileSync;
const env = process.env;
if (env.ALNAWAA_ACCEPTANCE_RUN) {
  const owner = new URL(env.ALNAWAA_TEST_DATABASE_URL);
  const runtime = new URL(env.ALNAWAA_ACCEPTANCE_RUNTIME_URL);
  function fixtureSchema(value) {
    const requested = new URL(value);
    const schema = requested.searchParams.get("schema");
    if (requested.protocol !== owner.protocol || requested.host !== owner.host ||
        requested.pathname !== owner.pathname || requested.username !== owner.username ||
        requested.password !== owner.password || !/^[a-z][a-z0-9_]{0,62}$/.test(schema ?? "") ||
        schema === "public" || [...requested.searchParams.keys()].join(",") !== "schema") {
      throw new Error("Acceptance fixture attempted an unverified application database connection");
    }
    return schema;
  }
  function guard(action, schema) {
    execFileSync(env.ALNAWAA_ACCEPTANCE_PYTHON,
      [path.join(__dirname, "run.py"), action, schema], {env, stdio: "pipe"});
  }
  cp.execFileSync = function (command, args, options) {
    if (command === process.execPath && Array.isArray(args) &&
        args[0]?.endsWith("prisma/build/index.js") && args[1] === "migrate") {
      guard("verify-fixture", fixtureSchema(options?.env?.DATABASE_URL));
    }
    return execFileSync.apply(this, arguments);
  };
  cp.spawn = function (command, args, options) {
    if (command !== process.execPath || !Array.isArray(args) ||
        path.basename(args[0] ?? "") !== "server.js" || !options?.env?.DATABASE_URL) {
      return spawn.apply(this, arguments);
    }
    if (env.ALNAWAA_ACCEPTANCE_INDEPENDENT === "1") {
      const confined = require("./confined-startup.cjs")(spawn, command, args, options);
      if (confined) return confined;
    }
    const schema = fixtureSchema(options.env.DATABASE_URL);
    guard("grant-runtime", schema);
    const url = new URL(runtime);
    url.searchParams.set("schema", schema);
    const childEnv = {...options.env, DATABASE_URL: url.href};
    for (const key of Object.keys(childEnv)) {
      if (key.startsWith("ALNAWAA_ACCEPTANCE_") || key === "ALNAWAA_TEST_DATABASE_URL" ||
          key === "NODE_OPTIONS") delete childEnv[key];
    }
    childEnv.NODE_OPTIONS = "--require=" + path.join(__dirname, "request-diagnostics.cjs");
    return spawn.call(this, command, args, {...options, env: childEnv});
  };
}

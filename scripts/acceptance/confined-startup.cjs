"use strict";
const fs = require("node:fs");
const path = require("node:path");
module.exports = function confinedStartup(spawn, command, args, options) {
  const env = options?.env;
  if (args.length !== 1 || args[0] !== "server.js" ||
      env.DATABASE_URL !== "postgresql://unused:unused@127.0.0.1:1/unused" ||
      env.NODE_ENV !== "production" || env.ALNAWAA_SECURE_COOKIES !== "false" ||
      env.ALNAWAA_ENABLE_HSTS !== "true" || options.cwd !== path.resolve(__dirname, "../..")) {
    return null;
  }
  const helper = process.env.ALNAWAA_ACCEPTANCE_CONFINED_EXEC;
  const port = process.env.ALNAWAA_ACCEPTANCE_CONFINEMENT_PORT;
  const scratch = path.dirname(process.env.ALNAWAA_ACCEPTANCE_IDENTITY);
  if (helper !== path.join(scratch, "confined-startup") || !fs.existsSync(helper) || !/^\d+$/.test(port)) {
    throw new Error("Negative startup confinement has not been provisioned");
  }
  const childEnv = { ...env };
  for (const key of Object.keys(childEnv)) {
    if (key.startsWith("ALNAWAA_ACCEPTANCE_") || key === "ALNAWAA_TEST_DATABASE_URL" || key === "NODE_OPTIONS") delete childEnv[key];
  }
  return spawn("/usr/bin/sandbox-exec", ["-p", "(version 1)(allow default)(deny network*)", helper, port, command, ...args],
    { ...options, env: childEnv });
};

"use strict";
const http = require("node:http");
const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function (event, ...args) {
  if (event === "clientError") {
    const error = args[0];
    process.stderr.write(`[request-diagnostic] ${JSON.stringify({pid: process.pid, phase: "clientError", code: error.code, prefix: error.rawPacket?.subarray(0,3).toString("hex")})}\n`);
  }
  if (event === "connection") {
    process.stderr.write(`[request-diagnostic] ${JSON.stringify({pid: process.pid, phase: "connection", remote: args[0].remoteAddress})}\n`);
  }
  if (event === "request") {
    const [request, response] = args;
    const started = Date.now();
    const pathname = request.url.split("?")[0];
    const record = phase => process.stderr.write(`[request-diagnostic] ${JSON.stringify({ pid: process.pid,
      phase, method: request.method, path: pathname, status: response.statusCode, elapsed: Date.now() - started })}\n`);
    record("arrival");
    response.once("finish", () => record("finish"));
    response.once("close", () => record("close"));
  }
  return emit.call(this, event, ...args);
};

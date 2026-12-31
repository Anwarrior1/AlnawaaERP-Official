"use strict";

const cp = require("node:child_process");
const NativeWebSocket = globalThis.WebSocket;
const commands = new WeakMap();
function record(kind, data) {
  process.stderr.write(`[acceptance-diagnostic] ${JSON.stringify({ at: new Date().toISOString(), pid: process.pid, kind, ...data })}\n`);
}
function expressionLabel(expression) {
  if (typeof expression !== "string") return undefined;
  if (/loginPassword|password|cookie|csrf/i.test(expression)) return "[credential expression redacted]";
  return expression.slice(0, 2000);
}
globalThis.WebSocket = class extends NativeWebSocket {
  constructor(url, ...args) {
    super(url, ...args);
    commands.set(this, new Map());
    record("websocket-created", { url: String(url) });
    for (const event of ["open", "close", "error"]) {
      this.addEventListener(event, e => record(`websocket-${event}`, { code: e.code }));
    }
    this.addEventListener("message", event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const command = commands.get(this).get(message.id);
        commands.get(this).delete(message.id);
        record("cdp-response", { id: message.id, method: command?.method, expression: command?.expression,
          error: message.error, exception: message.result?.exceptionDetails?.text });
      } else if (/^(Page\.(frameNavigated|frameStartedLoading|frameStoppedLoading|lifecycleEvent)|Inspector\.|Target\.(targetDestroyed|detachedFromTarget)|Runtime\.(exceptionThrown|executionContextsCleared))/.test(message.method)) {
        record("cdp-event", { method: message.method, sessionId: message.sessionId, params: message.params });
      } else if (message.method === "Network.requestWillBeSent") {
        record("http-request", {url: message.params.request.url.split("?")[0], type: message.params.type, requestId: message.params.requestId});
      } else if (message.method === "Network.loadingFailed") {
        record("http-failure", {requestId: message.params.requestId, error: message.params.errorText});
      } else if (message.method === "Network.responseReceived") {
        const response = message.params.response;
        record("http-response", { url: response.url.split("?")[0], status: response.status, type: message.params.type });
      }
    });
  }
  send(data) {
    const message = JSON.parse(data);
    const command = { method: message.method, expression: expressionLabel(message.params?.expression) };
    commands.get(this).set(message.id, command);
    record("cdp-command", { id: message.id, sessionId: message.sessionId, ...command,
      url: message.method === "Page.navigate" ? message.params.url : undefined,
      stack: new Error().stack.split("\n").slice(2, 7) });
    return super.send(data);
  }
};
let chromeSequence = 0;
const spawn = cp.spawn;
cp.spawn = function (command, args, options) {
  const chrome = command === process.env.ALNAWAA_TEST_CHROME;
  const app = args?.some(arg => /(^|\/)server\.js$/.test(arg));
  if (app && !options?.env?.DATABASE_URL) {
    options = {...options, env: {...options.env, NODE_OPTIONS: "--require=" + require("node:path").join(__dirname, "request-diagnostics.cjs")}};
  }
  if (chrome) args = [...args, "--log-net-log=" + require("node:path").join(process.env.TMPDIR, "chrome-network-" + process.pid + "-" + (++chromeSequence) + ".json")];
  if (chrome && options?.stdio === "ignore") options = { ...options, stdio: ["ignore", "ignore", "pipe"] };
  const child = spawn.call(this, command, args, options);
  if (chrome || app) {
    record("process-start", { child: child.pid, executable: chrome ? "chrome" : "application" });
    child.on("exit", (code, signal) => record("process-exit", { child: child.pid, code, signal }));
    child.on("error", error => record("process-error", { child: child.pid, code: error.code }));
    // Keep only known lifecycle messages. Environment values and application payloads stay private.
    child.stderr?.on("data", data => {
      for (const line of String(data).split("\n")) {
        if (/acceptance-confinement|request-diagnostic|crash|DevTools listening|ERROR|FATAL|listening on|Server running/i.test(line) && !/password|postgresql:|cookie|csrf/i.test(line)) {
          record("process-stderr", { child: child.pid, text: line.slice(0, 600) });
        }
      }
    });
  }
  return child;
};

"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

function percentile(sorted, fraction) {
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? null;
}

function summarize(input) {
  assert.ok(input && Array.isArray(input.stages), "Expected explicit measured stages");
  return input.stages.map(stage => {
    assert.ok(Number.isInteger(stage.concurrency) && stage.concurrency > 0);
    assert.ok(Number.isFinite(stage.durationSeconds) && stage.durationSeconds > 0);
    assert.ok(Array.isArray(stage.samples));
    assert.ok(typeof stage.module === "string" && /^[a-z0-9-]+$/.test(stage.module));
    for (const sample of stage.samples) {
      assert.ok(Number.isFinite(sample.ms) && sample.ms >= 0);
      assert.ok(Number.isInteger(sample.status) && sample.status >= 0 && sample.status <= 599);
      assert.equal(typeof sample.timeout, "boolean");
      assert.ok(sample.status >= 100 || sample.status === 0);
      assert.ok(!sample.timeout || sample.status === 0);
    }
    const times = stage.samples.map(sample => sample.ms).sort((a, b) => a - b);
    const count = times.length;
    const errors = stage.samples.filter(sample => sample.timeout || sample.status === 0 || sample.status >= 400).length;
    const timeouts = stage.samples.filter(sample => sample.timeout).length;
    return {
      module: stage.module, concurrency: stage.concurrency, requests: count,
      durationSeconds: stage.durationSeconds, rps: count / stage.durationSeconds,
      p50Ms: percentile(times, 0.5), p95Ms: percentile(times, 0.95), p99Ms: percentile(times, 0.99),
      errors, timeouts, errorRate: count ? errors / count : null, timeoutRate: count ? timeouts / count : null,
      status: count ? "MEASURED" : "BLOCKED",
    };
  });
}

if (require.main === module) {
  if (process.argv[2] === "--self-test") {
    const samples = Array.from({ length: 100 }, (_, i) => ({ ms: i + 1, status: 200, timeout: false }));
    samples[99] = { ms: 100, status: 0, timeout: true };
    const [result] = summarize({ stages: [{ module: "synthetic-self-test", concurrency: 5, durationSeconds: 10, samples }] });
    assert.deepEqual([result.rps, result.p50Ms, result.p95Ms, result.p99Ms, result.errors, result.timeouts],
      [10, 50, 95, 99, 1, 1]);
    assert.equal(summarize({ stages: [{ module: "empty", concurrency: 1, durationSeconds: 1, samples: [] }] })[0].p95Ms, null);
    assert.throws(() => summarize({ stages: [{ module: "invalid", concurrency: 1, durationSeconds: 0, samples }] }));
    console.log("Metrics summarizer self-test PASS");
  } else {
    assert.equal(process.argv.length, 3, "Supply a measured metrics JSON file");
    console.log(JSON.stringify(summarize(JSON.parse(fs.readFileSync(process.argv[2], "utf8"))), null, 2));
  }
}

module.exports = { summarize };

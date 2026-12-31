"use strict";
const fs = require('node:fs');
const path = require('node:path');
const { summarize } = require('./summarize.cjs');
const root = path.resolve(process.argv[2]);
const telemetry = JSON.parse(fs.readFileSync(path.join(root,'telemetry.json'),'utf8'));
const metrics = path.join(root,'metrics.json');
const stages = fs.existsSync(metrics) ? summarize(JSON.parse(fs.readFileSync(metrics,'utf8'))) : [];
console.log(JSON.stringify({
 elapsedSeconds: Math.round(telemetry.at(-1).at-telemetry[0].at),
 completedStages: stages.map(stage=>({stage:stage.module,requests:stage.requests,p95Ms:Number(stage.p95Ms.toFixed(2)),errors:stage.errors})),
 peakCPUPercentOneCore: Math.max(...telemetry.map(row=>row.cpuPercentOneCore)),
 peakRSSMiB: Math.round(Math.max(...telemetry.map(row=>row.rssKiB))/1024),
 peakConnections: Math.max(...telemetry.map(row=>row.database.connections)),
 lockWaitSamples: telemetry.filter(row=>row.database.locksWaiting>0).length,
 deadlocks: Math.max(...telemetry.map(row=>row.database.deadlocks)),
 cleanupComplete: fs.existsSync(path.join(root,'cleanup.json')),
}));

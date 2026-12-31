"use strict";
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {summarize}=require('./summarize.cjs');
const run=path.resolve(process.argv[2]);
const metrics=JSON.parse(fs.readFileSync(path.join(run,'metrics.json'),'utf8'));
const telemetry=JSON.parse(fs.readFileSync(path.join(run,'telemetry.json'),'utf8'));
const stages=summarize(metrics);
const end=telemetry.at(-1).at;
const mean=rows=>rows.length?rows.reduce((sum,row)=>sum+row.rssKiB,0)/rows.length:null;
const last=mean(telemetry.filter(row=>row.at>end-300));
const prior=mean(telemetry.filter(row=>row.at>end-600&&row.at<=end-300));
const cleanup=JSON.parse(fs.readFileSync(path.join(run,'cleanup.json'),'utf8'));
const recovery=JSON.parse(fs.readFileSync(path.join(run,'recovery.json'),'utf8'));
const integrity=JSON.parse(fs.readFileSync(path.join(run,'post-soak-integrity.json'),'utf8'));
assert.deepEqual(stages.map(stage=>stage.module),['mixed-1','mixed-5','mixed-10','mixed-25','mixed-50','mixed-soak','mixed-recovery']);
const summary={stages,telemetry:{samples:telemetry.length,seconds:end-telemetry[0].at,
 peakCPUPercentOneCore:Math.max(...telemetry.map(row=>row.cpuPercentOneCore)),
 peakRSSMiB:Math.max(...telemetry.map(row=>row.rssKiB))/1024,
 peakConnections:Math.max(...telemetry.map(row=>row.database.connections)),
 peakLockWaiters:Math.max(...telemetry.map(row=>row.database.locksWaiting)),
 deadlocks:Math.max(...telemetry.map(row=>row.database.deadlocks)),
 finalFiveMinuteRSSMiB:last/1024,priorFiveMinuteRSSMiB:prior/1024,
 plateauPass:last!==null&&prior!==null&&last<=prior*1.2},recovery,cleanup,integrity,
 pass:stages.every(stage=>stage.errors===0&&stage.timeouts===0&&stage.p95Ms<=500&&stage.p99Ms<=1000)
  &&last!==null&&prior!==null&&last<=prior*1.2&&recovery.pass===true&&integrity.status==='PASS'&&Object.values(cleanup).every(value=>value===true)};
fs.writeFileSync(path.join(run,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));

"use strict";
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calendarQuery, encodeCursor, readAccountingCalendar } = require('../lib/accounting-calendar');
test('UI01A calendar query is bounded, strict and rejects ambiguous filters', () => {
  assert.equal(calendarQuery(new URLSearchParams()).limit, 20);
  assert.equal(calendarQuery(new URLSearchParams('limit=50')).limit, 50);
  for (const query of ['limit=0','limit=51','limit=2.5','limit=01','limit=1&limit=2','unknown=x','fiscalYearId=','periodCursor=invalid','yearCursor=invalid']) {
    assert.throws(() => calendarQuery(new URLSearchParams(query)), { statusCode: 400 }, query);
  }
  const cursor = encodeCursor('periods', {id:'p',startDate:new Date('2026-01-01')},'y');
  assert.equal(calendarQuery(new URLSearchParams({ fiscalYearId:'y',periodCursor:cursor })).periodCursor.id,'p');
  assert.throws(() => calendarQuery(new URLSearchParams({ fiscalYearId:'other',periodCursor:cursor })), {statusCode:400});
  assert.throws(() => calendarQuery(new URLSearchParams({yearCursor:cursor})), {statusCode:400});
});
test('UI01A calendar uses a read-only repeatable snapshot, bounded projections and no audit-history query', async () => {
  const calls=[];
  const tx={
    $executeRawUnsafe:async sql => calls.push(sql),
    accountingSettings:{findUnique:async args => { calls.push(args);return null; }},
    accountingFiscalYear:{findMany:async args => { calls.push(args);return []; }},
    accountingPeriod:{findMany:async()=>{throw Error('No year means no period query');}},
  };
  const result=await readAccountingCalendar({$transaction:async(fn,options)=>{assert.equal(options.isolationLevel,'RepeatableRead');return fn(tx);}},new URLSearchParams('limit=2'));
  assert.equal(calls[0],'SET TRANSACTION READ ONLY');
  assert.equal(calls[2].take,3);
  assert.equal(result.status,'unconfigured');
  assert.deepEqual(result.periods.items,[]);
  assert.equal(result.selectedFiscalYear,null);
});

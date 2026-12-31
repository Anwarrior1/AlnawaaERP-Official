'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {accountMutationError,accountErrorCode}=require('../lib/ledger-account-errors');
const generic='Ledger account conflicts with an existing code, hierarchy, reference or immutable classification. Reload and verify the request.';
test('account diagnostics preserve status/message and distinguish explicit stale/not-found/validation errors',()=>{
 for(const [message,statusCode,code] of [['Ledger account changed; reload before editing',409,'ACCOUNT_REVISION_CONFLICT'],['Ledger account changed; reload before deleting',409,'ACCOUNT_REVISION_CONFLICT'],['Ledger account not found',404,'ACCOUNT_NOT_FOUND'],['A valid expectedRevision is required',400,'ACCOUNT_VALIDATION_FAILED']]){
  const e=accountMutationError(Object.assign(new Error(message),{statusCode}),'update');assert.equal(e.statusCode,statusCode);assert.equal(e.message,message);assert.equal(e.accountCode,code);
 }
});
test('diagnostics classify verified database metadata without interpreting hostile request echoes or unknown constraints',()=>{
 const duplicate=accountMutationError({code:'P2002',meta:{modelName:'LedgerAccount',target:['code']},message:'private code value'},'create');assert.equal(duplicate.accountCode,'ACCOUNT_CODE_DUPLICATE');assert.equal(duplicate.message,generic);assert.equal(duplicate.statusCode,409);
 for(const e of [{code:'P2002',meta:{modelName:'Other',target:['code']},message:'private'}, {code:'P2004',meta:{modelName:'LedgerAccount',database_error:'unrecognized constraint'},message:'Used ledger account classification and identity are immutable'}, {code:'P2004',message:'Invalid create invocation: name: "Ledger hierarchy cannot contain cycles"'}])assert.equal(accountMutationError(e,'update').accountCode,'ACCOUNT_WRITE_CONFLICT');
 assert.equal(accountMutationError({code:'P2034',message:'private concurrency details'},'delete').accountCode,'ACCOUNT_CONCURRENT_MODIFICATION');
 const message = 'ERROR: Expense/revenue constraint: Accounting source is busy; retry transaction safely';
 const sharedLock = accountMutationError({code:'P2010', message:'Private raw query envelope', meta:{code:'23514', message}}, 'update');
 assert.equal(sharedLock.accountCode, 'ACCOUNT_CONCURRENT_MODIFICATION');
 assert.equal(sharedLock.message, generic);
 assert.equal(accountMutationError({code:'P2010', message}, 'update').accountCode, 'ACCOUNT_WRITE_CONFLICT');
 assert.equal(accountMutationError({code:'P2010', message, meta:{code:'23514', message:'Other constraint'}}, 'update').accountCode, 'ACCOUNT_WRITE_CONFLICT');
 assert.equal(accountMutationError({code:'P2010', message, meta:{code:'23000', message}}, 'update').accountCode, 'ACCOUNT_WRITE_CONFLICT');
});
test('only explicit allowlisted application codes cross the account HTTP error boundary',()=>{
 assert.equal(accountErrorCode({accountCode:'ACCOUNT_REVISION_CONFLICT'}),'ACCOUNT_REVISION_CONFLICT');
 for(const e of [{code:'P2002'},{accountCode:'<script>private</script>'},{accountCode:'ACCOUNT_UNKNOWN_FUTURE'}])assert.equal(accountErrorCode(e),undefined);
 const unexpected=Error('Unexpected outage');assert.equal(accountMutationError(unexpected,'create'),unexpected);
});
test('terminal diagnostic parsing rejects echoed markers and preserves generic conflicts for changed driver formats',()=>{
 const envelope=(state,message,detail='None')=>`\nError occurred during query execution:\nConnectorError(ConnectorError { user_facing_error: None, kind: QueryError(PostgresError { code: "${state}", message: "${message}", severity: "ERROR", detail: ${detail}, column: None, hint: None }), transient: false })`;
 const used='Used ledger account classification and identity are immutable';
 const error=message=>({name:'PrismaClientUnknownRequestError',message});
 assert.equal(accountMutationError(error(envelope('23514',used)),'update').accountCode,'ACCOUNT_CLASSIFICATION_PROTECTED');
 assert.equal(accountMutationError(error(envelope('23001','update or delete violates RESTRICT', 'Some("private dependency detail")')),'delete').accountCode,'ACCOUNT_DELETE_BLOCKED');
 for(const message of [envelope('23514',used)+'\nActual unrecognized constraint', 'Invocation source: '+used+envelope('23514','Unrecognized constraint'), envelope('23514',used).replace('transient: false','transient: true')])assert.equal(accountMutationError(error(message),'update').accountCode,'ACCOUNT_WRITE_CONFLICT');
});

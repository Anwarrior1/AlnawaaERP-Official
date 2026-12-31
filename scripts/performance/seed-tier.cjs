'use strict';
const assert=require('node:assert/strict');
function tierPlan(name){assert.ok(['A','B'].includes(name));const sales=name==='A'?10000:100000;return {name,sales,lines:sales*5,suppliers:200,customers:1000,batches:2000,purchases:3000,purchasedUnits:3000000,soldUnits:sales*5,remainingUnits:3000000-sales*5,clientSales:sales/1000,clientGross:(sales/1000*5).toFixed(3),constructionConcurrency:1,protocol:{clients:[1,5,10,25,50],warmupSeconds:60,measuredSeconds:300,soakSeconds:1800,recoverySeconds:60}};}
function saleSource(i,postingDay){assert.ok(Number.isSafeInteger(i)&&i>=0);assert.ok(typeof postingDay==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(postingDay)&&new Date(postingDay+'T00:00:00Z').toISOString().slice(0,10)===postingDay);return {id:'tier-sale-'+i,customerId:'tier-client-'+(i%1000),day:postingDay,medicineIds:Array.from({length:5},(_,n)=>'tier-batch-'+((i*5+n)%2000))};}
async function runBatches(total,limit,work){assert.ok(Number.isSafeInteger(total)&&total>=0&&Number.isInteger(limit)&&limit>=1&&limit<=5);for(let base=0;base<total;base+=limit){const results=await Promise.allSettled(Array.from({length:Math.min(limit,total-base)},(_,n)=>work(base+n)));const failed=results.find(row=>row.status==='rejected');if(failed)throw failed.reason;}}
module.exports={tierPlan,saleSource,runBatches};
async function main(){
 const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module'),q=createRequire(process.cwd()+'/server.js');
 const {PrismaClient,Prisma}=q('@prisma/client'),prisma=new PrismaClient({log:[{emit:'event',level:'error'}]}),plan=tierPlan(process.argv[2]);
 const out=path.resolve(process.env.PERF_TIER_OUT);assert.ok(out.includes('/docs/performance/runs/'));
 let lastStep='identity',postingDay;
 prisma.$on('error',event=>fs.appendFileSync(path.join(out,'tier-'+plan.name+'-database-errors.log'),event.message+'\n'));
 const day=d=>new Date(d+'T00:00:00Z'),admin={id:'sample-admin',name:'Preview Admin'},maker={id:'sample-accountant',name:'Preview Accountant'};
 const {writeLedgerAccount:accountWrite}=q('./lib/ledger-accounts'),{writeInventoryAccounting:inventory}=q('./lib/inventory-accounting-write'),{writePurchaseAccounting:purchase}=q('./lib/purchase-accounting-write'),{writePayable:payable}=q('./lib/payables-write'),{writeSalesAccounting:sales}=q('./lib/sales-accounting-write');
 const began=Date.now();let completed=0;
 const progress=phase=>{const row={tier:plan.name,phase,completed,elapsedSeconds:(Date.now()-began)/1000,rssMiB:process.memoryUsage().rss/1024**2};fs.writeFileSync(path.join(out,'tier-'+plan.name+'-progress.json'),JSON.stringify(row)+'\n');assert.ok(row.rssMiB<4096,'Synthetic generator memory safety stop');};
 async function complete(writer,input,kind){lastStep='create '+writer.name+' '+(kind??input.kind);let row=(await writer(prisma,'create',input,maker,undefined,undefined,kind)).body.workflow;lastStep='approve '+writer.name+' '+row.id;row=(await writer(prisma,'approve',{expectedRevision:row.revision,reason:'Independent synthetic performance approval'},admin,undefined,row.id)).body.workflow;lastStep='post '+writer.name+' '+row.id;row=(await writer(prisma,'post',{expectedRevision:row.revision},maker,undefined,row.id)).body.workflow;assert.equal(row.status,'posted');return row;}
 const stock=(kind,input)=>complete(inventory,{kind,postingDate:postingDay,evidenceReason:'Synthetic source quantities and recorded cost independently specified',...input});
 try{
  const [id]=await prisma.$queryRaw`SELECT current_database() db,current_user role,current_schema() schema,(pg_control_system()).system_identifier::text system_id`;
  assert.deepEqual(id,{db:process.env.PREVIEW_DB,role:process.env.PREVIEW_OWNER,schema:process.env.PREVIEW_SCHEMA,system_id:process.env.PREVIEW_SYSID});
  const [clock]=await prisma.$queryRaw`SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date::text AS day`;postingDay=plan.name==='B'?JSON.parse(fs.readFileSync(path.join(out,'tier-A-seed.json'))).plan.postingDay:clock.day;assert.ok(clock.day>=postingDay);assert.match(postingDay,/^2026-/);plan.postingDay=postingDay;
  assert.equal((await prisma.user.findUnique({where:{id:admin.id}})).role,'Admin');assert.equal((await prisma.user.findUnique({where:{id:maker.id}})).role,'Accountant');
  if(plan.name==='A'){
   assert.equal(await prisma.sale.count({where:{id:{startsWith:'tier-sale-'}}}),0);
   const acct=async(code,type)=>(await accountWrite(prisma,'create',{code,name:code,type,reason:'Isolated authentic synthetic tier chart'},admin)).body.account.id;
   const cfg={method:'recorded-transaction-cost',effectiveDate:postingDay,reason:'Explicit synthetic cost policy, actual unit cost 1.000'};
   for(const [key,type] of [['inventoryAccountId','asset'],['cogsAccountId','expense'],['writeoffAccountId','expense'],['adjustmentAccountId','expense'],['varianceAccountId','expense'],['openingAccountId','equity']])cfg[key]=await acct('TIER-'+key,type);
   lastStep='configure inventory';await inventory(prisma,'configure',cfg,admin);
   const pc={acquisitionTreatment:'inventory-clearing',acquisitionAccountId:await acct('TIER-ACQUISITION','asset'),discountAccountId:await acct('TIER-P-DISCOUNT','asset'),returnsAccountId:await acct('TIER-P-RETURNS','asset'),payableAccountId:await acct('TIER-AP','liability'),reason:'Synthetic AC09 inventory clearing'};
   lastStep='configure payable/purchase';await payable(prisma,'configure',{accountId:pc.payableAccountId,reason:pc.reason},admin);await purchase(prisma,'configure',pc,admin);
   await prisma.supplier.createMany({data:Array.from({length:200},(_,i)=>({id:'tier-supplier-'+i,name:'Synthetic supplier '+i,phone:'0000',createdAt:day(postingDay)}))});
   await prisma.customer.createMany({data:Array.from({length:1000},(_,i)=>({id:'tier-client-'+i,name:'Synthetic clinic '+i,phone:'0000',createdAt:day(postingDay)}))});
   await prisma.medicine.createMany({data:Array.from({length:2000},(_,i)=>({id:'tier-batch-'+i,name:'Synthetic product '+i,sku:'TIER-'+i,batch:'TIER-'+i,category:'Synthetic category '+i%20,supplierId:'tier-supplier-'+i%200,stock:0,cost:'1.000',price:'1.000',expiry:day('2028-12-31'),createdAt:day(postingDay)}))});
   await runBatches(process.env.PERF_TIER_DIAGNOSE==='true'?1:2000,plan.constructionConcurrency,async i=>{await stock('opening',{medicineId:'tier-batch-'+i,amount:'0.000'});completed++;if(i%100===0)progress('zero-openings');});if(process.env.PERF_TIER_DIAGNOSE==='true'){fs.writeFileSync(path.join(out,'seed-diagnosis.json'),JSON.stringify({diagnosticOnly:true,firstOpeningCompleted:true,lastStep})+'\n');return;}
   await runBatches(3000,plan.constructionConcurrency,async i=>{
    const mid='tier-batch-'+i%2000,pid='tier-purchase-'+i;
    await prisma.$transaction(async tx=>{await tx.medicine.update({where:{id:mid},data:{stock:{increment:1000}}});await tx.purchase.create({data:{id:pid,invoiceNumber:'TIER-P-'+i,date:day(postingDay),supplierId:'tier-supplier-'+i%200,medicineId:mid,quantity:1000,unitCost:'1.000',total:'1000.000',paidAmount:'0',remainingBalance:'1000.000',paymentStatus:'Unpaid',createdAt:day(postingDay)}});});
    await complete(purchase,{purchaseId:pid,mode:'credit',recognitionDate:postingDay,dueDate:postingDay,description:'Authentic synthetic acquisition'},'invoice');await stock('receipt',{purchaseId:pid});completed++;if(i%100===0)progress('purchases-and-receipts');
   });
  }else{const a=JSON.parse(fs.readFileSync(path.join(out,'tier-A-seed.json'),'utf8'));assert.equal(a.pass,true);assert.equal(await prisma.sale.count({where:{id:{startsWith:'tier-sale-'}}}),10000);}
  const first=plan.name==='A'?0:10000;await runBatches(plan.sales-first,plan.constructionConcurrency,async offset=>{const i=first+offset;
   const src=saleSource(i,postingDay);
   await prisma.$transaction(async tx=>{
    await tx.sale.create({data:{id:src.id,invoiceNumber:'TIER-S-'+i,date:day(src.day),dueDate:day(postingDay),customerId:src.customerId,total:'5.000',totalPaid:'0',remainingBalance:'5.000',paymentStatus:'Unpaid',deliveryStatus:'Ready',createdAt:day(src.day)}});
    for(const [n,mid]of src.medicineIds.entries()){const med=await tx.medicine.findUnique({where:{id:mid}});assert.ok(med.stock>=1);await tx.medicine.update({where:{id:mid},data:{stock:{decrement:1}}});await tx.saleItem.create({data:{id:src.id+'-'+n,saleId:src.id,lineNo:n+1,kind:'NORMAL',medicineId:mid,name:med.name,sku:med.sku,batch:med.batch,expiry:med.expiry,quantity:1,unitCost:'1.000',unitPrice:'1.000',lineTotal:'1.000'}});}
   });
   await complete(sales,{saleId:src.id,mode:'credit',recognitionDate:src.day,description:'Authentic synthetic finalized sale'},'invoice');await stock('issue',{saleId:src.id,postingDate:src.day});completed++;if(i%100===0)progress('sales-and-cost-issues');
  });
  const [facts]=await prisma.$queryRaw`SELECT (SELECT count(*)::int FROM "Sale" WHERE id LIKE 'tier-sale-%') sales,(SELECT count(*)::int FROM "SaleItem" WHERE "saleId" LIKE 'tier-sale-%') lines,(SELECT sum(stock)::int FROM "Medicine" WHERE id LIKE 'tier-batch-%') stock,(SELECT coalesce(sum(l.debit-l.credit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" WHERE j.status='posted') difference,(SELECT coalesce(sum(l.debit-l.credit),0)::text FROM "JournalLine" l JOIN "JournalEntry" j ON j.id=l."journalEntryId" JOIN "InventoryAccountingSettings" s ON l."accountId"=s."inventoryAccountId" WHERE j.status='posted') AS "inventoryValue",(SELECT coalesce(sum(value),0)::text FROM "InventoryMovement") AS "movementValue"`;
  assert.equal(facts.sales,plan.sales);assert.equal(facts.lines,plan.lines);assert.equal(facts.stock,plan.remainingUnits);assert.equal(new Prisma.Decimal(facts.difference).toFixed(3),'0.000');assert.equal(new Prisma.Decimal(facts.inventoryValue).toFixed(3),plan.remainingUnits.toFixed(3));assert.equal(new Prisma.Decimal(facts.movementValue).toFixed(3),plan.remainingUnits.toFixed(3));
  await prisma.$executeRawUnsafe('ANALYZE');
  fs.writeFileSync(path.join(out,'tier-'+plan.name+'-seed.json'),JSON.stringify({pass:true,plan,facts,seconds:(Date.now()-began)/1000,sourceContract:'Operational source transactions follow unchanged AC10 fixtures; financial/valuation posting uses AC08/09/10 create, independent approve and post. No direct journal insertion; no historical attribution invented.'},null,2)+'\n');progress('complete');console.log('TIER_SEED',plan.name,'PASS');
 }catch(error){fs.writeFileSync(path.join(out,'tier-'+plan.name+'-seed-error.json'),JSON.stringify({lastStep,error:error.message,code:error.code??null,completed},null,2)+'\n');throw error;}finally{await prisma.$disconnect();}
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});

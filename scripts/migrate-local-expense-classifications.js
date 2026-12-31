"use strict";
// Deliberately restricted to the approved disposable review cluster, never DATABASE_URL.
const fs = require("node:fs"), path = require("node:path"), { spawnSync } = require("node:child_process");
const { approved, approvedClassification } = require("../lib/expense-classification");
const quote = text => "'" + String(text).replaceAll("'", "''") + "'";
const root = path.resolve(__dirname, "..");
const metadataPath = "/private/tmp/alnawaa-queue-smoke-evidence-kbs__831/running-review.json";
function connection() {
  const m = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
  if (m.db !== "alnawaa_historical_backfill_review" || m.postgresSocket !== "/private/tmp/aln-queue-1cecgk8a/s"
    || m.postgresData !== "/private/tmp/aln-queue-1cecgk8a/m/pg") throw Error("Unapproved local target");
  return m;
}
function sql(text) {
  const m = connection();
  const result = spawnSync("/opt/homebrew/opt/postgresql@18/bin/psql", ["-X", "-w", "-At", "-h", m.postgresSocket,
    "-p", "55485", "-U", "review_supervisor", "-d", m.db, "-v", "ON_ERROR_STOP=1"],
  { input: text, encoding: "utf8", env: { ...process.env, PGOPTIONS: "-c statement_timeout=20000 -c lock_timeout=3000" } });
  if (result.status !== 0) throw Error("Local classification transaction failed (rolled back): " + result.stderr.trim());
  return result.stdout.split("\n").filter(line => line.startsWith("{")).map(line => JSON.parse(line));
}
const identity = `DO $$ BEGIN
 IF current_database()<>'alnawaa_historical_backfill_review' OR inet_server_addr() IS NOT NULL
 OR current_setting('data_directory')<>'/private/tmp/aln-queue-1cecgk8a/m/pg'
 OR current_setting('listen_addresses')<>'' THEN RAISE EXCEPTION 'Wrong local target'; END IF;
END $$;`;
const fingerprint = `encode(sha256(convert_to(jsonb_build_object('row',to_jsonb(e),'movement',
 (SELECT to_jsonb(a) FROM "AccountTransaction" a WHERE a.id=e."accountTransactionId"),'payroll',
 (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.id),'[]'::jsonb) FROM "SalaryPayment" s WHERE s."expenseId"=e.id),
 'voided',EXISTS(SELECT 1 FROM "FinancialVoid" v WHERE v."entityType"='expense' AND v."entityId"=e.id))::text,'UTF8')),'hex')`;
const protectedTables = ["Expense", "SalaryPayment", "AccountTransaction", "BankAccount", "FinancialVoid", "AuditLog",
  "JournalEntry", "JournalLine", "JournalSourceClaim", "SalesAnalyticsPosting", "FixedAsset", "CompanySettings"];
const preservation = label => protectedTables.map(table => `INSERT INTO ${label} SELECT ${quote(table)},
 encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb)::text,'UTF8')),'hex') FROM "${table}" t;`).join("\n");
function prepare() {
  const [result] = sql(`BEGIN READ ONLY; ${identity}
 SELECT json_build_object('version',1,'database',current_database(),'rows',coalesce(json_agg(json_build_object(
 'id',e.id,'document',e."expenseNumber",'date',e.date,'amount',e.amount::text,'hash',${fingerprint}) ORDER BY e."expenseNumber"),'[]'::json))
 FROM "Expense" e WHERE NOT EXISTS(SELECT 1 FROM "FinancialVoid" v WHERE v."entityType"='expense' AND v."entityId"=e.id);
 ROLLBACK;`);
  const expected = Object.values(approved).flat().sort();
  if (JSON.stringify(result.rows.map(r => r.document).sort()) !== JSON.stringify(expected)) throw Error("Expense roster changed; review required");
  for (const row of result.rows) Object.assign(row, approvedClassification(row.document));
  return result;
}
function apply(plan, { failAfter = 0 } = {}) {
  if (plan.version !== 1 || plan.database !== "alnawaa_historical_backfill_review" || plan.rows.length !== 25) throw Error("Invalid pinned plan");
  if (JSON.stringify(plan.rows.map(r => r.document).sort()) !== JSON.stringify(Object.values(approved).flat().sort())) throw Error("Changed plan roster");
  for (const row of plan.rows) {
    for (const [key,value] of Object.entries(approvedClassification(row.document))) if(row[key] !== value) throw Error("Changed approved classification");
    if (!/^[a-f0-9]{64}$/.test(row.hash)) throw Error("Invalid fingerprint");
  }
  const ddl = fs.readFileSync(path.join(root, "prisma/migrations/20261231010000_expense_classification/migration.sql"), "utf8");
  const writes = plan.rows.map((row,index) => {
    const value = row.expense_type === null ? "NULL" : quote(row.expense_type);
    const category = row.category === null ? "NULL" : quote(row.category);
    return `DO $$ DECLARE h TEXT; c "ExpenseClassification"; BEGIN
 SELECT ${fingerprint} INTO h FROM "Expense" e WHERE e.id=${quote(row.id)} AND e."expenseNumber"=${quote(row.document)};
 IF h IS DISTINCT FROM ${quote(row.hash)} THEN RAISE EXCEPTION 'Source fingerprint changed: ${row.document}'; END IF;
 SELECT * INTO c FROM "ExpenseClassification" WHERE "expenseId"=${quote(row.id)};
 IF FOUND THEN
  IF c.expense_type IS DISTINCT FROM ${value} OR c.route<>${quote(row.route)} OR c.category IS DISTINCT FROM ${category}
    OR c."sourceHash"<>h THEN RAISE EXCEPTION 'Classification conflict: ${row.document}'; END IF;
 ELSE
  INSERT INTO "ExpenseClassification" VALUES (${quote(row.id)},${value},${quote(row.route)},${category},h,'Owner-approved expense redesign classification v1');
  INSERT INTO "ExpenseClassificationEvent" (id,"expenseId",snapshot,reason,"actorName") VALUES
   (${quote("expense-classification-v1:"+row.id)},${quote(row.id)},${quote(JSON.stringify(row))}::jsonb,'Owner-approved classification; no source or accounting mutation','Owner instruction via local migration');
 END IF;
 END $$;` + (failAfter === index+1 ? "DO $$ BEGIN RAISE EXCEPTION 'Injected rollback verification'; END $$;" : "");
  }).join("\n");
  return sql(`BEGIN ISOLATION LEVEL SERIALIZABLE; ${identity}
 LOCK TABLE ${protectedTables.map(t=>'"'+t+'"').join(",")} IN SHARE MODE;
 CREATE TEMP TABLE protected_before(name TEXT PRIMARY KEY,hash TEXT);
 CREATE TEMP TABLE protected_after(LIKE protected_before INCLUDING ALL);
 ${preservation("protected_before")}
 SET LOCAL ROLE alnawaa_user;
 ${ddl}
 ${writes}
 RESET ROLE;
 ${preservation("protected_after")}
 DO $$ BEGIN IF EXISTS(SELECT * FROM protected_before EXCEPT SELECT * FROM protected_after)
 THEN RAISE EXCEPTION 'Protected source or accounting data changed'; END IF; END $$;
 SELECT json_build_object('classified',(SELECT count(*) FROM "ExpenseClassification"),'events',(SELECT count(*) FROM "ExpenseClassificationEvent"),
 'journalEntries',(SELECT count(*) FROM "JournalEntry"),'sourcePreserved',true,'result','PASS');
 COMMIT;`);
}
if (require.main === module) {
  try {
    const [action, filename] = process.argv.slice(2);
    if (!filename || !path.isAbsolute(filename) || !["--prepare","--apply"].includes(action)) throw Error("Use --prepare|--apply <private absolute plan path>");
    if (action === "--prepare") {
      fs.writeFileSync(filename, JSON.stringify(prepare(),null,2)+"\n", { mode: 0o600, flag: "wx" });
      console.log("Prepared 25 pinned local classifications; no database writes");
    } else console.log(JSON.stringify(apply(JSON.parse(fs.readFileSync(filename,"utf8")))));
  } catch(error) { console.error(error.message); process.exitCode=1; }
}
module.exports = { prepare, apply };

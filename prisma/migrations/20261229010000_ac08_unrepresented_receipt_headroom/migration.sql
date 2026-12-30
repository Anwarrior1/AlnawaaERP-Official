BEGIN;

-- Preserve current/future AR headroom while reserving unrepresented legacy receipts.
CREATE OR REPLACE FUNCTION accounting_sales_invoice_headroom(invoice_id TEXT, credit_date DATE) RETURNS NUMERIC LANGUAGE plpgsql AS $$
DECLARE doc "ReceivableDocument"; cut DATE; used NUMERIC; headroom NUMERIC;
BEGIN
 SELECT * INTO doc FROM "ReceivableDocument" WHERE id=invoice_id; headroom:=doc.amount;
 FOR cut IN SELECT credit_date UNION SELECT date FROM "ReceivableAllocationFact" WHERE "debitId"=doc.id AND date>=credit_date
  UNION SELECT date FROM "ReceivableDocument" WHERE "sourceType"='customer-payment' AND "invoiceSourceId"=doc."sourceId" AND date>=credit_date
  UNION SELECT p.date FROM "CustomerPayment" p WHERE p."saleId"=doc."sourceId" AND p."customerId"=doc."customerId" AND p.date>=credit_date
   AND NOT EXISTS (SELECT 1 FROM "ReceivableDocument" represented WHERE represented."sourceType"='customer-payment' AND represented."sourceId"=p.id)
 LOOP
  IF EXISTS (SELECT 1 FROM "JournalEntry" WHERE "originalJournalId"=doc."journalEntryId" AND status='posted' AND "postingDate"<=cut) THEN CONTINUE; END IF;
  SELECT coalesce(sum(a.amount),0) INTO used FROM "ReceivableAllocationFact" a JOIN "ReceivableDocument" c ON c.id=a."creditId" WHERE a."debitId"=doc.id AND a.date<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=c."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  SELECT used+coalesce(sum(p.amount),0) INTO used FROM "ReceivableDocument" p WHERE p."sourceType"='customer-payment' AND p."invoiceSourceId"=doc."sourceId" AND p."customerId"=doc."customerId" AND p.date<=cut
   AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."originalJournalId"=p."journalEntryId" AND r.status='posted' AND r."postingDate"<=cut);
  -- Reserve operational receipts only until represented in AR. Any AR document,
  -- including a reversed one, keeps the existing AR reversal semantics authoritative.
  SELECT used+coalesce(sum(p.amount),0) INTO used FROM "CustomerPayment" p WHERE p."saleId"=doc."sourceId" AND p."customerId"=doc."customerId" AND p.date<=cut
   AND NOT EXISTS (SELECT 1 FROM "ReceivableDocument" represented WHERE represented."sourceType"='customer-payment' AND represented."sourceId"=p.id);
  headroom:=least(headroom,doc.amount-used);
 END LOOP;
 RETURN greatest(headroom,0);
END $$;

COMMIT;

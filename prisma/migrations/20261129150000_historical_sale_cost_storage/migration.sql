BEGIN;

ALTER TABLE "SaleItem" ALTER COLUMN "unitCost" DROP NOT NULL;

CREATE FUNCTION historical_nullable_cost_owner() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."unitCost" IS NULL AND (TG_OP <> 'INSERT' OR current_user <> pg_get_userbyid(
      (SELECT relowner FROM pg_class WHERE oid = TG_RELID))) THEN
    RAISE EXCEPTION 'Unknown sale cost requires an authorized historical import' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION historical_nullable_cost_evidence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW."unitCost" IS NULL AND NOT EXISTS (
    SELECT 1 FROM "HistoricalInvoiceEvidence" WHERE "sourceType" = 'sale-item'
      AND "sourceId" = NEW.id AND "fieldPath" = 'unitCost'
      AND "revision" = 1 AND status IN ('missing', 'invalid', 'unverified-legacy-fallback')
      AND "effectiveValue" IS NULL
  ) THEN
    RAISE EXCEPTION 'Unknown sale cost requires durable historical evidence' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER a_historical_nullable_cost_owner BEFORE INSERT OR UPDATE ON "SaleItem"
  FOR EACH ROW EXECUTE FUNCTION historical_nullable_cost_owner();
CREATE CONSTRAINT TRIGGER historical_nullable_cost_evidence AFTER INSERT ON "SaleItem"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION historical_nullable_cost_evidence();

DO $$ BEGIN
  EXECUTE format('ALTER FUNCTION historical_nullable_cost_owner() SET search_path TO pg_catalog, %I, pg_temp', current_schema());
  EXECUTE format('ALTER FUNCTION historical_nullable_cost_evidence() SET search_path TO pg_catalog, %I, pg_temp', current_schema());
END $$;
REVOKE EXECUTE ON FUNCTION historical_nullable_cost_owner(), historical_nullable_cost_evidence() FROM PUBLIC;

CREATE OR REPLACE FUNCTION accounting_sales_invoice_source(sale_id TEXT, include_cash BOOLEAN DEFAULT false) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE sale "Sale"; customer_name TEXT; lines JSONB; result JSONB; line_total NUMERIC; line_count INTEGER;
BEGIN
 SELECT * INTO sale FROM "Sale" WHERE id=sale_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF sale.total<=0 OR sale.total='NaN'::numeric THEN RAISE EXCEPTION 'Invalid sales source face value' USING ERRCODE='23514'; END IF;
 SELECT name INTO customer_name FROM "Customer" WHERE id=sale."customerId";
 SELECT count(*),coalesce(sum(CASE WHEN kind='NORMAL' THEN "lineTotal" ELSE 0 END),0) INTO line_count,line_total FROM "SaleItem" WHERE "saleId"=sale.id;
 IF (line_count>0 AND line_total<>sale.total) OR EXISTS (SELECT 1 FROM "SaleItem" WHERE "saleId"=sale.id AND ("unitCost" IS NULL OR quantity<=0 OR "unitCost"<0 OR "unitPrice"<0 OR "lineTotal"<0 OR "unitCost"='NaN'::numeric OR "unitPrice"='NaN'::numeric OR "lineTotal"='NaN'::numeric OR (kind='BONUS' AND "lineTotal"<>0))) THEN RAISE EXCEPTION 'Ambiguous historical sales lines require review; do not infer discounts or costs' USING ERRCODE='23514'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'lineNumber',"lineNo",'medicineId',"medicineId",'name',name,'quantity',quantity,'unitPrice',"unitPrice"::text,'unitCost',"unitCost"::text,'lineTotal',"lineTotal"::text) ORDER BY kind,"lineNo",id),'[]'::jsonb) INTO lines FROM "SaleItem" WHERE "saleId"=sale.id;
 result:=jsonb_build_object('saleId',sale.id,'invoiceNumber',sale."invoiceNumber",'date',sale.date,'dueDate',sale."dueDate",'customerId',sale."customerId",'customerName',customer_name,'total',sale.total::text,'items',lines);
 IF include_cash THEN
  result:=result||jsonb_build_object('cashSource',jsonb_build_object('cachedPaid',sale."totalPaid"::text,'cachedRemaining',sale."remainingBalance"::text,'payments',
   (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'reference',"receiptNumber",'date',date,'amount',amount::text,'bankAccountId',"bankAccountId",'customerId',"customerId") ORDER BY id),'[]'::jsonb) FROM "CustomerPayment" WHERE "saleId"=sale.id)));
 END IF;
 RETURN result;
END $$;
COMMIT;

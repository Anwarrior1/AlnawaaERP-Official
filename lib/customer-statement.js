"use strict";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function calculateCustomerStatement({ customer, sales = [], payments = [], from = "", to = "", generatedAt = new Date() }) {
  if (!customer?.id) throw statementError("Customer not found", 404);
  const period = validateStatementPeriod(from, to);
  const customerSales = sales.filter((sale) => sale.customerId === customer.id);
  const saleIds = new Set(customerSales.map((sale) => sale.id));
  const customerPayments = payments.filter((payment) => payment.customerId === customer.id && saleIds.has(payment.saleId));

  const movements = [
    ...customerSales.map((sale) => ({
      date: sale.date,
      description: "فاتورة مبيعات",
      reference: sale.invoiceNumber || sale.id,
      debitMinor: toMinor(sale.total),
      creditMinor: 0n,
      sourceType: "sale",
      sourceId: sale.id,
      createdAt: sale.createdAt || "",
      order: 0,
    })),
    ...customerPayments.map((payment) => ({
      date: payment.date,
      description: payment.notes ? `دفعة من العميل - ${payment.notes}` : "دفعة من العميل",
      reference: payment.receiptNumber || payment.invoiceNumber || payment.id,
      debitMinor: 0n,
      creditMinor: toMinor(payment.amount),
      sourceType: "customer-payment",
      sourceId: payment.id,
      sourceSaleId: payment.saleId,
      createdAt: payment.createdAt || "",
      order: 1,
    })),
  ].filter((movement) => isValidDate(movement.date))
    .sort(compareMovements);

  let openingMinor = 0n;
  if (period.from) {
    for (const movement of movements) {
      if (movement.date >= period.from) break;
      openingMinor += movement.debitMinor - movement.creditMinor;
    }
  }

  const selected = movements.filter((movement) => (
    (!period.from || movement.date >= period.from) && (!period.to || movement.date <= period.to)
  ));
  let runningMinor = openingMinor;
  let totalDebitMinor = 0n;
  let totalCreditMinor = 0n;
  const transactions = selected.map((movement) => {
    totalDebitMinor += movement.debitMinor;
    totalCreditMinor += movement.creditMinor;
    runningMinor += movement.debitMinor - movement.creditMinor;
    return {
      date: movement.date,
      description: movement.description,
      reference: movement.reference,
      debit: fromMinor(movement.debitMinor),
      credit: fromMinor(movement.creditMinor),
      runningBalance: fromMinor(runningMinor),
      sourceType: movement.sourceType,
      sourceId: movement.sourceId,
      ...(movement.sourceSaleId ? { sourceSaleId: movement.sourceSaleId } : {}),
    };
  });

  return {
    customer: {
      id: customer.id,
      name: String(customer.name || ""),
      phone: String(customer.phone || ""),
    },
    period: {
      mode: period.from ? "custom" : "all-time",
      from: period.from,
      to: period.to,
      label: period.from ? `${period.from} إلى ${period.to}` : "كل الفترات",
    },
    generatedAt: normalizeGeneratedAt(generatedAt),
    openingBalance: fromMinor(openingMinor),
    transactions,
    totals: {
      debit: fromMinor(totalDebitMinor),
      credit: fromMinor(totalCreditMinor),
      closingBalance: fromMinor(runningMinor),
      invoiced: fromMinor(totalDebitMinor),
      paid: fromMinor(totalCreditMinor),
    },
  };
}

function validateStatementPeriod(from = "", to = "") {
  const normalizedFrom = String(from || "").trim();
  const normalizedTo = String(to || "").trim();
  if (!normalizedFrom && !normalizedTo) return { from: "", to: "" };
  if (!normalizedFrom || !normalizedTo) throw statementError("Both From and To dates are required", 400);
  if (!isValidDate(normalizedFrom) || !isValidDate(normalizedTo)) {
    throw statementError("Statement dates must be valid YYYY-MM-DD dates", 400);
  }
  if (normalizedFrom > normalizedTo) throw statementError("From date cannot be after To date", 400);
  return { from: normalizedFrom, to: normalizedTo };
}

function compareMovements(a, b) {
  return a.date.localeCompare(b.date)
    || a.order - b.order
    || a.createdAt.localeCompare(b.createdAt)
    || a.sourceId.localeCompare(b.sourceId);
}

function isValidDate(value) {
  if (!DATE_PATTERN.test(String(value || ""))) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function toMinor(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) throw statementError("Invalid monetary value in customer history", 500);
  return BigInt(Math.round(number * 1000));
}

function fromMinor(value) {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / 1000n;
  const fraction = String(absolute % 1000n).padStart(3, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function normalizeGeneratedAt(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function statementError(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

module.exports = { calculateCustomerStatement, validateStatementPeriod };

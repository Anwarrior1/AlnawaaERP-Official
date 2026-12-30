"use strict";
const { moneyUnits } = require("./journal-entries");
const { decimalUnits, formatUnits } = require("./accounting-reports");
const { fail } = require("./cash-bank");
const { inventoryLines: taxCurrencyLines } = require("./inventory-accounting");
function precision(value) { if (!Number.isInteger(value) || value < 0 || value > 6) throw fail("Currency precision must be 0–6"); return value; }
function units(value, scale) {
  if (typeof value !== "string" || !/^\d{1,12}(\.\d+)?$/.test(value)) throw fail("Exact nonnegative decimal string required");
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > scale) throw fail("Amount exceeds configured precision");
  return BigInt(whole) * 10n ** BigInt(scale) + BigInt(fraction.padEnd(scale, "0") || "0");
}
function decimal(value, scale) { return scale ? `${value / 10n ** BigInt(scale)}.${String(value % 10n ** BigInt(scale)).padStart(scale, "0")}` : String(value); }
/**
 * Callers supply a nonnegative numerator and a positive denominator.
 * @param {bigint} numerator
 * @param {bigint} denominator
 * @returns {bigint}
 */
function rounded(numerator, denominator) { return (numerator + denominator / 2n) / denominator; }
function rateUnits(value) { const result = units(value, 12); if (result <= 0n) throw fail("Positive explicit exchange rate required"); return result; }
function convert(amount, scale, rate) {
  const result = formatUnits(rounded(units(amount, precision(scale)) * rateUnits(rate) * 1000n, 10n ** BigInt(scale) * 1000000000000n));
  moneyUnits(result); return result;
}
function ppm(value) { if (!Number.isInteger(value) || value < 0 || value > 1000000) throw fail("Use integer parts per million between 0 and 1000000"); return value; }
function taxQuote({ amount, precision: scale, rate, ratePpm, mode, recoverablePpm }) {
  precision(scale); ppm(ratePpm); ppm(recoverablePpm); rateUnits(rate);
  const value = units(amount, scale); if (value <= 0n || !["inclusive", "exclusive"].includes(mode)) throw fail("Positive amount and explicit inclusive/exclusive tax treatment required");
  const tax = mode === "inclusive" ? rounded(value * BigInt(ratePpm), 1000000n + BigInt(ratePpm)) : rounded(value * BigInt(ratePpm), 1000000n);
  const net = mode === "inclusive" ? value - tax : value, gross = net + tax;
  const foreignNet = decimal(net, scale), foreignTax = decimal(tax, scale), foreignGross = decimal(gross, scale);
  units(foreignGross, scale);
  const baseGross = moneyUnits(convert(foreignGross, scale, rate)), baseTax = moneyUnits(convert(foreignTax, scale, rate));
  const recoverable = rounded(baseTax * BigInt(recoverablePpm), 1000000n);
  return { precision: scale, rate: decimal(rateUnits(rate), 12), ratePpm, recoverablePpm, foreignNet, foreignTax, foreignGross, baseNet: formatUnits(baseGross - baseTax), baseTax: formatUnits(baseTax), baseGross: formatUnits(baseGross), recoverableTax: formatUnits(recoverable), nonrecoverableTax: formatUnits(baseTax - recoverable), roundingResidual: formatUnits(baseGross - baseTax - moneyUnits(convert(foreignNet, scale, rate))) };
}
function returnQuote(original, amount, used = []) {
  const scale = precision(original.precision), gross = units(amount, scale), total = units(original.foreignGross, scale), usedGross = used.reduce((n, row) => n + units(row.foreignGross, scale), 0n);
  if (gross <= 0n || usedGross + gross > total) throw fail("Returns exceed original foreign gross");
  const sum = (key, base) => used.reduce((n,row)=>n+(base?moneyUnits(row[key]):units(row[key],scale)),0n);
  const cumulativeForeign = usedGross + gross;
  const foreignTaxUnits = units(original.foreignTax,scale)*cumulativeForeign/total-sum("foreignTax",false);
  const baseGrossUnits = moneyUnits(original.baseGross)*cumulativeForeign/total-sum("baseGross",true);
  const grossSoFar = sum("baseGross",true)+baseGrossUnits, originalGross = moneyUnits(original.baseGross), originalTax = moneyUnits(original.baseTax);
  const baseTaxUnits = (originalGross ? originalTax*grossSoFar/originalGross : 0n)-sum("baseTax",true);
  const taxSoFar = sum("baseTax",true)+baseTaxUnits;
  const recoverableUnits = (originalTax ? moneyUnits(original.recoverableTax)*taxSoFar/originalTax : 0n)-sum("recoverableTax",true);
  if(foreignTaxUnits<0n||foreignTaxUnits>gross||baseGrossUnits<0n||baseTaxUnits<0n||baseTaxUnits>baseGrossUnits||recoverableUnits<0n||recoverableUnits>baseTaxUnits)throw fail("Return history requires reversing dependent returns first");
  const foreignTax=decimal(foreignTaxUnits,scale),baseGross=formatUnits(baseGrossUnits),baseTax=formatUnits(baseTaxUnits),recoverableTax=formatUnits(recoverableUnits);
  const foreignNet = decimal(gross - units(foreignTax, scale), scale), baseNet = formatUnits(moneyUnits(baseGross) - moneyUnits(baseTax));
  return { ...original, foreignGross: decimal(gross, scale), foreignTax, foreignNet, baseGross, baseTax, baseNet, recoverableTax, nonrecoverableTax: formatUnits(moneyUnits(baseTax) - moneyUnits(recoverableTax)), roundingResidual: formatUnits(decimalUnits(baseNet) - moneyUnits(convert(foreignNet, scale, original.rate))) };
}
function carryingPortion(carrying, remaining, amount, scale) {
  const total = units(remaining, precision(scale)), portion = units(amount, scale);
  if (portion <= 0n || portion > total) throw fail("Settlement exceeds foreign outstanding amount");
  return formatUnits(portion === total ? moneyUnits(carrying) : moneyUnits(carrying) * portion / total);
}
module.exports = { precision, units, decimal, rateUnits, ppm, convert, taxQuote, returnQuote, carryingPortion, taxCurrencyLines };

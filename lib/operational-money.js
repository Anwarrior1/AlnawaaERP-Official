"use strict";

const { Prisma } = require("@prisma/client");

const MAX_MILLIMES = 99999999999999n;

/** @param {unknown} value @param {boolean} [signed] */
function parseMillimes(value, signed = true) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value).trim();
  if (text.length > 128 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,3})?$/i.test(text)) return null;
  const exact = new Prisma.Decimal(text);
  if (!exact.isFinite() || exact.abs().gt("99999999999.999")
    || (!signed && exact.isNegative() && !exact.isZero())) return null;
  const unsigned = exact.abs().toFixed(3, Prisma.Decimal.ROUND_HALF_UP).replace(".", "");
  return BigInt(unsigned) * (exact.isNegative() ? -1n : 1n);
}

/** @param {bigint} value */
function amountNumber(value) {
  if (value > MAX_MILLIMES || value < -MAX_MILLIMES) {
    throw Object.assign(new RangeError("Amount exceeds the supported LYD range"), { statusCode: 400 });
  }
  return Number(value) / 1000;
}

/** @param {unknown} value */
function requiredMillimes(value) {
  const result = parseMillimes(value);
  if (result === null) throw Object.assign(new RangeError("Invalid LYD amount"), { statusCode: 400 });
  return result;
}

/** @param {unknown} value @param {boolean} [signed] */
function moneyNumber(value, signed = false) {
  const units = parseMillimes(value, signed);
  return units === null ? null : amountNumber(units);
}

/** @param {unknown[]} values */
function sumMoney(values) {
  return amountNumber(values.reduce((/** @type {bigint} */ sum, value) => sum + requiredMillimes(value), 0n));
}

/** @param {unknown} amount @param {number} quantity */
function multiplyMoney(amount, quantity) {
  return amountNumber(requiredMillimes(amount) * BigInt(quantity));
}

/** @param {unknown} amount @param {number} quantity */
function unitMoney(amount, quantity) {
  const units = requiredMillimes(amount);
  const count = BigInt(quantity);
  const absolute = units < 0n ? -units : units;
  const rounded = (absolute * 2n + count) / (count * 2n);
  return amountNumber(units < 0n ? -rounded : rounded);
}

/** @param {unknown} amount */
function roundMoney(amount) {
  return amountNumber(requiredMillimes(amount ?? 0));
}

/** @param {unknown} amount */
function formatMoney(amount) {
  const value = requiredMillimes(amount ?? 0);
  const digits = (value < 0n ? -value : value).toString().padStart(4, "0");
  return `${value < 0n ? "-" : ""}${digits.slice(0, -3)}.${digits.slice(-3)}`;
}

module.exports = { moneyNumber, sumMoney, multiplyMoney, unitMoney, roundMoney, formatMoney, requiredMillimes, amountNumber };

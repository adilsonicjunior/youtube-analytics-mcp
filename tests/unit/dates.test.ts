import assert from "node:assert/strict";
import { test } from "node:test";
import { InvalidDateRangeError, addDays, periodFromPreset, resolvePeriod, yesterday } from "../../src/utils/dates.js";

test("addDays adds and subtracts across month/year boundaries", () => {
  assert.equal(addDays("2026-01-01", -1), "2025-12-31");
  assert.equal(addDays("2026-08-19", 1), "2026-08-20");
});

test("periodFromPreset ends yesterday and spans the right number of days", () => {
  const period = periodFromPreset("last_7_days");
  assert.equal(period.endDate, yesterday());
  assert.equal(addDays(period.startDate, 6), period.endDate);
});

test("resolvePeriod defaults to last_28_days when nothing is given", () => {
  const period = resolvePeriod({});
  assert.equal(period.endDate, yesterday());
  assert.equal(addDays(period.startDate, 27), period.endDate);
});

test("resolvePeriod uses explicit dates when given", () => {
  const period = resolvePeriod({ start_date: "2026-01-01", end_date: "2026-01-10" });
  assert.deepEqual(period, { startDate: "2026-01-01", endDate: "2026-01-10" });
});

test("resolvePeriod rejects preset combined with explicit dates", () => {
  assert.throws(
    () => resolvePeriod({ start_date: "2026-01-01", end_date: "2026-01-10", preset: "last_7_days" }),
    InvalidDateRangeError,
  );
});

test("resolvePeriod rejects start_date after end_date", () => {
  assert.throws(() => resolvePeriod({ start_date: "2026-01-10", end_date: "2026-01-01" }), InvalidDateRangeError);
});

test("resolvePeriod rejects end_date in the future", () => {
  const tomorrow = addDays(yesterday(), 2);
  assert.throws(() => resolvePeriod({ start_date: "2020-01-01", end_date: tomorrow }), InvalidDateRangeError);
});

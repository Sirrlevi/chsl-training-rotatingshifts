import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDaysKey, endOfMonthKey, monthDateKeys, weekdayKey } from "./time.ts";

describe("canonical date helpers", () => {
  it("never constructs malformed month-day keys", () => {
    const dates = monthDateKeys("2026-09-01");
    assert.equal(dates.length, 30);
    assert.equal(dates[11], "2026-09-12");
    assert.equal(dates[29], "2026-09-30");
    assert.equal(new Set(dates).size, 30);
    assert.equal(weekdayKey("2026-09-01"), 2); // Tuesday
    assert.equal(weekdayKey("2026-09-20"), 0); // Sunday
  });
  it("handles month boundaries and leap years", () => {
    assert.equal(addDaysKey("2026-09-30", 1), "2026-10-01");
    assert.equal(endOfMonthKey("2028-02-01"), "2028-02-29");
  });
});

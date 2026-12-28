import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCustomHoliday, holidaysForDate, mergeSeedHolidays, resolveHolidayForDate, seedGazettedHolidays2027, seedHolidays, seedNationalHolidays, seedRestrictedHolidays2027 } from "./holidays.ts";

describe("seedNationalHolidays", () => {
  it("has exactly the 3 fixed national holidays, all verified and recurring", () => {
    const holidays = seedNationalHolidays();
    assert.equal(holidays.length, 3);
    for (const h of holidays) {
      assert.equal(h.recurringAnnually, true);
      assert.equal(h.verified, true);
      assert.equal(h.category, "national");
    }
  });
});

describe("resolveHolidayForDate", () => {
  const holidays = seedHolidays();

  it("resolves Republic Day every year via the recurring monthDay", () => {
    assert.equal(resolveHolidayForDate("2026-01-26", holidays)?.name, "Republic Day");
    assert.equal(resolveHolidayForDate("2030-01-26", holidays)?.name, "Republic Day");
  });

  it("resolves a one-off 2026 gazetted holiday by exact date only", () => {
    assert.equal(resolveHolidayForDate("2026-11-08", holidays)?.name, "Diwali");
    // Same month/day in a different year should NOT resolve — it's not recurring.
    assert.equal(resolveHolidayForDate("2027-11-08", holidays), null);
  });

  it("returns null for an ordinary working day", () => {
    assert.equal(resolveHolidayForDate("2026-09-22", holidays), null);
  });

  it("ignores a disabled holiday", () => {
    const custom = createCustomHoliday({
      name: "Test off",
      category: "custom",
      monthDay: "05-05",
      recurringAnnually: true,
      paid: true,
      enabled: false,
    });
    assert.equal(resolveHolidayForDate("2026-05-05", [custom]), null);
  });

  it("a custom holiday can override an otherwise working day", () => {
    const custom = createCustomHoliday({
      name: "Factory anniversary",
      category: "company",
      monthDay: "06-15",
      recurringAnnually: true,
      paid: true,
      enabled: true,
    });
    const resolved = resolveHolidayForDate("2026-06-15", [custom]);
    assert.equal(resolved?.name, "Factory anniversary");
    assert.equal(resolved?.source, "custom");
  });
});

describe("2027 holidays", () => {
  const holidays = seedHolidays();
  it("has the central gazetted dates for 2027", () => {
    assert.equal(resolveHolidayForDate("2027-10-29", holidays)?.name, "Diwali (Deepavali)");
    assert.equal(resolveHolidayForDate("2027-03-23", holidays)?.name, "Holi");
    assert.equal(resolveHolidayForDate("2027-03-10", holidays)?.name, "Id-ul-Fitr (Eid)");
    assert.equal(resolveHolidayForDate("2027-08-25", holidays)?.name, "Janmashtami");
    assert.equal(resolveHolidayForDate("2027-12-25", holidays)?.name, "Christmas");
    // National holidays still resolve in 2027 via the recurring seed.
    assert.equal(resolveHolidayForDate("2027-01-26", holidays)?.name, "Republic Day");
    assert.equal(resolveHolidayForDate("2027-10-02", holidays)?.name, "Gandhi Jayanti");
  });
  it("has Haryana gazetted extras", () => {
    assert.equal(resolveHolidayForDate("2027-11-01", holidays)?.name, "Haryana Day");
    assert.match(resolveHolidayForDate("2027-04-14", holidays)?.name ?? "", /Ambedkar/);
    assert.equal(resolveHolidayForDate("2027-08-17", holidays)?.name, "Raksha Bandhan");
  });
  it("restricted holidays are events only until enabled (no paid day off)", () => {
    assert.equal(resolveHolidayForDate("2027-09-04", holidays), null); // Ganesh Chaturthi
    const events = holidaysForDate("2027-09-04", holidays);
    assert.equal(events.length, 1);
    assert.equal(events[0]?.enabled, false);
    const turnedOn = holidays.map((h) => (h.id === events[0]!.id ? { ...h, enabled: true } : h));
    assert.equal(resolveHolidayForDate("2027-09-04", turnedOn)?.name, "Ganesh Chaturthi");
  });
  it("15 Aug 2027 carries Independence Day, Milad and Navroz together", () => {
    const names = holidaysForDate("2027-08-15", holidays).map((h) => h.name);
    assert.ok(names.includes("Independence Day"));
    assert.ok(names.some((n) => n.includes("Milad")));
    assert.ok(names.some((n) => n.includes("Navroz")));
  });
  it("seed lists are complete and ids are unique", () => {
    assert.ok(seedGazettedHolidays2027().length >= 28);
    assert.ok(seedRestrictedHolidays2027().length >= 29);
    const ids = holidays.map((h) => h.id);
    assert.equal(new Set(ids).size, ids.length);
  });
  it("mergeSeedHolidays adds 2027 to an old stored state without duplicates or undoing toggles", () => {
    const old = seedNationalHolidays();
    const merged = mergeSeedHolidays(old);
    assert.ok(merged.length > old.length);
    assert.equal(resolveHolidayForDate("2027-10-29", merged)?.name, "Diwali (Deepavali)");
    // Idempotent, and a user-disabled seed stays disabled.
    const disabled = merged.map((h) => (h.name === "Diwali (Deepavali)" ? { ...h, enabled: false } : h));
    const again = mergeSeedHolidays(disabled);
    assert.equal(again.length, merged.length);
    assert.equal(again.find((h) => h.name === "Diwali (Deepavali)")?.enabled, false);
  });
});

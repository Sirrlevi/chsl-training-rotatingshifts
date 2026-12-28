import { uid } from "./engine-utils.ts";
import type { HolidayCategory, HolidayDefinition } from "./attendance-types.ts";

/** The 3 national holidays: fixed dates, mandatory everywhere, never move. */
export function seedNationalHolidays(): HolidayDefinition[] {
  return [
    holiday("Republic Day", "01-26", "national"),
    holiday("Independence Day", "08-15", "national"),
    holiday("Gandhi Jayanti", "10-02", "national"),
  ];
}

/**
 * Central Government gazetted holidays for calendar year 2026, from published 2026
 * holiday calendars (bankbazaar.com / factohr.com, cross-checked). Fixed-date
 * national holidays are `verified: true`; festivals set by the lunar/Islamic
 * calendar (Holi, Eid, Ram Navami, Janmashtami, Diwali, etc.) are `verified: false`
 * — the exact day can shift by ±1 depending on regional almanac or moon sighting,
 * so double-check against your state's official notification before relying on it
 * for payroll. These are one-off `date` entries for 2026, not recurring — add next
 * year's list the same way when it's published, or add your own via a custom
 * holiday.
 */
export function seedGazettedHolidays2026(): HolidayDefinition[] {
  const y = 2026;
  return [
    dated("Makar Sankranti", `${y}-01-14`, false),
    dated("Holi", `${y}-03-03`, false),
    dated("Eid-ul-Fitr", `${y}-03-21`, false),
    dated("Ram Navami", `${y}-03-26`, false),
    dated("Mahavir Jayanti", `${y}-03-31`, false),
    dated("Good Friday", `${y}-04-03`, true),
    dated("Dr Ambedkar Jayanti", `${y}-04-14`, true),
    dated("Buddha Purnima", `${y}-05-01`, false),
    dated("Bakrid / Eid al-Adha", `${y}-05-27`, false),
    dated("Muharram", `${y}-06-26`, false),
    dated("Eid-e-Milad", `${y}-08-25`, false),
    dated("Janmashtami", `${y}-09-04`, false),
    dated("Diwali", `${y}-11-08`, false),
    dated("Guru Nanak Jayanti", `${y}-11-24`, false),
    dated("Christmas", `${y}-12-25`, true),
  ];

  function dated(name: string, date: string, verified: boolean): HolidayDefinition {
    return {
      id: uid("hol"),
      name,
      category: "gazetted",
      date,
      recurringAnnually: false,
      paid: true,
      enabled: true,
      verified,
      source: "seed-gazetted",
      description: verified ? undefined : "Lunar-calendar date — confirm against your state's official notification.",
    };
  }
}

function holiday(name: string, monthDay: string, category: HolidayCategory): HolidayDefinition {
  return {
    id: uid("hol"),
    name,
    category,
    monthDay,
    recurringAnnually: true,
    paid: true,
    enabled: true,
    verified: true,
    source: "seed-national",
  };
}

/**
 * Central Government gazetted holidays for 2027 (DoPT Office Memorandum
 * F.No.12/2/2023-JCA dated 16 July 2026 — 17 gazetted holidays for Delhi/New
 * Delhi offices; the 3 fixed national holidays are already seeded as recurring,
 * so the 14 remaining ones are listed here) PLUS the Haryana Government
 * gazetted extras for 2027 (HR Department notification 28/67/2008-1HR-I dated
 * 16 December 2026), because that is where the user lives and works.
 * Islamic holidays (Id-ul-Fitr, Bakrid, Muharram, Milad-un-Nabi) depend on moon
 * sighting and can shift by a day — `verified: false`.
 */
export function seedGazettedHolidays2027(): HolidayDefinition[] {
  const y = 2027;
  const moon = "Moon-sighting date — can shift by a day; confirm near the day.";
  return [
    // Haryana gazetted extras (January–February)
    dated("Guru Gobind Singh Jayanti / Pongal", `${y}-01-15`, true, "Haryana gazetted holiday 2027."),
    dated("Basant Panchami / Sir Chhotu Ram Jayanti", `${y}-02-11`, true, "Haryana gazetted holiday 2027."),
    dated("Guru Ravidas Jayanti", `${y}-02-20`, true, "Haryana gazetted holiday 2027 (falls on Saturday)."),
    // Central gazetted
    dated("Id-ul-Fitr (Eid)", `${y}-03-10`, false, moon),
    dated("Holi", `${y}-03-23`, true, "Central + Haryana gazetted holiday. Panchang Rangwali Holi may be 22 March — the government holiday is 23 March."),
    dated("Maha Shivratri", `${y}-03-06`, true, "Haryana gazetted holiday 2027 (falls on Saturday)."),
    dated("Good Friday", `${y}-03-26`, true),
    dated("Dr B.R. Ambedkar Jayanti / Vaisakhi", `${y}-04-14`, true, "Haryana gazetted holiday 2027."),
    dated("Ram Navami", `${y}-04-15`, true),
    dated("Mahavir Jayanti", `${y}-04-19`, true),
    dated("Parshuram Jayanti", `${y}-05-08`, true, "Haryana gazetted holiday 2027 (falls on Saturday)."),
    dated("Bakrid / Id-ul-Zuha", `${y}-05-17`, false, moon),
    dated("Buddha Purnima", `${y}-05-20`, true),
    dated("Maharana Pratap Jayanti", `${y}-06-07`, true, "Haryana gazetted holiday 2027."),
    dated("Muharram", `${y}-06-16`, false, moon),
    dated("Sant Kabir Jayanti", `${y}-06-18`, true, "Haryana gazetted holiday 2027."),
    dated("Shaheed Udham Singh Martyrdom Day", `${y}-07-31`, true, "Haryana gazetted holiday 2027 (falls on Saturday)."),
    dated("Milad-un-Nabi (Id-e-Milad)", `${y}-08-15`, false, moon),
    dated("Raksha Bandhan", `${y}-08-17`, true, "Haryana gazetted holiday 2027."),
    dated("Janmashtami", `${y}-08-25`, true),
    dated("Shaheedi Diwas (Haryana War Heroes)", `${y}-09-23`, true, "Haryana gazetted holiday 2027."),
    dated("Maharaja Agrasen Jayanti", `${y}-09-30`, true, "Haryana gazetted holiday 2027."),
    dated("Dussehra (Vijaya Dashami)", `${y}-10-09`, true),
    dated("Maharishi Valmiki Jayanti", `${y}-10-15`, true, "Haryana gazetted holiday 2027."),
    dated("Diwali (Deepavali)", `${y}-10-29`, true),
    dated("Vishvakarma Day / Govardhan Puja", `${y}-10-30`, true, "Haryana gazetted (Vishvakarma Day) 2027."),
    dated("Haryana Day", `${y}-11-01`, true, "Haryana gazetted holiday 2027."),
    dated("Guru Nanak Jayanti", `${y}-11-14`, true),
    dated("Christmas", `${y}-12-25`, true),
  ].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));

  function dated(name: string, date: string, verified: boolean, description?: string): HolidayDefinition {
    return {
      id: `seed-gazetted-${date}-${slug(name)}`,
      name,
      category: "gazetted",
      date,
      recurringAnnually: false,
      paid: true,
      enabled: true,
      verified,
      source: "seed-gazetted",
      description,
    };
  }
}

/**
 * Restricted (optional) holidays for 2027: the 32 central restricted holidays
 * (DoPT order above; employees may take any two) plus Haryana restricted
 * extras (any three), minus the ones already seeded above as gazetted.
 * These are seeded DISABLED on purpose: they show on the calendar as festival
 * events, but they do NOT count as paid holidays / days off until the user
 * turns one on in the Holidays screen (that is what "restricted" means).
 */
export function seedRestrictedHolidays2027(): HolidayDefinition[] {
  const y = 2027;
  const note = "Restricted (optional) holiday — turn it on in Holidays if you take this day off.";
  const rows: Array<[string, string, boolean?]> = [
    ["New Year's Day", "01-01"],
    ["Makar Sankranti / Magha Bihu", "01-14"],
    ["Shivaji Jayanti", "02-19"],
    ["Maharishi Dayanand Saraswati Jayanti", "03-02"],
    ["Jamat-ul-Vida", "03-05", false],
    ["Holika Dahan / Dolyatra", "03-22"],
    ["Easter Sunday", "03-28"],
    ["Chaitra Sukladi / Gudi Padava / Ugadi / Cheti Chand", "04-07"],
    ["Vaisakhadi / Bahag Bihu", "04-15"],
    ["Guru Rabindranath Tagore Jayanti", "05-09"],
    ["Maharishi Kashyap Jayanti", "05-24"],
    ["Guru Arjan Dev Martyrdom Day", "06-08"],
    ["Rath Yatra", "07-05"],
    ["Hariyali Teej", "08-04"],
    ["Parsi New Year (Navroz)", "08-15"],
    ["Ganesh Chaturthi", "09-04"],
    ["Onam (Thiru Onam)", "09-12"],
    ["Dussehra Saptami", "10-06"],
    ["Dussehra Mahashtami", "10-07"],
    ["Dussehra Mahanavami", "10-08"],
    ["Karwa Chauth (Karaka Chaturthi)", "10-18"],
    ["Naraka Chaturdasi (Chhoti Diwali)", "10-28"],
    ["Bhai Duj", "10-31"],
    ["Chhath Puja", "11-04"],
    ["Guru Teg Bahadur Martyrdom Day", "11-24"],
    ["Hazrat Ali Birthday", "12-12", false],
    ["Christmas Eve", "12-24"],
    ["Guru Brahmanand Jayanti", "12-24"],
    ["Shaheed Udham Singh Jayanti", "12-26"],
  ];
  return rows.map(([name, md, verified]) => ({
    id: `seed-restricted-${y}-${md}-${slug(name)}`,
    name,
    category: "optional" as const,
    date: `${y}-${md}`,
    recurringAnnually: false,
    paid: true,
    enabled: false,
    verified: verified !== false,
    source: "seed-restricted" as const,
    description: note,
  }));
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

export function seedHolidays(): HolidayDefinition[] {
  return [
    ...seedNationalHolidays(),
    ...seedGazettedHolidays2026(),
    ...seedGazettedHolidays2027(),
    ...seedRestrictedHolidays2027(),
  ];
}

/**
 * Add any seed holidays the stored state does not have yet (e.g. the 2027 list
 * arriving in an app update) without touching the user's own holidays or the
 * on/off choices they already made. Matching is by id, or by same date +
 * similar name for seeds created before deterministic ids existed.
 */
export function mergeSeedHolidays(existing: HolidayDefinition[]): HolidayDefinition[] {
  const key = (h: HolidayDefinition) =>
    `${h.date ?? h.monthDay ?? ""}|${h.name.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  const haveIds = new Set(existing.map((h) => h.id));
  const haveKeys = new Set(existing.map(key));
  const missing = seedHolidays().filter((h) => !haveIds.has(h.id) && !haveKeys.has(key(h)));
  return missing.length ? [...existing, ...missing] : existing;
}

/** Every holiday/event that falls on `dateKey`, including disabled restricted
 * holidays (calendar events) — unlike resolveHolidayForDate, which only
 * returns the enabled holiday that counts for attendance/salary. */
export function holidaysForDate(dateKey: string, holidays: HolidayDefinition[]): HolidayDefinition[] {
  const monthDay = dateKey.slice(5);
  return holidays.filter((h) =>
    h.recurringAnnually ? h.monthDay === monthDay : h.date === dateKey,
  );
}

/** Resolve which holiday (if any) falls on `dateKey` (YYYY-MM-DD), preferring an
 * exact one-off `date` match over a recurring `monthDay` match, and skipping
 * disabled holidays. If multiple are enabled on the same day the first enabled
 * one wins — dedupe upstream in the UI if that matters to the user. */
export function resolveHolidayForDate(dateKey: string, holidays: HolidayDefinition[]): HolidayDefinition | null {
  const monthDay = dateKey.slice(5); // "MM-DD"
  const exact = holidays.find((h) => h.enabled && !h.recurringAnnually && h.date === dateKey);
  if (exact) return exact;
  const recurring = holidays.find((h) => h.enabled && h.recurringAnnually && h.monthDay === monthDay);
  return recurring ?? null;
}

export function createCustomHoliday(
  input: Omit<HolidayDefinition, "id" | "source" | "verified"> & { verified?: boolean },
): HolidayDefinition {
  return { ...input, id: uid("hol"), source: "custom", verified: input.verified ?? true };
}

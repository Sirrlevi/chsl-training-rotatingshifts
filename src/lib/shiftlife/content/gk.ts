import type { CurrentAffairsEntry } from "../types";

export const STATIC_NOTES: Record<string, string> = {
  "g-history": `Broad timeline (static):
• Indus Valley — urban planning, Harappa, Mohenjo-daro
• Vedic → Mahajanapadas → Maurya (Ashoka, Kalinga) → Gupta
• Delhi Sultanate → Mughals (Akbarnama, land revenue)
• 1757 Plassey, 1764 Buxar, 1857 revolt
• INC 1885, Gandhi: Champaran, Dandi, Quit India 1942
• Independence 15 Aug 1947, Republic 26 Jan 1950

This is a study sketch, not a textbook. Add your own notes.`,
  "g-geo": `• Tropic of Cancer (~23.5°N) crosses 8 Indian states
• Western Ghats vs Eastern Ghats; monsoon mechanism
• Himalayas: Himadri, Himachal, Shiwalik
• Rivers: Ganga, Yamuna, Brahmaputra, Godavari, Krishna, Narmada, Tapi
• Soils: alluvial, black (regur), red, laterite
• National parks: Jim Corbett (first), Kaziranga, Sundarbans`,
  "g-polity": `• Preamble, 22 parts originally, schedules
• Fundamental Rights Part III; DPSPs Part IV; Fundamental Duties Art. 51A
• Parliament: Lok Sabha (up to 550), Rajya Sabha (up to 250)
• President (Art. 52), PM (Art. 75), Governor (Art. 153)
• Emergency: 352, 356, 360
• Election Commission (Art. 324), CAG (Art. 148), UPSC (Art. 315)`,
  "g-economy": `• RBI, monetary policy: repo, reverse repo, CRR, SLR
• Fiscal policy: budget, fiscal deficit
• GDP vs GNP; inflation (CPI, WPI)
• Five-year plans historical; NITI Aayog replaced Planning Commission (2015)
• GST: 2017, destination-based indirect tax`,
  "g-science": `• SI units; Newton’s laws; work-energy
• Acids/bases/salts; pH; metals and non-metals
• Human: heart, blood groups, vitamins (deficiency diseases)
• Diseases: communicable vs non-communicable
• Environment: greenhouse gases, ozone, biodiversity`,
  "g-misc": `Keep a running list of:
• National days, UNESCO sites, books & authors, sports trophies
• Do not mix undated trivia with current affairs`,
};

/** Dated items must keep source + date. Never treat these as “today’s news”. */
export function seedCurrentAffairs(): CurrentAffairsEntry[] {
  return [
    {
      id: "ca-seed-1",
      title: "How to log current affairs in ShiftLife",
      body: "Every current-affairs card must have a source and a date. If you read it in a monthly magazine, put the magazine name and issue month. Stale undated notes are worse than no notes.",
      source: "ShiftLife study method (not a news source)",
      date: "2026-09-01",
      topic: "Method",
    },
    {
      id: "ca-seed-2",
      title: "Placeholder — replace with your own dated notes",
      body: "This app does not fetch live news. Add items after you read a newspaper or a compilation. Old seeded text is not current affairs.",
      source: "User to replace",
      date: "2026-09-01",
      topic: "Disclaimer",
    },
  ];
}

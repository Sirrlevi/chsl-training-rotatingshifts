import type { HolidayCategory } from "@/lib/shiftlife/attendance-types";

export const HOLIDAY_CATEGORY_META: Record<HolidayCategory, { label: string; dot: string; badge: string }> = {
  company: { label: "Company Holiday", dot: "bg-pink-500", badge: "bg-pink-500/15 text-pink-600 dark:text-pink-400" },
  gazetted: { label: "Gazetted Holiday", dot: "bg-teal-500", badge: "bg-teal-500/15 text-teal-600 dark:text-teal-400" },
  optional: { label: "Optional Holiday", dot: "bg-yellow-500", badge: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400" },
  national: { label: "National Holiday", dot: "bg-blue-700", badge: "bg-blue-700/15 text-blue-700 dark:text-blue-400" },
  custom: { label: "Custom Holiday", dot: "bg-purple-500", badge: "bg-purple-500/15 text-purple-600 dark:text-purple-400" },
  working: { label: "Working Day (overrides off)", dot: "bg-zinc-400", badge: "bg-zinc-400/15 text-zinc-500" },
};

export const HOLIDAY_CATEGORIES: HolidayCategory[] = ["national", "gazetted", "optional", "company", "custom", "working"];

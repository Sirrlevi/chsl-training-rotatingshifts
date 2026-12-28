import type { SubjectId, SyllabusTopic } from "../types";

interface Seed {
  id: string;
  subjectId: SubjectId;
  title: string;
  chapter: string;
  beginner?: boolean;
}

const SEED: Seed[] = [
  // Maths — foundation first
  { id: "m-numbers", subjectId: "maths", title: "Numbers, place value & operations", chapter: "Arithmetic foundations", beginner: true },
  { id: "m-hcf-lcm", subjectId: "maths", title: "Factors, multiples, HCF & LCM", chapter: "Arithmetic foundations", beginner: true },
  { id: "m-fractions", subjectId: "maths", title: "Fractions, decimals & simplification", chapter: "Arithmetic foundations", beginner: true },
  { id: "m-percent", subjectId: "maths", title: "Percentage", chapter: "Arithmetic", beginner: true },
  { id: "m-ratio", subjectId: "maths", title: "Ratio, proportion & partnership", chapter: "Arithmetic", beginner: true },
  { id: "m-average", subjectId: "maths", title: "Average", chapter: "Arithmetic", beginner: true },
  { id: "m-pld", subjectId: "maths", title: "Profit, loss & discount", chapter: "Arithmetic" },
  { id: "m-si", subjectId: "maths", title: "Simple interest", chapter: "Arithmetic" },
  { id: "m-ci", subjectId: "maths", title: "Compound interest", chapter: "Arithmetic" },
  { id: "m-timework", subjectId: "maths", title: "Time & work", chapter: "Arithmetic" },
  { id: "m-pipes", subjectId: "maths", title: "Pipes & cisterns", chapter: "Arithmetic" },
  { id: "m-speed", subjectId: "maths", title: "Time, speed & distance", chapter: "Arithmetic" },
  { id: "m-algebra", subjectId: "maths", title: "Algebra basics & identities", chapter: "Algebra", beginner: true },
  { id: "m-linear", subjectId: "maths", title: "Linear equations", chapter: "Algebra" },
  { id: "m-geometry", subjectId: "maths", title: "Lines, angles & triangles", chapter: "Geometry" },
  { id: "m-mensuration", subjectId: "maths", title: "Mensuration (2D & 3D)", chapter: "Geometry" },
  { id: "m-di", subjectId: "maths", title: "Data interpretation", chapter: "DI" },
  { id: "m-trig", subjectId: "maths", title: "Trigonometry intro", chapter: "Advanced" },

  // Reasoning
  { id: "r-series", subjectId: "reasoning", title: "Number & letter series", chapter: "Verbal", beginner: true },
  { id: "r-analogy", subjectId: "reasoning", title: "Analogy & classification", chapter: "Verbal", beginner: true },
  { id: "r-coding", subjectId: "reasoning", title: "Coding–decoding", chapter: "Verbal" },
  { id: "r-blood", subjectId: "reasoning", title: "Blood relations", chapter: "Verbal" },
  { id: "r-direction", subjectId: "reasoning", title: "Direction sense", chapter: "Verbal" },
  { id: "r-ranking", subjectId: "reasoning", title: "Ranking & order", chapter: "Verbal" },
  { id: "r-syllogism", subjectId: "reasoning", title: "Syllogism", chapter: "Verbal" },
  { id: "r-venn", subjectId: "reasoning", title: "Venn diagrams", chapter: "Verbal" },
  { id: "r-puzzle", subjectId: "reasoning", title: "Simple seating & puzzles", chapter: "Puzzles" },
  { id: "r-nonverbal", subjectId: "reasoning", title: "Non-verbal: figures & patterns", chapter: "Non-verbal" },

  // English
  { id: "e-speech", subjectId: "english", title: "Parts of speech", chapter: "Grammar", beginner: true },
  { id: "e-tenses", subjectId: "english", title: "Tenses", chapter: "Grammar", beginner: true },
  { id: "e-sva", subjectId: "english", title: "Subject–verb agreement", chapter: "Grammar" },
  { id: "e-articles", subjectId: "english", title: "Articles & determiners", chapter: "Grammar" },
  { id: "e-prep", subjectId: "english", title: "Prepositions", chapter: "Grammar" },
  { id: "e-error", subjectId: "english", title: "Error spotting", chapter: "Exam skill" },
  { id: "e-improve", subjectId: "english", title: "Sentence improvement", chapter: "Exam skill" },
  { id: "e-vocab", subjectId: "english", title: "Synonyms, antonyms & spelling", chapter: "Vocabulary", beginner: true },
  { id: "e-idiom", subjectId: "english", title: "Idioms & phrases", chapter: "Vocabulary" },
  { id: "e-cloze", subjectId: "english", title: "Cloze test", chapter: "Exam skill" },
  { id: "e-rc", subjectId: "english", title: "Reading comprehension", chapter: "Exam skill" },

  // GK — static. Current affairs are a separate dated feed.
  { id: "g-history", subjectId: "gk", title: "Indian history (overview)", chapter: "Static" },
  { id: "g-geo", subjectId: "gk", title: "Indian geography", chapter: "Static" },
  { id: "g-polity", subjectId: "gk", title: "Indian polity", chapter: "Static" },
  { id: "g-economy", subjectId: "gk", title: "Indian economy basics", chapter: "Static" },
  { id: "g-science", subjectId: "gk", title: "General science", chapter: "Static" },
  { id: "g-misc", subjectId: "gk", title: "Awards, days, books, sports", chapter: "Static" },

  // Computer (Tier-II relevant, editable)
  { id: "c-intro", subjectId: "computer", title: "Computer basics", chapter: "Fundamentals", beginner: true },
  { id: "c-hw", subjectId: "computer", title: "Hardware & memory", chapter: "Fundamentals" },
  { id: "c-sw", subjectId: "computer", title: "Software & OS", chapter: "Fundamentals" },
  { id: "c-office", subjectId: "computer", title: "MS Office & shortcuts", chapter: "Applications" },
  { id: "c-net", subjectId: "computer", title: "Internet, email & cyber safety", chapter: "Applications" },

  // Typing
  { id: "t-home", subjectId: "typing", title: "Home row & posture", chapter: "Foundation", beginner: true },
  { id: "t-accuracy", subjectId: "typing", title: "Accuracy before speed", chapter: "Foundation" },
  { id: "t-passages", subjectId: "typing", title: "Exam-style passages", chapter: "Skill test" },
  { id: "t-hindi", subjectId: "typing", title: "Hindi typing basics", chapter: "Skill test" },
];

export function seedTopics(): SyllabusTopic[] {
  return SEED.map((s, i) => ({
    id: s.id,
    subjectId: s.subjectId,
    title: s.title,
    chapter: s.chapter,
    order: i,
    beginner: Boolean(s.beginner),
    status: "not-started",
    minutesSpent: 0,
    questionsAttempted: 0,
    questionsCorrect: 0,
    confidence: 1,
    nextRevision: null,
    notes: "",
  }));
}

export const SUBJECT_META: Record<
  SubjectId,
  { title: string; blurb: string; tier: string }
> = {
  maths: {
    title: "Quantitative Aptitude",
    blurb: "Start from arithmetic. No assumed Class 12 Maths.",
    tier: "Tier I / II",
  },
  reasoning: {
    title: "General Intelligence",
    blurb: "Pattern practice with timed sets.",
    tier: "Tier I",
  },
  english: {
    title: "English Language",
    blurb: "Grammar first, then exam-style drills. Practice stays in English.",
    tier: "Tier I / II",
  },
  gk: {
    title: "General Awareness",
    blurb: "Static notes plus dated current affairs with sources.",
    tier: "Tier I",
  },
  computer: {
    title: "Computer Knowledge",
    blurb: "Editable Tier-II module. Confirm against the latest notice.",
    tier: "Tier II (if applicable)",
  },
  typing: {
    title: "Typing / Skill Test",
    blurb: "Practice WPM is not an official qualifying mark.",
    tier: "Skill test",
  },
};

export function mergeTopics(existing: SyllabusTopic[]): SyllabusTopic[] {
  const map = new Map(existing.map((t) => [t.id, t]));
  const seeded = seedTopics();
  const merged = seeded.map((s) => {
    const prev = map.get(s.id);
    if (!prev) return s;
    return {
      ...s,
      status: prev.status,
      minutesSpent: prev.minutesSpent,
      questionsAttempted: prev.questionsAttempted,
      questionsCorrect: prev.questionsCorrect,
      confidence: prev.confidence,
      nextRevision: prev.nextRevision,
      notes: prev.notes,
    };
  });
  for (const t of existing) {
    if (!seeded.some((s) => s.id === t.id)) merged.push(t);
  }
  return merged;
}

export interface TypingPassage {
  id: string;
  language: "en" | "hi";
  level: "beginner" | "exam";
  title: string;
  text: string;
}

export const TYPING_PASSAGES: TypingPassage[] = [
  {
    id: "en-home",
    language: "en",
    level: "beginner",
    title: "Home row",
    text: "ask a lad; a sad fall; all flasks; salad glass; a lad asks dad; all halls; a sad lad had a flask.",
  },
  {
    id: "en-basic",
    language: "en",
    level: "beginner",
    title: "Short sentences",
    text: "The early shift starts at six. Pack a simple lunch. Read one page after work. Small steps still count. Keep your back straight and your wrists light.",
  },
  {
    id: "en-shift",
    language: "en",
    level: "exam",
    title: "Shift and study",
    text: "A factory roster does not pause for an exam calendar. The sensible plan is to protect sleep, then use the leftover hours without pretending every day is equal. Night work leaves a debt that morning study cannot collect. Accuracy in typing comes before speed; speed arrives when the fingers already know the path.",
  },
  {
    id: "en-chsl",
    language: "en",
    level: "exam",
    title: "Exam-style English passage",
    text: "Staff Selection Commission conducts examinations for various Group C posts. Candidates should read the official notice for eligibility, scheme of examination, and skill test standards. Qualifying speed, language, and error rules are notified for each cycle and must not be assumed from older advertisements. Practice in this application is for training only and does not certify a candidate.",
  },
  {
    id: "en-polity",
    language: "en",
    level: "exam",
    title: "Polity paragraph",
    text: "The Constitution of India is the supreme law of the land. It lays down the framework defining fundamental political principles, establishes the structure, procedures, powers and duties of government institutions, and sets out fundamental rights, directive principles, and the duties of citizens. Amendments follow the procedure in Article 368.",
  },
  {
    id: "hi-basic",
    language: "hi",
    level: "beginner",
    title: "सरल वाक्य",
    text: "नया दिन नई शुरुआत है। धीरे धीरे लिखना सीखें। गलती कम हो तो गति अपने आप बढ़ेगी। रोज थोड़ा अभ्यास काफी है।",
  },
  {
    id: "hi-exam",
    language: "hi",
    level: "exam",
    title: "परीक्षा शैली",
    text: "कर्मचारी चयन आयोग विभिन्न पदों के लिए परीक्षा आयोजित करता है। अभ्यर्थी को कौशल परीक्षा के मानक नवीनतम अधिसूचना से ही लेने चाहिए। यह अभ्यास आधिकारिक योग्यता नहीं है। सही भाषा, विराम चिह्न और शुद्ध वर्तनी पर ध्यान दें।",
  },
];

export function computeTypingStats(input: {
  elapsedMs: number;
  target: string;
  typed: string;
  backspaces: number;
}): { wpm: number; accuracy: number; errors: number; correctChars: number; typedChars: number } {
  const typedChars = input.typed.length;
  let correct = 0;
  const n = Math.min(input.typed.length, input.target.length);
  for (let i = 0; i < n; i++) {
    if (input.typed[i] === input.target[i]) correct += 1;
  }
  const errors = Math.max(0, typedChars - correct) + Math.max(0, input.typed.length - input.target.length);
  const minutes = Math.max(input.elapsedMs / 60000, 1 / 60);
  const wpm = correct / 5 / minutes;
  const accuracy = typedChars === 0 ? 100 : (correct / typedChars) * 100;
  return {
    wpm: Math.max(0, Math.round(wpm * 10) / 10),
    accuracy: Math.round(accuracy * 10) / 10,
    errors,
    correctChars: correct,
    typedChars,
  };
}

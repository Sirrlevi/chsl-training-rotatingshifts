import type { Lesson, PracticeQuestion, SubjectId } from "../types";

export const LESSONS: Lesson[] = [
  {
    id: "l-m-numbers",
    topicId: "m-numbers",
    title: "Numbers without fear",
    body: `Indian exam maths starts with how numbers are written, not with algebra.

Place value (Indian system): ones, tens, hundreds, thousands, ten thousands, lakhs, ten lakhs, crores.

• 57,308 = 5 ten-thousands + 7 thousands + 3 hundreds + 0 tens + 8 ones.
• A number is even if it ends in 0, 2, 4, 6 or 8.
• Divisible by 3 if the digit sum is divisible by 3.
• Divisible by 9 if the digit sum is divisible by 9.
• Divisible by 11: alternating sum of digits is 0 or a multiple of 11.

Order of operations: Brackets, then Of / powers, then Division & Multiplication (left to right), then Addition & Subtraction (left to right). This is BODMAS / PEMDAS.

Types you will meet: natural numbers (1, 2, 3…), whole numbers (include 0), integers (negative too), rational numbers (p/q), primes (only factors 1 and itself). 1 is not prime.`,
    examples: [
      {
        prompt: "Is 2,574 divisible by 3 and by 9?",
        steps: [
          "Digit sum = 2+5+7+4 = 18.",
          "18 is divisible by 3 → yes, by 3.",
          "18 is divisible by 9 → yes, by 9.",
        ],
        answer: "Yes, by both 3 and 9",
      },
      {
        prompt: "Simplify 12 + 6 ÷ 2 × 3",
        steps: [
          "Division and multiplication left to right: 6 ÷ 2 = 3, then 3 × 3 = 9.",
          "Then 12 + 9 = 21.",
        ],
        answer: "21",
      },
    ],
  },
  {
    id: "l-m-hcf-lcm",
    topicId: "m-hcf-lcm",
    title: "HCF and LCM from factors",
    body: `A factor divides a number exactly. A multiple is what you get by multiplying.

HCF (highest common factor) = largest number that divides all of them.
LCM (least common multiple) = smallest number that is a multiple of all of them.

Prime-factor method:
48 = 2⁴ × 3
180 = 2² × 3² × 5
HCF = 2² × 3 = 12 (lowest powers)
LCM = 2⁴ × 3² × 5 = 720 (highest powers)

Always: HCF × LCM = product of the two numbers (for two numbers).

Word clues: “greatest size of tile / largest group” → HCF. “when they meet again / least capacity” → LCM.`,
    examples: [
      {
        prompt: "HCF of 36 and 60",
        steps: ["36 = 2² × 3²", "60 = 2² × 3 × 5", "HCF = 2² × 3 = 12"],
        answer: "12",
      },
    ],
  },
  {
    id: "l-m-percent",
    topicId: "m-percent",
    title: "Percentage as a fraction of 100",
    body: `Percent means “per hundred”. 17% = 17/100 = 0.17.

Key conversions:
• Fraction → % : multiply by 100. 3/4 = 75%.
• % → fraction: write over 100 and simplify. 40% = 2/5.
• Increase by r% : multiply by (100+r)/100.
• Decrease by r% : multiply by (100−r)/100.
• Successive changes a% then b%: factor (1+a/100)(1+b/100).

If x is r% of y, then x = r/100 × y, so y = x × 100 / r.

A common trap: “increased by 20% then decreased by 20%” is NOT back to original. Net factor 1.2 × 0.8 = 0.96 → 4% loss.`,
    examples: [
      {
        prompt: "What is 15% of 240?",
        steps: ["15/100 × 240 = 36"],
        answer: "36",
      },
      {
        prompt: "A number increased by 25% becomes 80. Find the number.",
        steps: ["1.25x = 80", "x = 80 / 1.25 = 64"],
        answer: "64",
      },
    ],
  },
  {
    id: "l-m-ratio",
    topicId: "m-ratio",
    title: "Ratio and proportion",
    body: `A ratio a:b means a/b. Units must match.

If a:b = 2:3 and a+b = 50, then 2k+3k=50 → k=10 → a=20, b=30.

Proportion: a:b = c:d means ad = bc.

Partnership: profit is split in the ratio of (capital × time).

If A : B = 3 : 5 and B : C = 10 : 9, make B common: A:B:C = 6:10:9.`,
    examples: [
      {
        prompt: "Divide 840 in the ratio 3:4.",
        steps: ["Parts = 7", "3/7 × 840 = 360", "4/7 × 840 = 480"],
        answer: "360 and 480",
      },
    ],
  },
  {
    id: "l-m-average",
    topicId: "m-average",
    title: "Average",
    body: `Average = sum / count.

If the average of n numbers is A, the sum is nA.
If a new number x joins, new average = (nA + x)/(n+1).

Weighted average: (w1 x1 + w2 x2) / (w1 + w2).

Ages: if average age of a family of 5 is 20, total 100. A child of 4 is born: total 104, count 6, average 17.33…`,
    examples: [
      {
        prompt: "Average of 8, 10, 12, 14, 16.",
        steps: ["Sum = 60, count = 5, average = 12"],
        answer: "12",
      },
    ],
  },
  {
    id: "l-m-pld",
    topicId: "m-pld",
    title: "Profit, loss, discount",
    body: `Cost price (CP), selling price (SP), marked price (MP).

Profit = SP − CP. Profit% = (profit/CP)×100.
Loss% = (loss/CP)×100. Always on CP unless the question says otherwise.

Discount is on MP. SP = MP × (100 − d)/100.

If profit is r% : SP = CP × (100+r)/100.

False weights / successive discounts are successive percentage changes.`,
    examples: [
      {
        prompt: "CP = ₹250, profit 12%. SP?",
        steps: ["SP = 250 × 1.12 = 280"],
        answer: "₹280",
      },
    ],
  },
  {
    id: "l-m-si",
    topicId: "m-si",
    title: "Simple interest",
    body: `SI = (P × R × T) / 100
Amount = P + SI

P = principal, R = rate % per year, T = time in years.
If time is in months, T = months/12.

This is linear: double the time, double the interest.`,
    examples: [
      {
        prompt: "P=5000, R=8%, T=3 years. SI?",
        steps: ["SI = 5000×8×3 / 100 = 1200"],
        answer: "₹1200",
      },
    ],
  },
  {
    id: "l-m-ci",
    topicId: "m-ci",
    title: "Compound interest",
    body: `Amount = P (1 + R/100)^n
CI = Amount − P

Compounded half-yearly: rate → R/2, time → 2n.
Quarterly: rate R/4, time 4n.

Difference CI − SI for 2 years at rate r: P (r/100)².

Do not treat generated practice as official PYQs.`,
    examples: [
      {
        prompt: "P=8000, 10% CI, 2 years. Amount?",
        steps: ["8000 × 1.1 × 1.1 = 9680"],
        answer: "₹9680",
      },
    ],
  },
  {
    id: "l-m-timework",
    topicId: "m-timework",
    title: "Time and work",
    body: `If A does a job in n days, A's 1-day work = 1/n.

Together: add rates. Time = 1 / (sum of rates).

If A is twice as efficient as B, rates 2:1.

Man-days: 10 men × 12 days = 120 man-days. 15 men need 8 days (if same work).`,
    examples: [
      {
        prompt: "A: 10 days, B: 15 days. Together?",
        steps: ["1/10 + 1/15 = 1/6", "Time = 6 days"],
        answer: "6 days",
      },
    ],
  },
  {
    id: "l-m-speed",
    topicId: "m-speed",
    title: "Time, speed, distance",
    body: `Distance = speed × time. Keep units consistent.

km/h → m/s : multiply by 5/18.
m/s → km/h : multiply by 18/5.

Average speed (same distance both ways): 2ab/(a+b), not (a+b)/2.

Relative speed: same direction |a−b|, opposite a+b.

Train passing a pole: time = length / speed.
Passing a platform: (train + platform) / speed.`,
    examples: [
      {
        prompt: "120 km at 40 km/h. Time?",
        steps: ["t = 120/40 = 3 hours"],
        answer: "3 hours",
      },
    ],
  },
  {
    id: "l-m-algebra",
    topicId: "m-algebra",
    title: "Letters that stand for numbers",
    body: `Algebra is shorthand. 3x means 3 times x.

Identities (memorise):
(a+b)² = a² + 2ab + b²
(a−b)² = a² − 2ab + b²
(a+b)(a−b) = a² − b²
(a+b)³ = a³ + 3a²b + 3ab² + b³

Like terms: 3x and 5x add to 8x. 3x and 5y do not combine.

If 2x + 5 = 17, subtract 5: 2x = 12, divide by 2: x = 6.`,
    examples: [
      {
        prompt: "Expand (x+4)²",
        steps: ["x² + 2·x·4 + 16 = x² + 8x + 16"],
        answer: "x² + 8x + 16",
      },
    ],
  },
  {
    id: "l-e-tenses",
    topicId: "e-tenses",
    title: "Tense as time, not decoration",
    body: `English papers punish tense mismatch.

Simple present: habits / facts — She walks to work.
Present continuous: now — She is walking.
Present perfect: past with present result — She has walked 5 km.
Simple past: finished time — She walked yesterday.
Past perfect: earlier of two pasts — She had left before I arrived.
Simple future: will / going to.

SSC favourite: after “when / after / before / as soon as” in time clauses, use present, not future: “I will call you when I reach” (not “will reach”).`,
    examples: [
      {
        prompt: "Correct: He has went to Delhi.",
        steps: ["Past participle of go is gone.", "He has gone to Delhi."],
        answer: "He has gone to Delhi.",
      },
    ],
  },
  {
    id: "l-r-coding",
    topicId: "r-coding",
    title: "Coding–decoding",
    body: `Find the rule, then apply it.

Common rules:
• +1 / −1 to each letter: CAT → DBU
• Reverse the word, then shift
• Position numbers: A=1 … Z=26
• Opposite letters: A↔Z, B↔Y (A+Z=27)

Write the alphabet once at the top of your rough sheet in the exam.`,
    examples: [
      {
        prompt: "If DANCE is coded as FCPEG, how is LIGHT coded?",
        steps: ["Each letter +2", "L→N, I→K, G→I, H→J, T→V", "NKIJV"],
        answer: "NKIJV",
      },
    ],
  },
  {
    id: "l-g-polity",
    topicId: "g-polity",
    title: "Constitution, short and usable",
    body: `India is a sovereign socialist secular democratic republic (Preamble).

Parts you actually get asked:
• Fundamental Rights — Part III, Articles 12–35. Article 32: right to constitutional remedies (Ambedkar: heart and soul).
• DPSPs — Part IV, not enforceable in court.
• President (Head of State), PM (Head of Government), Parliament (Lok Sabha + Rajya Sabha).
• Lok Sabha term: 5 years. Money bill: only Lok Sabha.
• Supreme Court: Chief Justice + other judges. Article 136 special leave.

Keep a dated current-affairs note separate. This lesson is static.`,
    examples: [
      {
        prompt: "Which part of the Constitution contains Fundamental Rights?",
        steps: ["Part III"],
        answer: "Part III",
      },
    ],
  },
  {
    id: "l-c-intro",
    topicId: "c-intro",
    title: "What a computer actually is",
    body: `IPO: Input → Process → Output, with storage.

Hardware = physical. Software = instructions.
System software (OS, drivers) vs application software (Word, browser).

Memory: bit → byte (8 bits) → KB → MB → GB → TB (×1024).
RAM is volatile; ROM is non-volatile.
CPU: ALU + CU + registers.

Shortcut worth learning: Ctrl+C / V / X / Z / S, Alt+Tab.

Confirm computer-section weightage from the notice you apply under. Patterns change.`,
    examples: [
      {
        prompt: "1 byte = ? bits",
        steps: ["8"],
        answer: "8",
      },
    ],
  },
];

function q(
  id: string,
  topicId: string,
  subjectId: SubjectId,
  stem: string,
  answer: string,
  explanation: string,
  options?: string[],
  difficulty: 1 | 2 | 3 = 1,
): PracticeQuestion {
  return {
    id,
    topicId,
    subjectId,
    stem,
    options,
    answer,
    explanation,
    difficulty,
    source: "generated",
    tags: ["exam-style-practice"],
  };
}

export const QUESTIONS: PracticeQuestion[] = [
  q("q-n1", "m-numbers", "maths", "The place value of 7 in 5,72,104 is:", "70,000", "7 is in the ten-thousands place: 7 × 10,000 = 70,000.", ["7,000", "70,000", "7,00,000", "70"], 1),
  q("q-n2", "m-numbers", "maths", "Which of the following is a prime number?", "29", "29 has no factors other than 1 and 29. 27=3³, 33=3×11, 35=5×7.", ["27", "29", "33", "35"], 1),
  q("q-n3", "m-numbers", "maths", "12 + 18 ÷ 3 × 2 = ?", "24", "18÷3=6, 6×2=12, 12+12=24.", ["20", "24", "30", "16"], 1),
  q("q-n4", "m-numbers", "maths", "A number is divisible by 11 if the alternating sum of its digits is a multiple of 11 (including 0). Is 8,349 divisible by 11?", "Yes", "8−3+4−9 = 0, which is a multiple of 11.", ["Yes", "No"], 2),
  q("q-n5", "m-numbers", "maths", "The smallest whole number is:", "0", "Whole numbers are 0,1,2,3,… Natural numbers usually start at 1.", ["0", "1", "−1", "2"], 1),
  q("q-n6", "m-numbers", "maths", "Simplify: 7 × 8 − 6 × 5 + 4", "30", "56 − 30 + 4 = 30.", undefined, 1),

  q("q-h1", "m-hcf-lcm", "maths", "HCF of 18 and 24 is:", "6", "18=2×3², 24=2³×3, HCF=2×3=6.", ["3", "6", "8", "12"], 1),
  q("q-h2", "m-hcf-lcm", "maths", "LCM of 12 and 18 is:", "36", "12=2²×3, 18=2×3², LCM=2²×3²=36.", ["24", "30", "36", "48"], 1),
  q("q-h3", "m-hcf-lcm", "maths", "If HCF(a,b)=8 and a=24, b=?", "Need more data", "HCF × LCM = a×b, but LCM is not given. From HCF=8, b must be a multiple of 8; many values possible.", ["16", "32", "40", "Need more data"], 2),
  q("q-h4", "m-hcf-lcm", "maths", "Two numbers are 12 and 18. Product of HCF and LCM is:", "216", "HCF=6, LCM=36, product=216, also 12×18=216.", ["180", "216", "108", "72"], 1),
  q("q-h5", "m-hcf-lcm", "maths", "The greatest number that divides 40 and 64 leaving remainders 4 and 4 is:", "12", "40−4=36, 64−4=60, HCF(36,60)=12.", ["8", "12", "16", "18"], 2),

  q("q-f1", "m-fractions", "maths", "3/4 + 2/3 = ?", "17/12", "LCM 12: 9/12 + 8/12 = 17/12.", ["5/7", "17/12", "6/7", "5/12"], 1),
  q("q-f2", "m-fractions", "maths", "0.125 as a fraction in lowest terms:", "1/8", "125/1000 = 1/8.", ["1/4", "1/8", "1/5", "2/5"], 1),
  q("q-f3", "m-fractions", "maths", "Which is largest: 2/3, 3/5, 5/8, 7/12?", "2/3", "2/3≈0.667, 3/5=0.6, 5/8=0.625, 7/12≈0.583.", ["2/3", "3/5", "5/8", "7/12"], 2),

  q("q-p1", "m-percent", "maths", "25% of 360 is:", "90", "0.25×360=90.", ["80", "90", "75", "100"], 1),
  q("q-p2", "m-percent", "maths", "A value increases from 80 to 100. The increase percent is:", "25%", "(20/80)×100=25%.", ["20%", "25%", "18%", "22.5%"], 1),
  q("q-p3", "m-percent", "maths", "A number is first increased by 20% and then decreased by 20%. Net change:", "4% decrease", "1.2×0.8=0.96 → 4% down.", ["No change", "4% decrease", "4% increase", "2% decrease"], 2),
  q("q-p4", "m-percent", "maths", "If 30% of a number is 90, the number is:", "300", "n×0.3=90 → n=300.", ["270", "300", "330", "360"], 1),
  q("q-p5", "m-percent", "maths", "Express 2/5 as percent.", "40%", "(2/5)×100=40.", ["20%", "25%", "40%", "45%"], 1),
  q("q-p6", "m-percent", "maths", "A student scored 42 out of 60. Percentage?", "70%", "(42/60)×100=70.", ["68%", "70%", "72%", "75%"], 1),

  q("q-r1", "m-ratio", "maths", "Divide 960 in the ratio 5:7. The larger share is:", "560", "12 parts, each 80; 7×80=560.", ["400", "480", "560", "600"], 1),
  q("q-r2", "m-ratio", "maths", "If a:b = 2:3 and b:c = 4:5, then a:c =", "8:15", "a:b=2:3=8:12, b:c=4:5=12:15 → a:c=8:15.", ["2:5", "8:15", "4:5", "2:3"], 2),
  q("q-r3", "m-ratio", "maths", "A:B = 3:5. If A is 36, B is:", "60", "3k=36 → k=12, B=60.", ["48", "54", "60", "72"], 1),

  q("q-a1", "m-average", "maths", "Average of 5, 10, 15, 20, 25 is:", "15", "Sum 75 / 5 = 15.", ["10", "15", "20", "12"], 1),
  q("q-a2", "m-average", "maths", "Average of 10 numbers is 25. If one number 40 is excluded, new average is:", "23.33 approx / 210/9", "Sum=250, minus 40=210, 210/9=23.33… Exact 70/3.", ["23", "23.33", "24", "22"], 2),
  q("q-a3", "m-average", "maths", "The average of first 5 odd numbers is:", "5", "1+3+5+7+9=25, 25/5=5.", ["3", "5", "9", "11"], 1),

  q("q-pl1", "m-pld", "maths", "CP ₹400, SP ₹460. Profit percent?", "15%", "Profit 60; 60/400×100=15%.", ["12%", "15%", "16%", "10%"], 1),
  q("q-pl2", "m-pld", "maths", "An article marked ₹800 is sold at 10% discount. SP?", "₹720", "10% of 800=80; 800−80=720.", ["₹720", "₹740", "₹760", "₹700"], 1),
  q("q-pl3", "m-pld", "maths", "A man sells an article at 10% loss for ₹450. CP?", "₹500", "90% of CP=450 → CP=500.", ["₹400", "₹475", "₹500", "₹495"], 2),

  q("q-si1", "m-si", "maths", "SI on ₹2000 at 5% for 2 years is:", "₹200", "2000×5×2/100=200.", ["₹150", "₹200", "₹250", "₹100"], 1),
  q("q-si2", "m-si", "maths", "In what time will ₹2500 give ₹500 SI at 10% p.a.?", "2 years", "500=2500×10×T/100 → T=2.", ["1 year", "2 years", "2.5 years", "4 years"], 1),

  q("q-ci1", "m-ci", "maths", "CI on ₹5000 at 10% for 2 years (annual) is:", "₹1050", "Amount=5000×1.21=6050; CI=1050.", ["₹1000", "₹1050", "₹1100", "₹1210"], 2),

  q("q-tw1", "m-timework", "maths", "A can do a work in 12 days, B in 18 days. Together they finish in:", "7.2 days", "1/12+1/18=5/36, time=36/5=7.2 days.", ["6 days", "7 days", "7.2 days", "8 days"], 2),
  q("q-tw2", "m-timework", "maths", "12 men finish a job in 10 days. 8 men will take:", "15 days", "12×10=120 man-days; 120/8=15.", ["12 days", "15 days", "16 days", "18 days"], 1),

  q("q-sp1", "m-speed", "maths", "A car covers 180 km in 3 hours. Speed?", "60 km/h", "180/3=60.", ["50 km/h", "60 km/h", "45 km/h", "90 km/h"], 1),
  q("q-sp2", "m-speed", "maths", "72 km/h = ? m/s", "20 m/s", "72×5/18=20.", ["18 m/s", "20 m/s", "24 m/s", "12 m/s"], 1),
  q("q-sp3", "m-speed", "maths", "A 150 m train at 54 km/h passes a pole in:", "10 s", "54 km/h=15 m/s; 150/15=10 s.", ["8 s", "10 s", "12 s", "15 s"], 2),

  q("q-al1", "m-algebra", "maths", "If 3x − 7 = 14, x =", "7", "3x=21, x=7.", ["5", "6", "7", "8"], 1),
  q("q-al2", "m-algebra", "maths", "(x+5)(x−5) =", "x² − 25", "Difference of squares.", ["x²+25", "x²−25", "x²−10x+25", "x²+10x−25"], 1),
  q("q-al3", "m-algebra", "maths", "Value of (a+b)² − (a−b)² is:", "4ab", "a²+2ab+b² − (a²−2ab+b²)=4ab.", ["2ab", "4ab", "2a²", "0"], 2),

  q("q-g1", "m-geometry", "maths", "Sum of angles of a triangle is:", "180°", "Always 180° in Euclidean plane.", ["90°", "180°", "270°", "360°"], 1),
  q("q-g2", "m-geometry", "maths", "A right triangle has sides 3 and 4. Hypotenuse?", "5", "3-4-5 triple.", ["5", "6", "7", "4.5"], 1),

  q("q-me1", "m-mensuration", "maths", "Area of a rectangle 12 m by 5 m is:", "60 m²", "l×b=60.", ["17 m²", "34 m²", "60 m²", "30 m²"], 1),
  q("q-me2", "m-mensuration", "maths", "Circumference of a circle of radius 7 cm (π=22/7):", "44 cm", "2πr=2×22/7×7=44.", ["22 cm", "44 cm", "154 cm", "14 cm"], 1),

  q("q-rs1", "r-series", "reasoning", "2, 6, 12, 20, 30, ?", "42", "Differences 4,6,8,10,12 → next 30+12=42.", ["36", "40", "42", "48"], 1),
  q("q-rs2", "r-series", "reasoning", "ACE, BDF, CEG, ?", "DFH", "Each letter +1 from previous triad.", ["DFI", "DFH", "DEH", "EGI"], 1),
  q("q-an1", "r-analogy", "reasoning", "Pen : Write :: Knife : ?", "Cut", "Tool : function.", ["Sharp", "Cut", "Blade", "Steel"], 1),
  q("q-cd1", "r-coding", "reasoning", "If CAT = 24 (C=3,A=1,T=20; 3+1+20), then DOG = ?", "26", "4+15+7=26.", ["26", "24", "30", "21"], 1),
  q("q-cd2", "r-coding", "reasoning", "If ROAD is coded as URDG, then SWAN is coded as:", "VZDQ", "Each letter +3.", ["VZDQ", "VXDQ", "TZDQ", "VZCQ"], 2),
  q("q-bl1", "r-blood", "reasoning", "A is B's sister. C is B's mother. D is C's father. How is A related to D?", "Granddaughter", "D is A's maternal grandfather.", ["Daughter", "Granddaughter", "Sister", "Mother"], 2),
  q("q-di1", "r-direction", "reasoning", "A man walks 4 km north, then 3 km east. Distance from start?", "5 km", "3-4-5 triangle.", ["5 km", "7 km", "1 km", "6 km"], 1),
  q("q-sy1", "r-syllogism", "reasoning", "All pens are books. Some books are tables. Conclusions: I Some pens are tables. II All books are pens. Which follow?", "Neither", "Some pens are tables is not certain. All books are pens is reverse and false.", ["Only I", "Only II", "Both", "Neither"], 2),

  q("q-en1", "e-speech", "english", "Identify the adverb: She sings beautifully.", "beautifully", "Beautifully modifies sings.", ["She", "sings", "beautifully", "None"], 1),
  q("q-en2", "e-tenses", "english", "Choose the correct sentence.", "She has lived here since 2020.", "'Since' takes perfect, not simple past.", ["She has lived here since 2020.", "She is living here since 2020.", "She lives here since 2020.", "She lived here since 2020."], 2),
  q("q-en3", "e-sva", "english", "Neither of the boys ____ present.", "was", "Neither is singular.", ["was", "were", "are", "have"], 1),
  q("q-en4", "e-articles", "english", "He is ____ honest man.", "an", "Honest begins with a vowel sound.", ["a", "an", "the", "no article"], 1),
  q("q-en5", "e-vocab", "english", "Antonym of SCARCE:", "Abundant", "Scarce = in short supply.", ["Rare", "Abundant", "Little", "Short"], 1),
  q("q-en6", "e-vocab", "english", "Choose the correctly spelt word.", "Occurred", "Two c's, two r's.", ["Occured", "Occurred", "Ocurred", "Occuried"], 1),
  q("q-en7", "e-improve", "english", "Improve: He is senior than me.", "He is senior to me.", "Senior/junior take 'to', not 'than'.", ["He is senior to me.", "He is senior from me.", "He is more senior than I.", "No improvement"], 2),
  q("q-en8", "e-cloze", "english", "The train was late, ____ we missed the meeting.", "so", "Cause → result.", ["so", "because", "although", "if"], 1),

  q("q-gk1", "g-polity", "gk", "Fundamental Rights are in which part of the Constitution?", "Part III", "Part III, Articles 12–35.", ["Part II", "Part III", "Part IV", "Part V"], 1),
  q("q-gk2", "g-polity", "gk", "The Directive Principles of State Policy are:", "Non-justiciable", "Part IV, not enforceable in court.", ["Justiciable", "Non-justiciable", "Fundamental rights", "Emergency provisions"], 1),
  q("q-gk3", "g-history", "gk", "The Battle of Plassey was fought in:", "1757", "Robert Clive, 1757.", ["1757", "1764", "1857", "1526"], 1),
  q("q-gk4", "g-geo", "gk", "The Tropic of Cancer does NOT pass through:", "Odisha", "It passes through Gujarat, Rajasthan, MP, Chhattisgarh, Jharkhand, WB, Tripura, Mizoram.", ["Rajasthan", "Jharkhand", "Odisha", "Gujarat"], 2),
  q("q-gk5", "g-science", "gk", "The chemical formula of washing soda is:", "Na2CO3·10H2O", "Sodium carbonate decahydrate.", ["NaHCO3", "Na2CO3·10H2O", "NaOH", "CaOCl2"], 2),
  q("q-gk6", "g-economy", "gk", "Repo rate is the rate at which:", "RBI lends to commercial banks", "Key monetary policy rate.", ["Banks lend to RBI", "RBI lends to commercial banks", "Banks lend to people", "Government borrows from public"], 2),

  q("q-c1", "c-intro", "computer", "1 kilobyte is equal to:", "1024 bytes", "Binary prefix.", ["1000 bytes", "1024 bytes", "1024 bits", "1000 bits"], 1),
  q("q-c2", "c-hw", "computer", "Which memory is volatile?", "RAM", "Contents lost on power off.", ["ROM", "RAM", "Hard disk", "SSD"], 1),
  q("q-c3", "c-office", "computer", "Shortcut to save a file in MS Word is:", "Ctrl+S", "Standard Windows shortcut.", ["Ctrl+S", "Ctrl+P", "Ctrl+N", "Alt+S"], 1),
  q("q-c4", "c-net", "computer", "https in a URL indicates:", "Secure HTTP (TLS)", "The s is for encryption, not 'speed'.", ["High speed", "Secure HTTP (TLS)", "HTML page", "Host script"], 1),
];

export function questionsForTopic(topicId: string, extra: PracticeQuestion[] = []): PracticeQuestion[] {
  return [...QUESTIONS.filter((q) => q.topicId === topicId), ...extra.filter((q) => q.topicId === topicId)];
}

export function allQuestions(extra: PracticeQuestion[] = []): PracticeQuestion[] {
  return [...QUESTIONS, ...extra];
}

export function lessonForTopic(topicId: string): Lesson | undefined {
  return LESSONS.find((l) => l.topicId === topicId);
}

export function questionsBySubject(subjectId: SubjectId, extra: PracticeQuestion[] = []): PracticeQuestion[] {
  return allQuestions(extra).filter((q) => q.subjectId === subjectId);
}

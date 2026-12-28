import type { EnergyMode, WorkoutTemplate } from "../types";

export const WORKOUTS: WorkoutTemplate[] = [
  {
    id: "w-wake-bw",
    name: "20-min bodyweight",
    focus: "Full body, no kit",
    minutes: 20,
    energy: ["normal", "high", "low"],
    exercises: [
      { id: "e1", name: "Walk in place / easy march", equipment: "bodyweight", sets: 1, reps: "2 min", restSec: 0, notes: "Raise heart rate" },
      { id: "e2", name: "Squats", equipment: "bodyweight", sets: 3, reps: "10–15", restSec: 45, notes: "Sit back, knees track toes" },
      { id: "e3", name: "Push-ups (knees ok)", equipment: "bodyweight", sets: 3, reps: "6–12", restSec: 45, notes: "Stop before form breaks" },
      { id: "e4", name: "Glute bridge", equipment: "bodyweight", sets: 3, reps: "10–12", restSec: 40, notes: "" },
      { id: "e5", name: "Plank", equipment: "bodyweight", sets: 3, reps: "20–40s", restSec: 40, notes: "Breathe" },
      { id: "e6", name: "Easy stretch", equipment: "bodyweight", sets: 1, reps: "2 min", restSec: 0, notes: "" },
    ],
  },
  {
    id: "w-db",
    name: "Dumbbell 30",
    focus: "Strength",
    minutes: 30,
    energy: ["normal", "high"],
    exercises: [
      { id: "d1", name: "Goblet squat", equipment: "dumbbell", sets: 3, reps: "8–12", restSec: 60, notes: "" },
      { id: "d2", name: "Floor press or standing press", equipment: "dumbbell", sets: 3, reps: "8–10", restSec: 60, notes: "" },
      { id: "d3", name: "Romanian deadlift", equipment: "dumbbell", sets: 3, reps: "8–12", restSec: 60, notes: "Soft knees, long spine" },
      { id: "d4", name: "Bent-over row", equipment: "dumbbell", sets: 3, reps: "8–12", restSec: 60, notes: "" },
      { id: "d5", name: "Farmer carry", equipment: "dumbbell", sets: 3, reps: "30–40s", restSec: 45, notes: "" },
    ],
  },
  {
    id: "w-barbell",
    name: "Barbell basics",
    focus: "Squat / hinge / press",
    minutes: 40,
    energy: ["high"],
    exercises: [
      { id: "b1", name: "Squat", equipment: "barbell", sets: 4, reps: "5", restSec: 120, notes: "Stop if pain, not just effort" },
      { id: "b2", name: "Bench or floor press", equipment: "barbell", sets: 4, reps: "5", restSec: 120, notes: "" },
      { id: "b3", name: "Romanian deadlift", equipment: "barbell", sets: 3, reps: "6–8", restSec: 120, notes: "" },
    ],
  },
  {
    id: "w-low",
    name: "Low-energy walk & mobility",
    focus: "Recovery",
    minutes: 15,
    energy: ["low", "exhausted", "sick"],
    exercises: [
      { id: "l1", name: "Easy walk", equipment: "bodyweight", sets: 1, reps: "8–12 min", restSec: 0, notes: "Skip if fever or dizzy" },
      { id: "l2", name: "Shoulder and hip circles", equipment: "bodyweight", sets: 2, reps: "8 each", restSec: 20, notes: "" },
      { id: "l3", name: "Breathing, long exhale", equipment: "bodyweight", sets: 1, reps: "2 min", restSec: 0, notes: "" },
    ],
  },
];

export function pickWorkout(energy: EnergyMode, paused: boolean, injured: boolean): WorkoutTemplate | null {
  if (paused || injured || energy === "sick") return null;
  if (energy === "exhausted" || energy === "low") return WORKOUTS.find((w) => w.id === "w-low") ?? null;
  if (energy === "high") return WORKOUTS.find((w) => w.id === "w-db") ?? WORKOUTS[0]!;
  return WORKOUTS.find((w) => w.id === "w-wake-bw") ?? WORKOUTS[0]!;
}

export const WORKOUT_DISCLAIMER =
  "Workouts are general fitness templates, not medical advice. If you are sick or injured, rest. This app does not prescribe diet, supplements, or weight-gain programmes.";

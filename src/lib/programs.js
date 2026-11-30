// Starter programs offered during onboarding. Exercise names must exist in
// EXERCISE_LIBRARY so they get categories and sensible default formats.

import { byName } from "./sort.js";

export const PROGRAMS = byName([
  {
    id: "fullbody",
    name: "Full Body",
    days: [1, 3, 5], // Mon, Wed, Fri (JS getDay)
    blurb: "3 days a week. Every session hits the whole body. Best for beginners or busy weeks.",
    workouts: [
      { name: "Full Body A", exercises: ["Squat", "Bench Press", "Barbell Row", "Lateral Raise", "Cable Crunch"] },
      { name: "Full Body B", exercises: ["Deadlift", "Overhead Press", "Lat Pulldown", "Dumbbell Curl", "Tricep Pushdown"] },
    ],
  },
  {
    id: "upperlower",
    name: "Upper / Lower",
    days: [1, 2, 4, 5],
    blurb: "4 days a week. Two upper and two lower sessions. A great balance of strength and size.",
    workouts: [
      { name: "Upper", exercises: ["Bench Press", "Barbell Row", "Overhead Press", "Lat Pulldown", "Tricep Pushdown", "Dumbbell Curl"] },
      { name: "Lower (Squat)", exercises: ["Squat", "Romanian Deadlift", "Leg Press", "Hamstring Curl", "Calf Raise"] },
      { name: "Upper", exercises: null }, // repeats the first Upper
      { name: "Lower (Deadlift)", exercises: ["Deadlift", "Front Squat", "Walking Lunges", "Leg Extension", "Hanging Leg Raise"] },
    ],
  },
  {
    id: "ppl",
    name: "Push / Pull / Legs",
    days: [1, 3, 5],
    blurb: "3 days a week (or run it twice for 6). Each muscle group gets its own day.",
    workouts: [
      { name: "Push", exercises: ["Bench Press", "Overhead Press", "Incline Dumbbell Press", "Lateral Raise", "Tricep Pushdown"] },
      { name: "Pull", exercises: ["Deadlift", "Pull-ups", "Barbell Row", "Face Pull", "Hammer Curl"] },
      { name: "Legs", exercises: ["Squat", "Leg Press", "Hamstring Curl", "Leg Extension", "Calf Raise"] },
    ],
  },
]);

/** Unique workout templates of a program (drops "repeat" entries). */
export const programTemplates = (program) => program.workouts.filter((w) => w.exercises);

/**
 * Dates (YYYY-MM-DD) -> workout name for the next `weeks` weeks, starting today,
 * rotating the program's workouts across the chosen weekdays.
 */
export const buildProgramSchedule = (program, weekdays, { weeks = 4, start = new Date() } = {}) => {
  const out = [];
  const order = program.workouts.map((w) => w.name);
  const days = [...weekdays].sort((a, b) => a - b);
  if (!days.length) return out;
  let i = 0;
  const d = new Date(start);
  d.setHours(12, 0, 0, 0);
  const end = new Date(d);
  end.setDate(end.getDate() + weeks * 7);
  for (; d < end; d.setDate(d.getDate() + 1)) {
    if (!days.includes(d.getDay())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push({ date: key, workout: order[i % order.length] });
    i++;
  }
  return out;
};

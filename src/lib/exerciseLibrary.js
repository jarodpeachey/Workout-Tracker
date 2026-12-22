// Pre-loaded exercises users can pick from when adding an exercise.
// `format` is the suggested default format; users can change it.
// `big3` marks the lifts that count toward the 1,000 lb total.

import { byName, compareText } from "./sort.js";

// Muscle groups. Alphabetical; "Other" (custom exercises) always goes last where it appears.
export const CATEGORIES = ["Arms", "Back", "Chest", "Core", "Full Body", "Legs", "Shoulders"];
export const CATEGORIES_WITH_OTHER = [...CATEGORIES, "Other"];

// Subcategories (muscles) inside a group, for finer tracking. An exercise can
// hit several (Squat: quads, glutes, hamstrings) or none in particular (Calf
// Raise is just "Legs"). Stored in exercises.muscles; until an exercise sets
// its own, they come from the library or its name.
export const SUBCATEGORIES = { Arms: ["Biceps", "Triceps"], Legs: ["Quads", "Hamstrings", "Glutes"] };
export const ALL_MUSCLES = Object.values(SUBCATEGORIES).flat();

/** Triceps movements by name, everything else in Arms (curls etc.) is Biceps. Same rule as migration 005. */
const TRICEPS = /(tricep|skull|push ?-?down|dip|close.?grip|kickback|overhead.*extension|french press|jm press)/i;
export const splitArms = (name) => (TRICEPS.test(name || "") ? "Triceps" : "Biceps");

// Legs by name, most specific first
const LEG_RULES = [
  [/leg extension|sissy/i, ["Quads"]],
  [/hamstring|leg curl|nordic|glute.?ham/i, ["Hamstrings"]],
  [/hip thrust|glute bridge/i, ["Glutes", "Hamstrings"]],
  [/abduct|kickback|glute/i, ["Glutes"]],
  [/front squat|hack squat|leg press|goblet|split squat|lunge|step.?up/i, ["Quads", "Glutes"]],
  [/squat/i, ["Quads", "Glutes", "Hamstrings"]],
  [/adduct|calf|calves/i, []],
];

/** Best guess at the muscles from an exercise's name, inside its group. */
export const inferMuscles = (name, category) => {
  if (category === "Arms") return [splitArms(name)];
  if (category === "Legs") return LEG_RULES.find(([re]) => re.test(name || ""))?.[1] || [];
  return [];
};

// Default rest tier (see src/lib/rest.js):
//  heavy - CNS-taxing barbell lifts: squat & deadlift variations, rack pulls, cleans
//  light - everything else (presses, rows, bench, accessories...)
const HEAVY_LIFTS = /\b(squat|deadlift|rack pull|power clean)\b/i;
const restTierFor = (name, category, equipment, extra) => {
  if (equipment === "Barbell" && HEAVY_LIFTS.test(name) && !/romanian/i.test(name)) return "heavy";
  if (extra.big3) return extra.big3 === "bench" ? "light" : "heavy";
  return "light";
};

// Entries below say "Biceps" / "Triceps" for readability; those are muscles in Arms.
const e = (name, category, equipment, format = "reverse", extra = {}) => {
  const group = category === "Biceps" || category === "Triceps" ? "Arms" : category;
  return {
    key: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
    name,
    category: group,
    muscles: group === "Arms" ? [category] : inferMuscles(name, group),
    equipment,
    format,
    rest: restTierFor(name, category, equipment, extra),
    ...extra,
  };
};

export const EXERCISE_LIBRARY = byName([
  // Big 3
  e("Bench Press", "Chest", "Barbell", "tensets", { big3: "bench", aliases: ["flat bench", "barbell bench"] }),
  e("Squat", "Legs", "Barbell", "tensets", { big3: "squat", aliases: ["back squat", "barbell squat"] }),
  e("Deadlift", "Back", "Barbell", "tensets", { big3: "deadlift", aliases: ["conventional deadlift"] }),

  // Chest
  e("Incline Bench Press", "Chest", "Barbell", "reverse", { aliases: ["incline bench"] }),
  e("Decline Bench Press", "Chest", "Barbell"),
  e("Close Grip Bench Press", "Chest", "Barbell"),
  e("Paused Bench Press", "Chest", "Barbell", "reverse"),
  e("Dumbbell Bench Press", "Chest", "Dumbbell", "reverse", { aliases: ["db bench", "dumbbell press"] }),
  e("Incline Dumbbell Press", "Chest", "Dumbbell", "reverse", { aliases: ["incline dumbbell bench"] }),
  e("Machine Chest Press", "Chest", "Machine"),
  e("Cable Chest Fly", "Chest", "Cable", "standard", { aliases: ["cable fly", "cable crossover"] }),
  e("Dumbbell Fly", "Chest", "Dumbbell", "standard"),
  e("Pec Deck", "Chest", "Machine", "standard"),
  e("Push-ups", "Chest", "Bodyweight", "bodyweight", { aliases: ["pushups", "push ups"] }),
  e("Dips", "Chest", "Bodyweight", "bodyweight", { aliases: ["chest dips"] }),
  e("Weighted Dips", "Chest", "Bodyweight", "standard"),

  // Back
  e("Barbell Row", "Back", "Barbell", "reverse", { aliases: ["bent over row", "rows"] }),
  e("Pendlay Row", "Back", "Barbell", "reverse", { aliases: ["pendlay rows"] }),
  e("T-Bar Row", "Back", "Barbell", "reverse", { aliases: ["t-bar rows"] }),
  e("Dumbbell Row", "Back", "Dumbbell", "reverse", { aliases: ["single arm row", "one arm row", "dumbbell rows"] }),
  e("Seated Cable Row", "Back", "Cable", "reverse", { aliases: ["cable row"] }),
  e("Machine Row", "Back", "Machine", "reverse", { aliases: ["machine rows"] }),
  e("Lat Pulldown", "Back", "Cable", "reverse", { aliases: ["lat pulldowns"] }),
  e("Close Grip Lat Pulldown", "Back", "Cable", "reverse"),
  e("Pull-ups", "Back", "Bodyweight", "bodyweight", { aliases: ["pullups", "pull ups"] }),
  e("Chin-ups", "Back", "Bodyweight", "bodyweight", { aliases: ["chinups", "chin ups"] }),
  e("Weighted Pull-ups", "Back", "Bodyweight", "standard", { aliases: ["weighted pullups"] }),
  e("Weighted Chin-ups", "Back", "Bodyweight", "standard", { aliases: ["weighted chinups"] }),
  e("Rack Pull", "Back", "Barbell", "standard", { aliases: ["rack pulls"] }),
  e("Romanian Deadlift", "Back", "Barbell", "reverse", { aliases: ["rdl"] }),
  e("Sumo Deadlift", "Back", "Barbell", "tensets"),
  e("Trap Bar Deadlift", "Back", "Barbell", "reverse"),
  e("Face Pull", "Back", "Cable", "standard", { aliases: ["face pulls"] }),
  e("Back Extension", "Back", "Bodyweight", "bodyweight", { aliases: ["hyperextension"] }),
  e("Shrugs", "Back", "Dumbbell", "standard", { aliases: ["dumbbell shrugs", "barbell shrugs"] }),

  // Legs
  e("Front Squat", "Legs", "Barbell", "reverse"),
  e("Paused Squat", "Legs", "Barbell", "reverse"),
  e("Hack Squat", "Legs", "Machine", "reverse"),
  e("Leg Press", "Legs", "Machine", "reverse"),
  e("Goblet Squat", "Legs", "Dumbbell", "standard", { aliases: ["goblet squats"] }),
  e("Bulgarian Split Squat", "Legs", "Dumbbell", "standard", { aliases: ["split squat"] }),
  e("Walking Lunges", "Legs", "Dumbbell", "standard", { aliases: ["lunges"] }),
  e("Leg Extension", "Legs", "Machine", "reverse", { aliases: ["leg extensions"] }),
  e("Hamstring Curl", "Legs", "Machine", "reverse", { aliases: ["leg curl", "hamstring curls", "leg curls"] }),
  e("Hip Thrust", "Legs", "Barbell", "reverse", { aliases: ["hip thrusts", "glute bridge"] }),
  e("Hip Abduction", "Legs", "Machine", "reverse", { aliases: ["hip abductions"] }),
  e("Hip Adduction", "Legs", "Machine", "reverse", { aliases: ["hip adductions"] }),
  e("Calf Raise", "Legs", "Machine", "reverse", { aliases: ["calf raises", "standing calf raise"] }),
  e("Seated Calf Raise", "Legs", "Machine", "reverse"),
  e("Step-ups", "Legs", "Dumbbell", "standard"),

  // Shoulders
  e("Overhead Press", "Shoulders", "Barbell", "tensets", { aliases: ["ohp", "military press", "standing press"] }),
  e("Seated Dumbbell Shoulder Press", "Shoulders", "Dumbbell", "reverse", { aliases: ["dumbbell shoulder press"] }),
  e("Machine Shoulder Press", "Shoulders", "Machine", "reverse"),
  e("Behind The Neck Press", "Shoulders", "Barbell", "reverse", { aliases: ["behind the neck shoulder press"] }),
  e("Arnold Press", "Shoulders", "Dumbbell", "reverse"),
  e("Lateral Raise", "Shoulders", "Dumbbell", "reverse", { aliases: ["lateral raises", "side raises"] }),
  e("Cable Lateral Raise", "Shoulders", "Cable", "standard"),
  e("Rear Delt Fly", "Shoulders", "Dumbbell", "standard", { aliases: ["reverse fly"] }),
  e("Upright Row", "Shoulders", "Cable", "reverse", { aliases: ["cable upright rows", "upright rows"] }),
  e("Front Raise", "Shoulders", "Dumbbell", "standard"),

  // Arms
  e("Barbell Curl", "Biceps", "Barbell", "reverse", { aliases: ["barbell curls"] }),
  e("Dumbbell Curl", "Biceps", "Dumbbell", "reverse", { aliases: ["dumbbell curls", "bicep curls"] }),
  e("Hammer Curl", "Biceps", "Dumbbell", "reverse", { aliases: ["hammer curls"] }),
  e("Preacher Curl", "Biceps", "Machine", "reverse", { aliases: ["preacher curls"] }),
  e("Cable Curl", "Biceps", "Cable", "reverse", { aliases: ["cable curls"] }),
  e("Incline Dumbbell Curl", "Biceps", "Dumbbell", "reverse"),
  e("Reverse Grip Curl", "Biceps", "Barbell", "reverse", { aliases: ["reverse curls"] }),
  e("Tricep Pushdown", "Triceps", "Cable", "reverse", { aliases: ["tricep pushdowns", "triceps pushdown", "tricep pulldown", "tricep pulldowns", "reverse tricep pushdown"] }),
  e("Overhead Tricep Extension", "Triceps", "Cable", "reverse", { aliases: ["overhead tricep extensions"] }),
  e("Skullcrushers", "Triceps", "Barbell", "reverse", { aliases: ["skull crushers", "lying tricep extension"] }),
  e("Tricep Dips", "Triceps", "Bodyweight", "bodyweight"),
  e("Close Grip Push-ups", "Triceps", "Bodyweight", "bodyweight"),

  // Core
  e("Cable Crunch", "Core", "Cable", "reverse", { aliases: ["ab crunches", "cable crunches"] }),
  e("Hanging Leg Raise", "Core", "Bodyweight", "bodyweight", { aliases: ["leg raises"] }),
  e("Plank", "Core", "Bodyweight", "bodyweight"),
  e("Ab Wheel Rollout", "Core", "Bodyweight", "bodyweight", { aliases: ["ab wheel"] }),
  e("Russian Twist", "Core", "Bodyweight", "bodyweight"),
  e("Pallof Press", "Core", "Cable", "standard"),

  // Full body / conditioning
  e("Farmer's Carry", "Full Body", "Dumbbell", "standard", { aliases: ["farmers carry", "farmer's carries"] }),
  e("Kettlebell Swing", "Full Body", "Kettlebell", "standard", { aliases: ["kb swing"] }),
  e("Power Clean", "Full Body", "Barbell", "reverse"),
  e("Sled Push", "Full Body", "Machine", "standard"),
  e("Burpees", "Full Body", "Bodyweight", "bodyweight"),
]);

const normalize = (str) =>
  String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(\w+?)s\b/g, "$1") // crude singularization: "curls" -> "curl"
    .trim();

/** Find the library entry that best matches an exercise name (for category inference). */
export const matchLibraryExercise = (name) => {
  const n = normalize(name);
  if (!n) return null;
  let best = null;
  let bestScore = 0;
  for (const item of EXERCISE_LIBRARY) {
    const candidates = [item.name, ...(item.aliases || [])].map(normalize);
    for (const c of candidates) {
      let score = 0;
      if (c === n) score = 100;
      else if (n.includes(c)) score = 50 + c.length;
      else if (c.includes(n)) score = 30 + n.length;
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
  }
  return bestScore >= 34 ? best : null;
};

/** An exercise's muscle group. Biceps / Triceps saved as the category (2026 split) are Arms. */
export const getExerciseCategory = (exercise) => {
  const c = exercise?.category;
  if (c === "Biceps" || c === "Triceps" || c === "Arms") return "Arms";
  return c || matchLibraryExercise(exercise?.name)?.category || "Other";
};

/** True once the exercise has picked its own muscles (even none). */
export const hasOwnMuscles = (exercise) => Array.isArray(exercise?.muscles);

/** The muscles (subcategories) an exercise works, inside its group. [] = the group in general. */
export const getExerciseMuscles = (exercise) => {
  const group = getExerciseCategory(exercise);
  const subs = SUBCATEGORIES[group];
  if (!subs) return [];
  if (hasOwnMuscles(exercise)) return exercise.muscles.filter((m) => subs.includes(m));
  if (exercise?.category === "Biceps" || exercise?.category === "Triceps") return [exercise.category];
  const lib = matchLibraryExercise(exercise?.name);
  if (lib && lib.category === group) return lib.muscles || [];
  return inferMuscles(exercise?.name, group);
};

/** Search the library; returns entries sorted by relevance. */
export const searchLibrary = (query, category = null) => {
  const q = normalize(query);
  return EXERCISE_LIBRARY.filter((item) => !category || item.category === category)
    .map((item) => {
      if (!q) return { item, score: 1 };
      const names = [item.name, ...(item.aliases || [])].map(normalize);
      let score = 0;
      for (const c of names) {
        if (c === q) score = Math.max(score, 100);
        else if (c.startsWith(q)) score = Math.max(score, 60);
        else if (c.includes(q)) score = Math.max(score, 40);
        else if (q.split(" ").every((w) => c.includes(w))) score = Math.max(score, 20);
      }
      return { item, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || compareText(a.item.name, b.item.name))
    .map((r) => r.item);
};

/**
 * Your own exercises (or cycles) matching a search, best first: names starting with it
 * (or a word in them), then names containing it, then every word somewhere in the
 * name, then the muscle group. Same order as `list` within each. Empty query = `list`.
 * Every exercise search uses this, so they all find the same things.
 */
export const matchExercises = (list, query, groupOf = getExerciseCategory) => {
  const q = normalize(query).trim();
  if (!q) return list;
  const words = q.split(" ");
  const rank = (e) => {
    const n = normalize(e.name).trim();
    if (n.startsWith(q) || n.includes(` ${q}`)) return 0;
    if (n.includes(q)) return 1;
    if (words.every((w) => n.includes(w))) return 2;
    return normalize(groupOf(e)).includes(q) ? 3 : 4;
  };
  return list
    .map((e, i) => [rank(e), i, e])
    .filter(([r]) => r < 4)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([, , e]) => e);
};

/** True if the user already has an exercise matching this library entry. */
export const isAlreadyAdded = (libraryItem, exercises) => {
  const names = [libraryItem.name, ...(libraryItem.aliases || [])].map(normalize);
  return exercises.some((ex) => names.includes(normalize(ex.name)));
};

// ---------------------------------------------------------------------------
// Filters (My Exercises and the Exercise Library share them). Arms is split into
// Biceps and Triceps here, so a card doesn't need to say which.
export const FILTER_GROUPS = ["Back", "Biceps", "Chest", "Core", "Full Body", "Legs", "Shoulders", "Triceps"];
export const EQUIPMENT = [...new Set(EXERCISE_LIBRARY.map((x) => x.equipment))].sort();

/** The filter groups a library entry or one of your exercises is in (Arms -> Biceps / Triceps). */
export const filterGroupsOf = (x) => {
  const own = !x?.key; // library entries have a key; your exercises don't
  const group = own ? getExerciseCategory(x) : x.category;
  if (group !== "Arms") return [group];
  const muscles = own ? getExerciseMuscles(x) : x.muscles || [];
  return muscles.length ? muscles : [splitArms(x?.name)];
};

/** The equipment you can pick for an exercise; anything else is your own word ("Custom"). */
export const EQUIPMENT_CHOICES = ["Barbell", "Dumbbell", "Kettlebell", "Cable", "Bodyweight"];

// Best guess from a name with no library match (dumbbell / machine versions before barbell words)
const GUESS_EQUIPMENT = [
  [/(dumbbell|\bdbs?\b)/i, "Dumbbell"],
  [/(kettlebell|\bkb\b)/i, "Kettlebell"],
  [/cable/i, "Cable"],
  [/(machine|smith|leg press|hack squat|sled)/i, "Machine"],
  [/(bodyweight|push-?ups?|pull-?ups?|chin-?ups?|\bdips?\b|burpee|plank|lunges?)/i, "Bodyweight"],
  [/(barbell|bench|deadlift|\brdl\b|squat|military|overhead press|\bohp\b|pendlay|power clean|snatch|good ?morning)/i, "Barbell"],
];
export const guessEquipment = (name) => matchLibraryExercise(name)?.equipment || GUESS_EQUIPMENT.find(([re]) => re.test(name || ""))?.[1] || "Other";

/** Equipment for a library entry, or one of your exercises (saved, else guessed from its name). */
export const equipmentOf = (x) => (x?.key ? x.equipment : x?.equipment || guessEquipment(x?.name));

/** Does it pass these filters? Empty sets let everything through. */
export const passesFilters = (x, { groups, equipment }) =>
  (!groups?.size || filterGroupsOf(x).some((g) => groups.has(g))) && (!equipment?.size || equipment.has(equipmentOf(x)));

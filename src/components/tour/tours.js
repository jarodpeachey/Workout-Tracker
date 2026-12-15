// The guided tours (see TourProvider). Targets are data-tour attributes on the
// real screens, so the tour points at what you actually tap.

const card = (name) => `[data-tour-card="${name}"]`;
const dialog = (label) => `[role="dialog"][aria-label="${label}"]`;
const hasBench = (h) => h.hasExercise("Bench Press");
const futureScheduled = (h) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Object.values(h.schedule || {}).some((r) => r?.workout_id && new Date(`${r.date || r.id}T12:00:00`) >= today);
};

const SETUP = [
  {
    id: "welcome",
    route: "/",
    center: true,
    title: "Welcome to Project 1,000",
    body: "Three quick steps: add exercises, build a workout, schedule it. Skip any time.",
    actions: [{ label: "Let's go", primary: true }],
    skipLabel: "Skip setup",
  },

  // ---- Tab 1: Exercises -----------------------------------------------------
  {
    id: "ex-add",
    section: "Exercises",
    route: "/exercises",
    target: '[data-tour="add-exercise"]',
    advance: "click",
    skipIf: hasBench,
    title: "Start with Bench Press",
    body: "Every lift you do, with its format and max. Tap Add.",
  },
  {
    id: "ex-pick",
    section: "Exercises",
    target: '[data-tour="lib-Bench Press"]',
    until: (h) => h.exists('[data-tour="ex-format"]'),
    skipIf: hasBench,
    title: "Pick Bench Press",
    body: "100+ exercises with sensible defaults. Search, or type a name to make your own.",
    hint: "Tap Bench Press.",
  },
  {
    id: "ex-format",
    section: "Exercises",
    target: '[data-tour="ex-format"]',
    skipIf: hasBench,
    title: "Choose a format",
    body: "The format decides your sets. UFpwrLifter ramps to a heavy single; Reverse Pyramid starts heavy; 5x5, Pyramid and Standard 3 Sets are the classics. Every weight is worked out from one number.",
  },
  {
    id: "ex-weight",
    section: "Exercises",
    target: '[data-tour="ex-weight"]',
    skipIf: hasBench,
    title: "Enter your weight",
    body: "Type your max for this format. Don't know it? Tap the estimate link.",
  },
  {
    id: "ex-rest",
    section: "Exercises",
    target: '[data-tour="ex-rest"]',
    skipIf: hasBench,
    title: "Set the rest timer",
    body: "Rest between working sets. It starts when you check off a set.",
  },
  {
    id: "ex-save",
    section: "Exercises",
    target: '[data-tour="ex-save"]',
    until: hasBench,
    skipIf: hasBench,
    title: "Save it",
    body: "Bench Press is ready to use in a workout.",
    hint: "Tap Save.",
  },
  {
    id: "card-open",
    section: "Exercises",
    route: "/exercises",
    target: `[data-tour="card-Bench Press"]`,
    until: (h) => h.exists(`[data-tour="card-Bench Press"][aria-expanded="true"]`),
    title: "Open Bench Press",
    body: "Tap an exercise to change anything about it later.",
    hint: "Tap Bench Press.",
  },
  {
    id: "card-tabs",
    section: "Exercises",
    target: `${card("Bench Press")} [role="tablist"]`,
    title: "Plan, Sets and Setup",
    body: "Plan: your max and sets. Sets: change any set. Setup: rest, variations and more.",
  },
  {
    id: "sets-tab",
    section: "Exercises",
    target: `${card("Bench Press")} [data-tour="tab-sets"]`,
    advance: "click",
    title: "Customize your sets",
    body: "Open the Sets tab.",
  },
  {
    id: "sets-panel",
    section: "Exercises",
    target: `${card("Bench Press")} [role="tabpanel"]`,
    title: "Make the sets yours",
    body: "Change any set's reps, % or weight. Changed sets are highlighted.",
  },
  {
    id: "setup-tab",
    section: "Exercises",
    target: `${card("Bench Press")} [data-tour="tab-setup"]`,
    advance: "click",
    title: "Variations live in Setup",
    body: "Open the Setup tab.",
  },
  {
    id: "variation-add",
    section: "Exercises",
    target: `${card("Bench Press")} [data-tour="add-variation"]`,
    advance: "click",
    optional: true,
    title: "Add a variation",
    body: "Another way to train the lift, with its own weight, sets and rest.",
  },
  {
    id: "variation-dialog",
    section: "Exercises",
    target: dialog("Add a variation"),
    until: (h) => !h.exists(dialog("Add a variation")),
    title: "Pick its format and numbers",
    body: "Pick a format, then its weight, sets and rest. Cancel if you don't need one yet.",
    hint: "Add the variation, or Cancel.",
  },
  {
    id: "big3",
    section: "Exercises",
    center: true,
    skipIf: (h) => h.hasExercise("Squat") && h.hasExercise("Deadlift"),
    title: "Now Squat and Deadlift?",
    body: "Bench, squat and deadlift make your Big 3 total. Add them now, or skip.",
    actions: [
      { label: "Skip for now", to: "wk-new" },
      { label: "Add them", primary: true },
    ],
  },
  {
    id: "squat",
    section: "Exercises",
    route: "/exercises?add=Squat",
    target: dialog("Squat"),
    until: (h) => h.hasExercise("Squat"),
    skipIf: (h) => h.hasExercise("Squat"),
    optional: true,
    title: "Set up Squat",
    body: "Pick its format and enter your max, then Save.",
    hint: "Save Squat to continue.",
  },
  {
    id: "deadlift",
    section: "Exercises",
    route: "/exercises?add=Deadlift",
    target: dialog("Deadlift"),
    until: (h) => h.hasExercise("Deadlift"),
    skipIf: (h) => h.hasExercise("Deadlift"),
    optional: true,
    title: "Set up Deadlift",
    body: "Same again: format, max, Save.",
    hint: "Save Deadlift to continue.",
  },

  // ---- Tab 2: Workouts ------------------------------------------------------
  {
    id: "wk-new",
    section: "Workouts",
    route: "/workouts",
    target: '[data-tour="new-workout"]',
    advance: "click",
    title: "Build a workout",
    body: "A workout is a list of exercises, like Push. Tap New workout.",
  },
  {
    id: "wk-name",
    section: "Workouts",
    target: "#wk-name",
    title: "Name it",
    body: "Something you'll recognize on the schedule: Push, Upper A, Monday…",
  },
  {
    id: "wk-pick",
    section: "Workouts",
    target: '[data-tour="wk-picker"]',
    canNext: (h) => h.exists('[data-tour="wk-selected"] li'),
    waitHint: "Add at least one exercise.",
    title: "Add exercises",
    body: "Tap an exercise to add it. They run in the order you add them.",
  },
  {
    id: "wk-order",
    section: "Workouts",
    target: '[data-tour="wk-selected"]',
    title: "Your workout, in order",
    body: "Drag to reorder. Pick a variation if there is one; 1RM turns on a max test.",
  },
  {
    id: "wk-save",
    section: "Workouts",
    target: '[data-tour="wk-save"]',
    until: (h) => h.workouts.length > 0 && !h.exists(dialog("New workout")),
    title: "Create it",
    hint: "Tap Create workout.",
  },

  // ---- Tab 3: Schedule ------------------------------------------------------
  {
    id: "sch-week",
    section: "Schedule",
    route: "/schedule",
    target: ['[role="dialog"][aria-label^="Workout for"]', '[data-tour="week-grid"]'],
    canNext: futureScheduled,
    waitHint: "Put a workout on at least one day.",
    title: "Plan your week",
    body: "Tap each day you train and pick a workout; the rest are rest days. Repeat this week copies it to the next weeks.",
  },
  {
    id: "sch-views",
    section: "Schedule",
    target: '[role="tablist"][aria-label="Schedule view"]',
    until: (h) => h.exists('[data-tour="day-view"]'),
    title: "Week and Day views",
    body: "Week is your plan. Day is one day's workout, set by set. Tap Day.",
    hint: "Tap Day.",
  },
  {
    id: "sch-day",
    section: "Schedule",
    target: '[data-tour="day-view"]',
    title: "Your day, set by set",
    body: "Today's weights, set by set. Check off sets, update weights or turn on deload.",
  },
  {
    id: "sch-start",
    section: "Schedule",
    target: '[data-tour="start-live"]',
    interactive: false,
    title: "Start a workout",
    body: "At the gym, tap Start. Live shows one set at a time; switch to Standard for the list."
  },
  {
    id: "done",
    route: "/",
    center: true,
    title: "You're all set",
    body: "You're set up. Replay this guide from Settings.",
    actions: [{ label: "Finish", primary: true, to: "end" }],
    skipLabel: "Close",
  },
];

// First real workout: reorder, then the live view
const FIRST_WORKOUT = [
  {
    id: "fw-intro",
    center: true,
    title: "Your first workout",
    body: "Quick tour of the workout screen. Takes 30 seconds.",
    actions: [{ label: "Show me", primary: true }],
    skipLabel: "Skip",
  },
  {
    id: "fw-reorder",
    target: '[data-tour="day-grip"]',
    title: "Change the order",
    body: "Machine taken? Drag to reorder today's exercises.",
  },
  {
    id: "fw-start",
    target: '[data-tour="start-live"]',
    advance: "click",
    title: "Start",
    body: "Tap Start. The workout timer starts now.",
  },
  {
    id: "fw-current",
    target: '[data-tour="live-active"]',
    title: "Your next set",
    body: "The big line is the set you're on: weight × reps. Done sets fade and scroll up; upcoming ones wait below.",
  },
  {
    id: "fw-complete",
    target: '[data-tour="live-complete"]',
    interactive: false,
    title: "Finish a set",
    body: "Tap Set complete when you rack the bar. Rest starts, then the next set.",
  },
  {
    id: "fw-sets",
    target: '[data-tour="live-sets"]',
    title: "Move around your sets",
    body: "Scroll to look ahead. Tap a set to check it off or un-check it (in order). Finished exercises fold up; tap one to open it again, and Jump to current set brings you back.",
  },
  {
    id: "fw-undo",
    target: '[aria-label="Undo last set"]',
    interactive: false,
    title: "Undo",
    body: "Tapped too soon? This un-checks your last set. Have a good workout.",
    actions: [{ label: "Let's lift", primary: true, to: "end" }],
    skipLabel: "Close",
  },
];

export const TOURS = {
  setup: { steps: SETUP },
  firstWorkout: { steps: FIRST_WORKOUT },
};

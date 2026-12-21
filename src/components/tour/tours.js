// The guided tours (see TourProvider). Targets are data-tour attributes on the
// real screens, so the tour points at what you actually tap.

const dialog = (label) => `[role="dialog"][aria-label="${label}"]`;
// The add-exercise sheet: its title starts as "Add exercise", then becomes the exercise's name
const SHEET = '[role="dialog"]:not([aria-label="Setup guide"])';
const PICKER = '[role="dialog"][aria-label^="Workout for"]';
const futureScheduled = (h) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Object.values(h.schedule || {}).some((r) => r?.workout_id && new Date(`${r.date || r.id}T12:00:00`) >= today);
};

// Setup: as few steps as possible. Each one opens the real screen and moves on
// by itself once you've done the thing (h.atStart: the counts when the step began).
const SETUP = [
  {
    id: "welcome",
    route: "/",
    center: true,
    brand: true,
    title: "Welcome to Project 1,000",
    body: "Three quick steps: add an exercise, build a workout, plan your week.",
    actions: [{ label: "Let's go", primary: true }],
    skipLabel: "Skip setup",
  },
  {
    id: "ex-add",
    section: "Exercise",
    route: "/exercises?add=&cat=Chest",
    target: SHEET,
    spot: '[data-tour="lib-Bench Press"]',
    until: (h) => h.exists('[data-tour="ex-format"]'),
    optional: true,
    title: "Add an exercise",
    body: "Start with Bench Press. Tap it.",
    hint: "Tap Bench Press.",
  },
  {
    id: "ex-format",
    section: "Exercise",
    target: '[data-tour="ex-format"]',
    until: (h) => h.exists('[data-tour="ex-format"][data-chosen]'),
    optional: true,
    title: "Choose a format",
    body: "The format decides your sets and reps. Pick one of these three. You can build your own later in Settings.",
    hint: "Pick a format to continue.",
  },
  {
    id: "ex-save",
    section: "Exercise",
    target: SHEET,
    spot: '[data-tour="ex-weight"]',
    until: (h) => h.exercises.length > h.atStart.exercises && !h.exists(SHEET),
    optional: true,
    title: "Enter your max, then Save",
    body: "Every set's weight is worked out from this one number.",
    hint: "Save to continue.",
  },
  {
    id: "wk-new",
    section: "Workout",
    route: "/workouts?new=1",
    target: dialog("New workout"),
    until: (h) => h.workouts.length > h.atStart.workouts && !h.exists(dialog("New workout")),
    optional: true,
    title: "Build a workout",
    body: "Name it (Push, Day 1…) and tap exercises to add them, in the order you'll do them.",
    hint: "Tap Create to continue.",
  },
  {
    // Today's box, then the first workout in the picker, then Next: one glow and one arrow at a time
    id: "sch-week",
    section: "Schedule",
    route: "/schedule",
    target: (h) => (futureScheduled(h) ? null : h.exists(PICKER) ? `${PICKER} [data-tour="pick-workout"]` : '[data-tour="today"]'),
    arrow: (h) => (futureScheduled(h) ? '[data-tour="tour-next"]' : h.exists(PICKER) ? `${PICKER} [data-tour="pick-workout"]` : '[data-tour="today"]'),
    canNext: futureScheduled,
    waitHint: "Put a workout on today to continue.",
    title: "Plan your week",
    body: "Tap Today and pick your workout. Days without one are rest days.",
  },
  {
    id: "done",
    route: "/",
    center: true,
    brand: true,
    title: "You're all set",
    body: "On a training day, open it and tap Start: your weights are ready, set by set. Replay this guide from Settings.",
    actions: [{ label: "Finish", primary: true, to: "end" }],
    skipLabel: "Close",
  },
];

// First real workout: reorder, Start, then checking off sets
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
    target: '[data-tour="start-workout"]',
    advance: "click",
    title: "Start",
    body: "Tap Start. The workout timer starts now.",
  },
  {
    id: "fw-next",
    target: '[data-tour="next-set"]',
    interactive: false,
    title: "Your next set",
    body: "The highlighted set is next. Check it off when you rack the bar: rest starts and the list moves on. Sets go in order.",
    actions: [{ label: "Let's lift", primary: true, to: "end" }],
    skipLabel: "Close",
  },
];

export const TOURS = {
  setup: { steps: SETUP },
  firstWorkout: { steps: FIRST_WORKOUT },
};

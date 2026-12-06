// Live workout view, full-screen rest timer, week range, and the 004 fallback.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, simulateLegacySchema, loadSandboxFixture } from "../sandbox/fakeSupabase";

// Day-view exercise cards start collapsed (except the one you're on); open one by name.
const openExercise = async (name) => {
  const section = (await screen.findByRole("heading", { name, level: 5 }, { timeout: 4000 })).closest("section");
  const toggle = within(section).queryByRole("button", { name: `Show sets for ${name}` });
  if (toggle) fireEvent.click(toggle);
  return section;
};


const hasSeed = fs.existsSync(path.resolve(__dirname, "../sandbox/seed.local.json"));

const renderAt = (route) => {
  window.history.pushState({}, "", route);
  return render(
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  );
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T10:00:00"));
  localStorage.clear();
  sessionStorage.clear();
  resetSandbox();
});
afterEach(() => {
  cleanup();
  simulateLegacySchema(false);
  vi.useRealTimers();
});

describe.skipIf(!hasSeed)("live workout (real account)", () => {
  it("day view: exercises are expandable cards showing partial and complete", async () => {
    renderAt("/schedule?view=daily");
    const squat = await openExercise("Squat");
    const sections = [...document.querySelectorAll("section[data-status]")];
    const next = sections[sections.indexOf(squat) + 1];
    const nextName = within(next).getByRole("heading", { level: 5 }).textContent;
    // Only the exercise you're on starts open
    expect(squat.dataset.status).toBe("todo");
    expect(within(squat).getByRole("button", { name: "Hide sets for Squat" }).getAttribute("aria-expanded")).toBe("true");
    expect(within(next).getByRole("button", { name: `Show sets for ${nextName}` })).toBeTruthy();
    expect(within(next).queryAllByRole("checkbox")).toHaveLength(0);

    // One set done -> partial
    const boxes = within(squat).getAllByRole("checkbox");
    fireEvent.click(boxes[0]);
    expect(squat.dataset.status).toBe("partial");
    expect(within(squat).getByText(`1/${boxes.length} sets`)).toBeTruthy();

    // All sets done -> complete, folds away, and the next exercise opens
    boxes.slice(1).forEach((b) => fireEvent.click(b));
    await waitFor(() => expect(squat.dataset.status).toBe("complete"));
    expect(within(squat).getByText("Complete")).toBeTruthy();
    expect(within(squat).queryAllByRole("checkbox")).toHaveLength(0);
    expect(within(next).getByRole("button", { name: `Hide sets for ${nextName}` })).toBeTruthy();

    // A finished card can still be reopened
    fireEvent.click(within(squat).getByRole("button", { name: "Show sets for Squat" }));
    expect(within(squat).getAllByRole("checkbox").every((b) => b.checked)).toBe(true);
  });

  it("dashboard Start opens the lyrics-style view; Set complete starts a full-screen rest timer showing what's next", async () => {
    renderAt("/");
    fireEvent.click(await screen.findByRole("button", { name: /start workout/i }, { timeout: 4000 }));
    const live = await screen.findByRole("dialog", { name: "Monday — live workout" }, { timeout: 4000 });
    expect(within(live).getByRole("heading", { name: "Squat" })).toBeTruthy();
    // Active line = first warm-up
    const active = within(live).getAllByRole("listitem").find((li) => li.getAttribute("aria-current") === "step");
    expect(active.textContent).toMatch(/80 lbs × 10/);

    fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    const rest = await screen.findByRole("dialog", { name: "Warm-up rest" });
    expect(within(rest).getByText("Up next")).toBeTruthy();
    expect(within(rest).getByText("Squat")).toBeTruthy();
    expect(within(rest).getByText(/Set 2 of 7 · Warm-up/)).toBeTruthy();
    expect(rest.querySelector("[data-up-next]").textContent).toMatch(/135 lbs\s*× 10/);
    expect(within(rest).getByRole("timer").textContent).toMatch(/0:4[45]/);

    // While resting, the view stays on the set just finished (checked off)…
    const focused = () => within(live).getAllByRole("listitem").find((li) => li.getAttribute("aria-current") === "step");
    expect(focused().textContent).toMatch(/80 lbs × 10/);
    expect(focused().querySelector("button").getAttribute("aria-label")).toMatch(/, done$/);
    expect(JSON.parse(localStorage.getItem("workout-2026-11-30-8e024dd8-e6c9-4d78-9c78-ef1555088d9c"))["e0f1e92c-fb1b-41ec-8097-f5376d641dac-0"]).toBe(true);

    // Minimize to a pill, then skip
    fireEvent.click(within(rest).getByRole("button", { name: "Minimize rest timer" }));
    // …and scrolls on to the next set once the full-screen rest is out of the way
    await waitFor(() => expect(focused().textContent).toMatch(/135 lbs × 10/));
    const pill = screen.getByRole("timer", { name: /Warm-up rest/ });
    fireEvent.click(within(pill.parentElement).getByRole("button", { name: "Dismiss rest timer" }));
    expect(screen.queryByRole("timer", { name: /Warm-up rest/ })).toBeNull();
  });

  it("heavy triple gets heavy rest; Update weight works from the live view", async () => {
    renderAt("/schedule?view=daily&live=1");
    const live = await screen.findByRole("dialog", { name: "Monday — live workout" }, { timeout: 4000 });
    // Complete the 3 Squat warm-ups, then the 220 x 3 top set
    for (let i = 0; i < 4; i++) fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    expect(await screen.findByRole("dialog", { name: "Heavy rest" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Skip rest" }));

    fireEvent.click(within(live).getByRole("button", { name: /Update weight/ }));
    const input = await screen.findByLabelText(/1 Rep Max/);
    fireEvent.change(input, { target: { value: "255" } });
    fireEvent.click(screen.getByRole("button", { name: "Save 1RM" }));
    await waitFor(() => expect(within(live).getByText(/1RM 255 lbs/)).toBeTruthy());
  });

  it("shows the time estimate and renamed Update weight button in the day view", async () => {
    renderAt("/schedule?view=daily");
    expect(await screen.findByText(/0\/\d+ sets · ~\d/, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText(/done ≈/)).toBeTruthy();
    await openExercise("Leg Extension");
    expect(screen.getByRole("button", { name: "Update weight for Leg Extension" })).toBeTruthy();
  });

  it("warm-up sets can be customized per exercise", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Leg Extension", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    fireEvent.click(within(card).getByRole("tab", { name: "Sets" }));
    const group = within(card).getByRole("group", { name: "Warm-up sets" });
    expect(within(group).getByText("3")).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "Fewer warm-up sets" }));
    await waitFor(() => expect(sandboxTable("exercises").find((e) => e.name === "Leg Extension").warmup_sets).toBe(2));
    // 2 warm-ups follow the warm-up scheme: 10 reps at 50% of the first working set (105 lbs of 210)
    fireEvent.click(within(card).getByRole("tab", { name: "Plan" }));
    await waitFor(() => expect(within(card).getAllByRole("listitem")[0].textContent).toMatch(/105 lbs × 10/));
  });

  it("rest timer picker has light / medium / heavy with a suggestion", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Bench Press", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    fireEvent.click(within(card).getByRole("tab", { name: "Setup" }));
    const picker = within(card).getByRole("radiogroup", { name: "Rest timer" });
    expect(within(picker).getAllByRole("radio").map((r) => r.textContent.replace(/[0-9:]+$/, ""))).toEqual(["Light", "Medium", "Heavy"]);
    expect(within(picker).getByRole("radio", { name: /Medium/ }).getAttribute("aria-checked")).toBe("true");
    expect(within(card).getByText(/· suggested\./)).toBeTruthy();
  });

  it("schedule shows 5 weeks back and 5 ahead, no further", async () => {
    renderAt("/schedule");
    const next = await screen.findByRole("button", { name: "Next week" }, { timeout: 4000 });
    for (let i = 0; i < 5; i++) fireEvent.click(next);
    expect(next.disabled).toBe(true);
    expect(screen.getByRole("heading", { name: /Jan 4/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to this week" }));
    const prev = screen.getByRole("button", { name: "Previous week" });
    for (let i = 0; i < 5; i++) fireEvent.click(prev);
    expect(prev.disabled).toBe(true);
    expect(screen.getByRole("heading", { name: /Oct 26/ })).toBeTruthy();
  });

  it("settings has four rest tiers and a vibrate switch", async () => {
    renderAt("/settings#timers");
    const timers = await screen.findByRole("region", { name: "Rest timers" }, { timeout: 4000 });
    for (const label of ["Warm-up rest", "Light rest", "Medium rest", "Heavy rest"]) expect(within(timers).getByLabelText(label)).toBeTruthy();
    expect(within(timers).getByLabelText("Medium rest").value).toBe("180");
    expect(within(timers).getByRole("checkbox", { name: /Vibrate for the last 3 seconds/ }).checked).toBe(true);
  });

  it("before migration 004: medium rest and warm-up counts are kept on the device, then synced", async () => {
    simulateLegacySchema("pre004");
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Leg Extension", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    fireEvent.click(within(card).getByRole("tab", { name: "Setup" }));
    fireEvent.click(within(card).getByRole("radio", { name: /Medium/ }));
    fireEvent.click(within(card).getByRole("tab", { name: "Sets" }));
    fireEvent.click(within(card).getByRole("button", { name: "More warm-up sets" }));
    expect(await screen.findByText(/saved on this device only/, {}, { timeout: 4000 })).toBeTruthy();
    const row = () => sandboxTable("exercises").find((e) => e.name === "Leg Extension");
    expect(row().rest_timer).not.toBe("medium");
    expect(row().warmup_sets ?? null).toBeNull();
    // Format changes still save normally (001 columns exist)
    expect(screen.queryByText(/exercise formats, rest timers & custom %/)).toBeNull();
    cleanup();

    simulateLegacySchema(false); // migration 004 runs
    renderAt("/");
    await waitFor(() => expect(row().rest_timer).toBe("medium"), { timeout: 4000 });
    await waitFor(() => expect(row().warmup_sets).toBe(4), { timeout: 4000 }); // columns sync independently
  });
});

describe("no rest timer once the workout is done", () => {
  const U = "22222222-2222-2222-2222-222222222222";
  it("finishing the last set opens Finish, not a timer", async () => {
    loadSandboxFixture({
      user: { id: U, email: "short@example.com", created_at: "2026-01-01T00:00:00Z" },
      tables: {
        profiles: [{ id: U, settings: { onboardedAt: "2026-01-01" } }],
        exercises: [{ id: "p", user_id: U, name: "Pullups", format_id: "bodyweight", bodyweight: true, same_weight: false, set_notes: "to failure" }],
        workouts: [{ id: "w", user_id: U, name: "Quick", exerciseIds: ["p"], format_overrides: {} }],
        schedules: [{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false }],
      },
    });
    renderAt("/schedule?view=daily&live=1");
    const live = await screen.findByRole("dialog", { name: "Quick — live workout" }, { timeout: 4000 });
    fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    expect(await screen.findByRole("dialog", { name: /rest$/ })).toBeTruthy();
    fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    // Last set: the timer closes and the finish prompt appears instead
    expect(await screen.findByText("Done with your workout?")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: /rest$/ })).toBeNull();
    expect(screen.queryByRole("timer")).toBeNull();
  });
});

describe("workout in progress + timing", () => {
  const U = "33333333-3333-3333-3333-333333333333";
  const fixture = (schedule, settings = {}) =>
    loadSandboxFixture({
      user: { id: U, email: "timing@example.com", created_at: "2026-01-01T00:00:00Z" },
      tables: {
        profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false, ...settings } }],
        exercises: [{ id: "p", user_id: U, name: "Pullups", format_id: "bodyweight", bodyweight: true, same_weight: false }],
        workouts: [{ id: "w", user_id: U, name: "Quick", exerciseIds: ["p"], format_overrides: {} }],
        schedules: [{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false, ...schedule }],
      },
    });

  it("checking a set starts the clock and shows a bar on other pages", async () => {
    fixture({});
    renderAt("/schedule?view=daily");
    const box = await screen.findByRole("checkbox", { name: "Set 1 of Pullups" }, { timeout: 4000 });
    // No bar on the Schedule page itself
    fireEvent.click(box);
    expect(document.querySelector("[data-active-workout]")).toBeNull();
    await waitFor(() => expect(sandboxTable("schedules")[0].started_at).toBeTruthy());
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Home" }));
    const open = await screen.findByRole("button", { name: /Workout in progress: Quick, 1 of 3 sets/ });
    expect(open.getAttribute("aria-label")).toMatch(/Next: Pullups/);
    fireEvent.click(screen.getByRole("button", { name: "Resume live workout" }));
    expect(await screen.findByRole("dialog", { name: "Quick — live workout" })).toBeTruthy();
  });

  it("live view: Edit exercise opens the same exercise card", async () => {
    fixture({});
    renderAt("/schedule?view=daily&live=1");
    const live = await screen.findByRole("dialog", { name: "Quick — live workout" }, { timeout: 4000 });
    fireEvent.click(within(live).getByRole("button", { name: "Edit Pullups" }));
    const sheet = await screen.findByRole("dialog", { name: "Edit exercise" });
    expect(within(sheet).getByRole("heading", { name: "Pullups", level: 4 })).toBeTruthy();
    expect(within(sheet).getByRole("tab", { name: "Sets" })).toBeTruthy();
    // Done closes it and you are back on the workout
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit exercise" })).toBeNull());
    expect(screen.getByRole("dialog", { name: "Quick — live workout" })).toBeTruthy();
  });

  it("live view: finished exercises fold to one line; tap to open, Jump to current set folds them back", async () => {
    loadSandboxFixture({
      user: { id: U, email: "fold@example.com", created_at: "2026-01-01T00:00:00Z" },
      tables: {
        profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false } }],
        exercises: [
          { id: "p", user_id: U, name: "Pullups", format_id: "bodyweight", bodyweight: true, same_weight: false },
          { id: "d", user_id: U, name: "Dips", format_id: "bodyweight", bodyweight: true, same_weight: false },
        ],
        workouts: [{ id: "w", user_id: U, name: "Quick", exerciseIds: ["p", "d"], format_overrides: {} }],
        schedules: [{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false }],
      },
    });
    renderAt("/schedule?view=daily&live=1");
    const live = await screen.findByRole("dialog", { name: "Quick — live workout" }, { timeout: 4000 });
    for (let i = 0; i < 3; i++) fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    const folded = await within(live).findByRole("button", { name: "Pullups: done, 3 sets. Show sets" });
    expect(within(live).queryByRole("button", { name: /^Set 1: .*, done$/ })).toBeNull();
    expect(within(live).queryByRole("button", { name: "Jump to current set" })).toBeNull();
    // Open it: its sets are back, and you can jump back to the set you are on
    fireEvent.click(folded);
    expect(within(live).getAllByRole("button", { name: /^Set \d: .*, done$/ })).toHaveLength(3);
    fireEvent.click(within(live).getByRole("button", { name: "Jump to current set" }));
    expect(within(live).getByRole("button", { name: "Pullups: done, 3 sets. Show sets" })).toBeTruthy();
    expect(within(live).queryByRole("button", { name: "Jump to current set" })).toBeNull();
  });

  it("the rest timer comes with you when you leave the workout, and back", async () => {
    fixture({}, { restTimerAuto: true });
    renderAt("/schedule?view=daily");
    fireEvent.click(await screen.findByRole("checkbox", { name: "Set 1 of Pullups" }, { timeout: 4000 }));
    expect(await screen.findByRole("timer", { name: /rest/i })).toBeTruthy();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Home" }));
    const bar = await screen.findByRole("button", { name: /Workout in progress/ });
    const row = bar.closest("[data-active-workout]").querySelector("[data-rest-row]");
    expect(row.getAttribute("aria-label")).toMatch(/rest: [0-9]:[0-9][0-9] left/i);
    // Back to the workout: the same rest is still running, as the pill
    fireEvent.click(bar);
    expect(await screen.findByRole("button", { name: "Expand rest timer" })).toBeTruthy();
    expect(document.querySelector("[data-active-workout]")).toBeNull();
  });

  it("live view: View plates on the next barbell set", async () => {
    loadSandboxFixture({
      user: { id: U, email: "plates@example.com", created_at: "2026-01-01T00:00:00Z" },
      tables: {
        profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false } }],
        exercises: [{ id: "b", user_id: U, name: "Bench Press", format_id: "standard", same_weight_value: 135 }],
        workouts: [{ id: "w", user_id: U, name: "Bench", exerciseIds: ["b"], format_overrides: {} }],
        schedules: [{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false }],
      },
    });
    renderAt("/schedule?view=daily&live=1");
    const live = await screen.findByRole("dialog", { name: "Bench — live workout" }, { timeout: 4000 });
    expect(within(live).getAllByRole("button", { name: /View plates/ })).toHaveLength(1);
    fireEvent.click(within(live).getByRole("button", { name: /View plates/ }));
    expect(await screen.findByTestId("barbell-graphic")).toBeTruthy();
  });

  it("a finished workout shows how long it took", async () => {
    fixture({ completed: true, started_at: "2026-11-30T09:00:00Z", completed_at: "2026-11-30T10:05:00Z" });
    renderAt("/schedule?view=daily");
    expect(await screen.findByText(/Took 1h 05m/, {}, { timeout: 4000 })).toBeTruthy();
    expect(document.querySelector("[data-active-workout]")).toBeNull();
  });
});

// Working out on the day view: Start, the next set, rest timers, week range.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard } from "./startWorkout";
import App from "../App";
import { resetSandbox, sandboxTable, simulateLegacySchema, loadSandboxFixture } from "../sandbox/fakeSupabase";

/** The highlighted set you are on. */
const nextSet = () => document.querySelector("[data-next-set]");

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

describe.skipIf(!hasSeed)("working out (real account)", () => {
  it("day view: exercises are expandable cards showing partial and complete", async () => {
    renderAt("/schedule?view=daily");
    const squat = await openExercise("Squat");
    const sections = [...document.querySelectorAll("section[data-status]")];
    const next = sections[sections.indexOf(squat) + 1];
    const nextName = within(next).getByRole("heading", { level: 5 }).textContent;
    // Only the exercise you're on is open, and it can't fold
    expect(squat.dataset.status).toBe("todo");
    expect(within(squat).getAllByRole("checkbox").length).toBeGreaterThan(0);
    expect(within(squat).queryByRole("button", { name: /sets for Squat/ })).toBeNull();
    expect(within(next).getByRole("button", { name: `Show sets for ${nextName}` })).toBeTruthy();
    expect(within(next).queryAllByRole("checkbox")).toHaveLength(0);

    // One set done -> partial
    await startStandard();
    const boxes = within(squat).getAllByRole("checkbox");
    fireEvent.click(boxes[0]);
    expect(squat.dataset.status).toBe("partial");
    expect(within(squat).getByText(`1/${boxes.length} sets`)).toBeTruthy();

    // All sets done -> complete, folds away, and the next exercise opens
    boxes.slice(1).forEach((b) => fireEvent.click(b));
    await waitFor(() => expect(squat.dataset.status).toBe("complete"));
    expect(within(squat).getByText("Complete")).toBeTruthy();
    expect(within(squat).queryAllByRole("checkbox")).toHaveLength(0);
    expect(within(next).getAllByRole("checkbox").length).toBeGreaterThan(0);
    expect(within(next).queryByRole("button", { name: `Hide sets for ${nextName}` })).toBeNull();

    // A finished card can still be reopened
    fireEvent.click(within(squat).getByRole("button", { name: "Show sets for Squat" }));
    expect(within(squat).getAllByRole("checkbox").every((b) => b.checked)).toBe(true);
  });

  it("Home opens the day; Start starts it and highlights the next set; checking it off starts the rest timer", async () => {
    renderAt("/");
    fireEvent.click(await screen.findByRole("button", { name: /view workout/i }, { timeout: 15000 }));
    // Opening the day doesn't start anything: Start does
    expect(sandboxTable("schedules").find((r) => (r.date || r.id) === "2026-11-30").started_at ?? null).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "Workout mode" })).toBeNull(); // one view, no live mode
    fireEvent.click(await screen.findByRole("button", { name: /^Start$/ }, { timeout: 4000 }));
    // The next set is highlighted: the first one (no warm-up sets: people warm up on their own)
    await waitFor(() => expect(nextSet()?.textContent).toMatch(/220 lbs × 3/));
    expect(nextSet().getAttribute("aria-current")).toBe("step");

    fireEvent.click(within(nextSet()).getByRole("checkbox"));
    expect(JSON.parse(localStorage.getItem("workout-2026-11-30-8e024dd8-e6c9-4d78-9c78-ef1555088d9c"))["e0f1e92c-fb1b-41ec-8097-f5376d641dac-0"]).toBe(true);
    // The highlight moves on, and the heavy rest opens showing the next set
    await waitFor(() => expect(nextSet().textContent).toMatch(/200 lbs × 6/));
    const rest = await screen.findByRole("dialog", { name: "Heavy rest" });
    expect(within(rest).getByRole("timer", { name: /Heavy rest: \d:\d\d left/ })).toBeTruthy();
    expect(within(rest).getByText(/Set 2 of 4 · Back-off/)).toBeTruthy();
    expect(rest.querySelector("[data-up-next]").textContent).toMatch(/200 lbs\s*× 6/);
    fireEvent.click(within(rest).getByRole("button", { name: /Skip/ }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Heavy rest" })).toBeNull());
  }, 30000);

  it("the weight (Hit it?) and Edit exercise work mid-workout", async () => {
    renderAt("/schedule?view=daily");
    await startStandard();
    const squat = (await screen.findByRole("heading", { name: "Squat", level: 5 })).closest("section");
    fireEvent.click(within(squat).getByRole("button", { name: /Hit it\?/ }));
    const input = await screen.findByLabelText(/^1RM/);
    fireEvent.change(input, { target: { value: "255" } });
    fireEvent.click(screen.getByRole("button", { name: "Save 1RM" }));
    await waitFor(() => expect(Number(sandboxTable("exercises").find((e) => e.name === "Squat").oneRM)).toBe(255), { timeout: 4000 });
    await waitFor(() => expect(nextSet().textContent).toMatch(/230 lbs × 3/));

    fireEvent.click(screen.getByRole("button", { name: "Edit Squat" }));
    const sheet = await screen.findByRole("dialog", { name: "Edit exercise" });
    expect(within(sheet).getByRole("heading", { name: "Squat", level: 4 })).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit exercise" })).toBeNull());
  });

  it("shows the time estimate and Edit exercise in the day view", async () => {
    renderAt("/schedule?view=daily");
    expect(await screen.findByText(/0\/\d+ sets · ~\d/, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText(/done ≈/)).toBeTruthy();
    await openExercise("Leg Extension");
    expect(screen.getByRole("button", { name: "Edit Leg Extension" })).toBeTruthy();
  });

  it("rest timer picker has light / heavy with a suggestion", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Bench Press", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    fireEvent.click(within(card).getByRole("tab", { name: "Setup" }));
    const picker = within(card).getByRole("radiogroup", { name: "Rest timer" });
    expect(within(picker).getAllByRole("radio").map((r) => r.textContent.replace(/[0-9:]+$/, ""))).toEqual(["Light", "Heavy"]);
    expect(within(picker).getByRole("radio", { name: /Light/ }).getAttribute("aria-checked")).toBe("true");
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

  it("settings has light and heavy rest and a vibrate switch", async () => {
    renderAt("/settings#timers");
    const timers = await screen.findByRole("region", { name: "Rest timers" }, { timeout: 4000 });
    for (const label of ["Light rest", "Heavy rest"]) expect(within(timers).getByLabelText(label)).toBeTruthy();
    expect(within(timers).queryByLabelText("Medium rest")).toBeNull();
    expect(within(timers).queryByLabelText(/ramp-up/)).toBeNull();
    expect(within(timers).getByRole("checkbox", { name: /Vibrate for the last 3 seconds/ }).checked).toBe(true);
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
    renderAt("/schedule?view=daily");
    await startStandard();
    const box = (n) => screen.getByRole("checkbox", { name: `Set ${n} of Pullups` });
    fireEvent.click(box(1));
    expect(await screen.findByRole("timer", { name: /rest/i })).toBeTruthy();
    fireEvent.click(box(2));
    fireEvent.click(box(3));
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

  it("Start starts the clock; the bar on other pages shows it running; sets go in order", async () => {
    fixture({});
    renderAt("/schedule?view=daily");
    const box = await screen.findByRole("checkbox", { name: "Set 1 of Pullups" }, { timeout: 4000 });
    expect(box.disabled).toBe(true); // not before Start
    await startStandard();
    await waitFor(() => expect(sandboxTable("schedules")[0].started_at).toBeTruthy());
    // The first set is highlighted
    expect(within(nextSet()).getByRole("checkbox", { name: "Set 1 of Pullups" })).toBeTruthy();
    // Set 3 can't be checked off before set 2
    fireEvent.click(screen.getByRole("checkbox", { name: "Set 1 of Pullups" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Set 3 of Pullups" }));
    expect(screen.getByRole("checkbox", { name: "Set 3 of Pullups" }).checked).toBe(false);
    // ...and set 1 can't be un-checked while a later one is done
    fireEvent.click(screen.getByRole("checkbox", { name: "Set 2 of Pullups" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Set 1 of Pullups" }));
    expect(screen.getByRole("checkbox", { name: "Set 1 of Pullups" }).checked).toBe(true);
    expect(within(nextSet()).getByRole("checkbox", { name: "Set 3 of Pullups" })).toBeTruthy();
    // No bar on the Schedule page itself
    expect(document.querySelector("[data-active-workout]")).toBeNull();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Home" }));
    const open = await screen.findByRole("button", { name: /Workout in progress: Quick, 2 of 3 sets/ });
    expect(open.getAttribute("aria-label")).toMatch(/Next: Pullups/);
    expect(open.closest("[data-active-workout]").textContent).toMatch(/\d+:\d\d/); // the running clock
    expect(screen.queryByRole("button", { name: "Resume live workout" })).toBeNull(); // no live view
  });

  it("the week view says View; the workout isn't started until Start", async () => {
    fixture({});
    renderAt("/schedule");
    fireEvent.click(await screen.findByRole("button", { name: "View" }, { timeout: 4000 }));
    expect(await screen.findByRole("button", { name: /^Start$/ })).toBeTruthy();
    expect(sandboxTable("schedules")[0].started_at ?? null).toBeNull();
    expect(document.querySelector("[data-active-workout]")).toBeNull();
  });

  it("the exercise you're on is the open card; a finished one folds and the next opens", async () => {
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
    renderAt("/schedule?view=daily");
    await startStandard();
    expect(screen.queryByRole("button", { name: /sets for Pullups/ })).toBeNull(); // on it: open, can't fold
    expect(screen.getByRole("button", { name: "Show sets for Dips" })).toBeTruthy();
    // Peek at Dips, then finish Pullups: Pullups folds, Dips is the open one with its first set highlighted
    fireEvent.click(screen.getByRole("button", { name: "Show sets for Dips" }));
    for (let i = 1; i <= 3; i++) fireEvent.click(screen.getByRole("checkbox", { name: `Set ${i} of Pullups` }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Show sets for Pullups" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: /sets for Dips/ })).toBeNull(); // now the one you're on
    expect(within(nextSet()).getByRole("checkbox", { name: "Set 1 of Dips" })).toBeTruthy();
  });

  it("an exercise saved on the old medium rest shows as light", async () => {
    loadSandboxFixture({
      user: { id: U, email: "medium@example.com", created_at: "2026-01-01T00:00:00Z" },
      tables: {
        profiles: [{ id: U, settings: { onboardedAt: "2026-01-01" } }],
        exercises: [{ id: "b", user_id: U, name: "Bench Press", format_id: "standard", same_weight_value: 135, rest_timer: "medium" }],
        workouts: [],
        schedules: [],
      },
    });
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Bench Press", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    fireEvent.click(within(card).getByRole("tab", { name: "Setup" }));
    expect(within(card).getByRole("radio", { name: /Light/ }).getAttribute("aria-checked")).toBe("true");
  });

  it("the rest timer comes with you when you leave the workout, and back", async () => {
    fixture({}, { restTimerAuto: true });
    renderAt("/schedule?view=daily");
    await startStandard();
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

  it("a finished workout shows how long it took", async () => {
    fixture({ completed: true, started_at: "2026-11-30T09:00:00Z", completed_at: "2026-11-30T10:05:00Z" });
    renderAt("/schedule?view=daily");
    expect(await screen.findByText(/Took 1h 05m/, {}, { timeout: 4000 })).toBeTruthy();
    expect(document.querySelector("[data-active-workout]")).toBeNull();
  });
});

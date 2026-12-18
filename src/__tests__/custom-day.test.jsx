// Set complete, one-time exercises (added to a day or a custom workout on a rest day),
// usual workout times, AMRAP and the rest timer's ±15s buttons.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard } from "./startWorkout";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";
import { typicalWorkoutMinutes, estimateWorkoutMinutes } from "../lib/stats";
import { validateFormat } from "../lib/formats";
import RepsInput from "../components/RepsInput";

const U = "44444444-4444-4444-4444-444444444444";
const nextSet = () => document.querySelector("[data-next-set]");

const fixture = (schedules = [], settings = {}) =>
  loadSandboxFixture({
    user: { id: U, email: "custom@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false, ...settings } }],
      exercises: [
        { id: "p", user_id: U, name: "Pullups", format_id: "bodyweight", bodyweight: true, same_weight: false },
        { id: "d", user_id: U, name: "Dips", format_id: "bodyweight", bodyweight: true, same_weight: false },
      ],
      workouts: [
        { id: "w", user_id: U, name: "Quick", exerciseIds: ["p"], format_overrides: {} },
        { id: "l", user_id: U, name: "Legs", exerciseIds: ["d"], format_overrides: {} },
      ],
      schedules,
    },
  });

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
  vi.useRealTimers();
});

const TODAY = { id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false, extra_exercises: [] };

describe("the day view", () => {
  it("Set complete checks off the highlighted set; no Hit it?", async () => {
    fixture([TODAY]);
    renderAt("/schedule?view=daily");
    await screen.findByRole("checkbox", { name: "Set 1 of Pullups" }, { timeout: 4000 });
    expect(screen.queryByRole("button", { name: /^Set complete/ })).toBeNull(); // not before Start
    await startStandard();
    fireEvent.click(screen.getByRole("button", { name: "Set complete: Set 1 of Pullups" }));
    expect(screen.getByRole("checkbox", { name: "Set 1 of Pullups" }).checked).toBe(true);
    expect(within(nextSet()).getByRole("checkbox", { name: "Set 2 of Pullups" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Set complete: Set 2 of Pullups" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Hit it/ })).toBeNull();
  });

  it("a rest day offers a one-time custom workout", async () => {
    fixture([]);
    renderAt("/schedule?view=daily");
    expect(await screen.findByText(/Want a custom workout today\? Create a one-time set of exercises/, {}, { timeout: 4000 })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Custom workout" }));
    const sheet = await screen.findByRole("dialog", { name: "Custom workout" });
    fireEvent.click(within(sheet).getByRole("button", { name: /^Dips/ }));
    expect(within(within(sheet).getByRole("list", { name: "Added exercises" })).getByText("Dips")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("heading", { name: "Dips", level: 5 })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Set 1 of Dips" })).toBeTruthy();
    // Saved on the day only: no new workout
    await waitFor(() => {
      const row = sandboxTable("schedules").find((r) => r.date === "2026-11-30");
      expect(row.workout_id ?? null).toBeNull();
      expect(row.extra_exercises).toEqual(["d"]);
    });
    expect(sandboxTable("workouts")).toHaveLength(2);
  });

  it("add an exercise mid-workout, and remove it again", async () => {
    fixture([TODAY]);
    renderAt("/schedule?view=daily");
    await startStandard();
    fireEvent.click(screen.getByRole("button", { name: "Add exercise" }));
    const sheet = await screen.findByRole("dialog", { name: "Add exercises" });
    expect(within(sheet).queryByRole("button", { name: /^Pullups/ })).toBeNull(); // already in the workout
    fireEvent.click(within(sheet).getByRole("button", { name: /^Dips/ }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("heading", { name: "Dips", level: 5 })).toBeTruthy();
    await waitFor(() => expect(sandboxTable("schedules")[0].extra_exercises).toEqual(["d"]));
    expect(sandboxTable("workouts")[0].exerciseIds).toEqual(["p"]); // the saved workout doesn't change
    fireEvent.click(screen.getByRole("button", { name: "Add exercise" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove Dips" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dips", level: 5 })).toBeNull());
  });

  it("the rest timer's ±15s buttons are secondary buttons", async () => {
    fixture([TODAY], { restTimerAuto: true });
    renderAt("/schedule?view=daily");
    await startStandard();
    fireEvent.click(screen.getByRole("button", { name: "Set complete: Set 1 of Pullups" }));
    const expand = await screen.findByRole("button", { name: "Expand rest timer" }).catch(() => null);
    if (expand) fireEvent.click(expand);
    const rest = await screen.findByRole("dialog", { name: /rest$/ });
    const plus = within(rest).getAllByRole("button").filter((b) => /15/.test(b.textContent + (b.getAttribute("aria-label") || "")));
    expect(plus.length).toBe(2);
    for (const b of plus) expect(b.className).toMatch(/btn-secondary/);
  });
});

describe("picking a day's workout", () => {
  it("search the workouts", async () => {
    fixture([]);
    renderAt("/schedule?view=daily");
    fireEvent.click(await screen.findByRole("button", { name: "Add a workout" }, { timeout: 4000 }));
    const sheet = await screen.findByRole("dialog", { name: /^Workout for/ });
    fireEvent.change(within(sheet).getByRole("searchbox", { name: "Find a workout" }), { target: { value: "leg" } });
    expect(within(sheet).getByRole("button", { name: /^Legs/ })).toBeTruthy();
    expect(within(sheet).queryByRole("button", { name: /^Quick/ })).toBeNull();
    fireEvent.change(within(sheet).getByRole("searchbox", { name: "Find a workout" }), { target: { value: "zzz" } });
    expect(within(sheet).getByText(/No workouts match/)).toBeTruthy();
  });

  it("One-time workout replaces the day's workout and opens the exercise picker", async () => {
    fixture([TODAY]);
    renderAt("/schedule?view=daily");
    fireEvent.click(await screen.findByRole("button", { name: /^Change/ }, { timeout: 4000 }));
    const picker = await screen.findByRole("dialog", { name: /^Workout for/ });
    // Rest day and One-time sit above the search and stay while searching
    const search = within(picker).getByRole("searchbox", { name: "Find a workout" });
    const one = within(picker).getByRole("button", { name: /^One-time/ });
    expect(one.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(one.className).toMatch(/btn-secondary/);
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(within(picker).getByRole("button", { name: /^Rest day/ })).toBeTruthy();
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.click(within(picker).getByRole("button", { name: /^One-time/ }));
    const sheet = await screen.findByRole("dialog", { name: "Custom workout" });
    await waitFor(() => expect(sandboxTable("schedules")).toHaveLength(0));
    fireEvent.click(within(sheet).getByRole("button", { name: /^Dips/ }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("heading", { name: "Custom workout" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Pullups", level: 5 })).toBeNull();
    // ...and shows as chosen next time
    fireEvent.click(screen.getByRole("button", { name: /^Change/ }));
    expect((await screen.findByRole("button", { name: /^One-time/ })).getAttribute("aria-pressed")).toBe("true");
  });

  it("a started workout can't become a one-time one (add exercises instead)", async () => {
    fixture([TODAY]);
    renderAt("/schedule?view=daily");
    await startStandard();
    fireEvent.click(screen.getByRole("button", { name: /^Change/ }));
    const one = await screen.findByRole("button", { name: /^One-time/ });
    expect(one.disabled).toBe(true);
    expect(screen.getByText(/Workout started: use Add exercise/)).toBeTruthy();
    fireEvent.click(one);
    expect(screen.queryByRole("dialog", { name: "Custom workout" })).toBeNull();
    expect(sandboxTable("schedules")[0].workout_id).toBe("w");
    fireEvent.keyDown(document, { key: "Escape" });
    // the same from the week view
    cleanup();
    renderAt("/schedule");
    fireEvent.click((await screen.findAllByRole("button", { name: /Monday, Nov 30: Quick/ }, { timeout: 4000 }))[0]);
    expect((await screen.findByRole("button", { name: /^One-time/ })).disabled).toBe(true);
  });

  it("from the week view: opens that day with the exercise picker", async () => {
    fixture([]);
    renderAt("/schedule");
    fireEvent.click((await screen.findAllByRole("button", { name: /Monday, Nov 30: rest day/ }, { timeout: 4000 }))[0]);
    fireEvent.click(await screen.findByRole("button", { name: /^One-time/ }));
    expect(await screen.findByRole("dialog", { name: "Custom workout" })).toBeTruthy();
    expect(screen.getByText("Rest day")).toBeTruthy(); // the day view behind it
  });
});

describe("usual workout time", () => {
  const exercises = [{ id: "p", name: "Pullups", format_id: "bodyweight", bodyweight: true }];
  const workout = { id: "w", exerciseIds: ["p"], format_overrides: {} };
  const done = (date, mins) => [date, { workout_id: "w", completed: true, started_at: `${date}T09:00:00Z`, completed_at: new Date(Date.parse(`${date}T09:00:00Z`) + mins * 60000).toISOString() }];

  it("averages the times it took", () => {
    const schedule = Object.fromEntries([done("2026-11-02", 40), done("2026-11-09", 50)]);
    expect(typicalWorkoutMinutes(workout, exercises, { schedule })).toBe(45);
  });
  it("a new workout: the estimate plus 30%", () => {
    const est = estimateWorkoutMinutes(workout, exercises);
    expect(est).toBeGreaterThan(0);
    expect(typicalWorkoutMinutes(workout, exercises, { schedule: {} })).toBe(Math.max(5, Math.round((est * 1.3) / 5) * 5));
  });
});

describe("AMRAP", () => {
  it("is a valid rep target", () => {
    const f = { name: "Test", basis: "oneRM", sets: [{ pct: 80, reps: "AMRAP" }, { pct: 70, reps: "amrap" }] };
    expect(validateFormat(f)).toBeNull();
    expect(validateFormat({ ...f, sets: [{ pct: 80, reps: "lots" }] })).toMatch(/AMRAP/);
  });
  it("a checkbox replaces the rep count", () => {
    let value = "8";
    const { rerender } = render(<RepsInput value={value} onChange={(v) => (value = v)} label="Set 1 reps" id="r" />);
    fireEvent.click(screen.getByRole("checkbox", { name: /AMRAP/ }));
    expect(value).toBe("AMRAP");
    rerender(<RepsInput value={value} onChange={(v) => (value = v)} label="Set 1 reps" id="r" />);
    expect(screen.getByRole("checkbox", { name: /AMRAP/ }).checked).toBe(true);
    expect(screen.getByLabelText("Set 1 reps").disabled).toBe(true);
  });
});

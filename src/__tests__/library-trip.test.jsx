// Workouts and days take only your own exercises. A new one comes from the Exercise
// Library, and you're brought back to what you were building, asked to add it.
// Also: a day's added exercises pick a variation (the workout editor's row), the
// finish prompt offers one more exercise, the shared search box.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";
import { startStandard } from "./startWorkout";
import { matchExercises } from "../lib/exerciseLibrary";

const U = "88888888-8888-8888-8888-888888888888";

const fixture = (schedules = []) =>
  loadSandboxFixture({
    user: { id: U, email: "trip@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false } }],
      exercises: [
        { id: "p", user_id: U, name: "Pullups", format_id: "bodyweight", bodyweight: true, same_weight: false },
        {
          id: "c",
          user_id: U,
          name: "Barbell Curl",
          category: "Arms",
          format_id: "standard",
          same_weight: true,
          same_weight_value: 60,
          set_overrides: { _variations: [{ id: "reverse" }], _vdata: { reverse: { weight: 70 } } },
        },
      ],
      workouts: [{ id: "w", user_id: U, name: "Quick", exerciseIds: ["p"], format_overrides: {} }],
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

const addSquatFromLibrary = async () => {
  expect(await screen.findByText(/Adding an exercise for/, {}, { timeout: 4000 })).toBeTruthy();
  const squat = screen.getByRole("heading", { name: "Squat", level: 4 }).closest("li");
  fireEvent.click(within(squat).getByRole("button", { name: "Add to library: Squat" }));
  const sheet = await screen.findByRole("dialog", { name: "Squat" });
  fireEvent.change(within(sheet).getByLabelText("Format"), { target: { value: "standard" } });
  fireEvent.change(within(sheet).getByRole("spinbutton"), { target: { value: "225" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
};

describe("adding a new exercise goes through the library", () => {
  it("the workout editor only lists your exercises, and comes back from the library asking to add the new one", async () => {
    fixture();
    renderAt("/workouts?new=1");
    const editor = await screen.findByRole("dialog", { name: "New workout" }, { timeout: 4000 });
    expect(within(editor).queryByRole("button", { name: "New exercise" })).toBeNull();
    expect(within(editor).queryByRole("button", { name: /^Squat/ })).toBeNull(); // not yours
    fireEvent.change(within(editor).getByLabelText("Name"), { target: { value: "Legs" } });
    fireEvent.click(within(editor).getByRole("button", { name: /^Pullups/ }));
    fireEvent.click(within(editor).getByRole("button", { name: "Add one from the Exercise Library" }));

    expect(await screen.findByText("Legs", { selector: "strong" }, { timeout: 4000 })).toBeTruthy();
    await addSquatFromLibrary();

    // Back on Workouts, the editor as it was, asking about Squat
    const ask = await screen.findByRole("dialog", { name: "Add Squat to Legs?" }, { timeout: 4000 });
    fireEvent.click(within(ask).getByRole("button", { name: "Add it" }));
    const back = await screen.findByRole("dialog", { name: "New workout" });
    expect(within(back).getByLabelText("Name").value).toBe("Legs");
    const picked = within(back).getAllByRole("button", { name: /^Remove / }).map((b) => b.getAttribute("aria-label"));
    expect(picked).toEqual(["Remove Pullups", "Remove Squat"]);
    expect(sessionStorage.getItem("p1k-library-trip")).toBeNull();
  });

  it("a day's Add sheet goes there and back too, asking before it adds", async () => {
    fixture([{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false, extra_exercises: [] }]);
    renderAt("/schedule?view=daily");
    fireEvent.click(await screen.findByRole("button", { name: "Add exercise" }, { timeout: 4000 }));
    const sheet = await screen.findByRole("dialog", { name: "Add exercises" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Add one from the Exercise Library" }));
    await addSquatFromLibrary();
    const ask = await screen.findByRole("dialog", { name: "Add Squat to Quick?" }, { timeout: 4000 });
    fireEvent.click(within(ask).getByRole("button", { name: "Add it" }));
    await waitFor(() => {
      const squat = sandboxTable("exercises").find((e) => e.name === "Squat");
      expect(sandboxTable("schedules")[0].extra_exercises).toEqual([String(squat.id)]);
    });
    expect(sandboxTable("workouts")[0].exerciseIds).toEqual(["p"]);
  });
});

describe("a day's added exercises", () => {
  it("pick a variation, like in the workout editor", async () => {
    fixture([]);
    renderAt("/schedule?view=daily");
    fireEvent.click(await screen.findByRole("button", { name: "Custom workout" }, { timeout: 4000 }));
    const sheet = await screen.findByRole("dialog", { name: "Custom workout" });
    fireEvent.click(within(sheet).getByRole("button", { name: /^Barbell Curl/ }));
    const select = await within(sheet).findByRole("combobox", { name: "Variation of Barbell Curl in this custom workout" });
    expect([...select.options].map((o) => o.textContent)).toEqual(["Standard 3 Sets (default)", "Reverse Pyramid"]);
    fireEvent.change(select, { target: { value: "reverse" } });
    await waitFor(() => expect(sandboxTable("schedules")[0].extra_exercises).toEqual(["c@reverse"]));
  });
});

describe("finishing", () => {
  it("the last set asks first, and can add another exercise instead", async () => {
    fixture([{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false, extra_exercises: [] }]);
    renderAt("/schedule?view=daily");
    await startStandard();
    for (let i = 1; i <= 3; i++) {
      const btn = screen.queryByRole("button", { name: `Set complete: Set ${i} of Pullups` });
      if (btn) fireEvent.click(btn);
    }
    const ask = await screen.findByRole("dialog", { name: "Done with your workout?" });
    expect(within(ask).getByRole("button", { name: "Keep going" })).toBeTruthy();
    fireEvent.click(within(ask).getByRole("button", { name: "Add another exercise" }));
    expect(await screen.findByRole("dialog", { name: "Add exercises" })).toBeTruthy();
    expect(sandboxTable("schedules")[0].completed).toBe(false);
  });
});

describe("one exercise search", () => {
  it("ranks names starting with it first, then names with it, then every word, then muscle group", () => {
    const list = [
      { name: "Incline Dumbbell Press", category: "Chest" },
      { name: "Press Around", category: "Chest" },
      { name: "Bench Press", category: "Chest" },
      { name: "Cable Fly", category: "Chest" },
      { name: "Squat", category: "Legs" },
    ];
    expect(matchExercises(list, "press").map((e) => e.name)).toEqual(["Incline Dumbbell Press", "Press Around", "Bench Press"]);
    expect(matchExercises(list, "dumbbell incline").map((e) => e.name)).toEqual(["Incline Dumbbell Press"]);
    expect(matchExercises(list, "chest")).toHaveLength(4);
    expect(matchExercises(list, "")).toBe(list);
  });
});

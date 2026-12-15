// Cycles: exercises done back to back, round after round
import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard } from "./startWorkout";
import App from "../App";
import { resetSandbox, loadSandboxFixture, sandboxTable } from "../sandbox/fakeSupabase";

const U = "55555555-5555-5555-5555-555555555555";
const renderAt = (route) => {
  window.history.pushState({}, "", route);
  return render(
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  );
};
const load = (extra = {}) =>
  loadSandboxFixture({
    user: { id: U, email: "cycles@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", tours: { setup: "done", firstWorkout: "done" }, restTimerAuto: true } }],
      exercises: [
        { id: "a", user_id: U, name: "Lateral Raises", format_id: "reverse", type: "reverse", sixRM: 25, category: "Shoulders" },
        { id: "b", user_id: U, name: "Rear Delt Fly", format_id: "standard", type: "standard", same_weight_value: 20, category: "Shoulders" },
        { id: "c", user_id: U, name: "Bench Press", format_id: "tensets", type: "tensets", oneRM: 225, category: "Chest" },
      ],
      workouts: [],
      schedules: [],
      cycles: [],
      ...extra,
    },
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T10:00:00"));
  localStorage.clear();
  sessionStorage.clear();
  resetSandbox();
});

describe("cycles", () => {
  it("create a cycle on the Exercises tab; it gets its own weights and never touches the exercises", async () => {
    load();
    renderAt("/exercises");
    fireEvent.click(await screen.findByRole("tab", { name: "Cycles" }, { timeout: 4000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Add cycle" }));
    const sheet = await screen.findByRole("dialog", { name: "New cycle" });
    // Same picker as a workout: search, group chips, tap to add
    fireEvent.click(within(sheet).getByRole("button", { name: /^Lateral Raises · Shoulders/ }));
    fireEvent.change(within(sheet).getByLabelText("Find an exercise to add to the cycle"), { target: { value: "rear" } });
    fireEvent.click(within(sheet).getByRole("button", { name: /^Rear Delt Fly/ }));
    expect(within(sheet).queryByRole("button", { name: /^Lateral Raises · / })).toBeNull(); // already in
    // Starts from a sensible weight; change it for this cycle
    expect(within(sheet).getByLabelText("Rear Delt Fly weight").value).toBe("20");
    fireEvent.change(within(sheet).getByLabelText("Lateral Raises weight"), { target: { value: "15" } });
    fireEvent.change(within(sheet).getByLabelText("Lateral Raises reps"), { target: { value: "12-15" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "More rounds" }));
    fireEvent.change(within(sheet).getByLabelText("Rest between exercises"), { target: { value: "15" } });
    fireEvent.change(within(sheet).getByLabelText("Rest after each round"), { target: { value: "60" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Create cycle" }));
    await waitFor(() => expect(sandboxTable("cycles")).toHaveLength(1));
    expect(sandboxTable("cycles")[0]).toMatchObject({
      name: "Lateral Raises + Rear Delt Fly",
      rounds: 4,
      rest_between: 15,
      rest_after: 60,
      members: [
        { exercise_id: "a", weight: 15, reps: "12-15" },
        { exercise_id: "b", weight: 20, reps: "10" },
      ],
    });
    // The exercises are untouched: no variation, same weight
    const lat = sandboxTable("exercises").find((e) => e.id === "a");
    expect(lat.sixRM).toBe(25);
    expect(lat.set_overrides?._variations).toBeUndefined();
    expect(await screen.findByRole("heading", { name: "Lateral Raises + Rear Delt Fly", level: 4 })).toBeTruthy();
  });

  it("a cycle goes in a workout like an exercise", async () => {
    load({
      cycles: [{ id: "cy", user_id: U, name: "Delts", members: [{ exercise_id: "a", weight: 15, reps: "12" }, { exercise_id: "b", weight: 20, reps: "10" }], rounds: 2, rest_between: 0, rest_after: 60 }],
    });
    renderAt("/workouts");
    fireEvent.click(await screen.findByRole("button", { name: /^New$/ }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "New workout" });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Shoulders" } });
    const picker = dialog.querySelector('[data-tour="wk-picker"]');
    fireEvent.click(within(picker).getByRole("button", { name: "Cycles" }));
    fireEvent.click(within(picker).getByRole("button", { name: /Delts/ }));
    fireEvent.click(within(picker).getByRole("button", { name: "All" }));
    fireEvent.click(within(picker).getByRole("button", { name: /Bench Press/ }));
    expect(within(dialog).getByText(/2 rounds · Lateral Raises \+ Rear Delt Fly/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Create workout" }));
    await waitFor(() => expect(sandboxTable("workouts")[0]?.exerciseIds).toEqual(["cy", "c"]));
  });

  it("building a workout offers cycles, and a new one can be made right there", async () => {
    load();
    renderAt("/workouts");
    fireEvent.click(await screen.findByRole("button", { name: /^New$/ }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "New workout" });
    expect(within(dialog).getByPlaceholderText("Find an exercise or cycle to add")).toBeTruthy();
    const picker = dialog.querySelector('[data-tour="wk-picker"]');
    fireEvent.click(within(picker).getByRole("button", { name: "Cycles" }));
    expect(within(picker).getByText(/No cycles yet/)).toBeTruthy();
    fireEvent.click(within(picker).getAllByRole("button", { name: /New cycle/ })[0]);
    const sheet = await screen.findByRole("dialog", { name: "New cycle" });
    fireEvent.click(within(sheet).getByRole("button", { name: /^Lateral Raises · / }));
    fireEvent.click(within(sheet).getByRole("button", { name: /^Rear Delt Fly · / }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Create cycle" }));
    await waitFor(() => expect(sandboxTable("cycles")).toHaveLength(1));
    // ...and it's already in the workout
    expect(await within(dialog).findByText(/3 rounds · Lateral Raises \+ Rear Delt Fly/)).toBeTruthy();
  });

  it("the day view interleaves the cycle and rests after each round", async () => {
    load({
      cycles: [{ id: "cy", user_id: U, name: "Delts", members: [{ exercise_id: "a", weight: 15, reps: "12" }, { exercise_id: "b", weight: 20, reps: "10" }], rounds: 2, rest_between: 0, rest_after: 60 }],
      workouts: [{ id: "w", user_id: U, name: "Shoulders", exerciseIds: ["cy", "c"], format_overrides: {} }],
      schedules: [{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false }],
    });
    renderAt("/schedule?view=daily");
    await startStandard();
    const section = (await screen.findByRole("heading", { name: "Delts", level: 5 }, { timeout: 4000 })).closest("section");
    const toggle = within(section).queryByRole("button", { name: "Show sets for Delts" });
    if (toggle) fireEvent.click(toggle);
    const rows = within(section).getAllByRole("listitem").map((li) => li.textContent);
    expect(rows).toEqual([
      expect.stringMatching(/Round 1 of 2 · Lateral Raises.*15 lbs × 12/),
      expect.stringMatching(/Round 1 of 2 · Rear Delt Fly.*20 lbs × 10/),
      expect.stringMatching(/Round 2 of 2 · Lateral Raises/),
      expect.stringMatching(/Round 2 of 2 · Rear Delt Fly/),
    ]);
    expect(within(section).getByText(/No rest between exercises · 1:00 after each round/)).toBeTruthy();
    // No rest between the two exercises...
    fireEvent.click(within(section).getAllByRole("checkbox")[0]);
    expect(screen.queryByRole("timer")).toBeNull();
    // ...then the cycle's own rest after the round
    fireEvent.click(within(section).getAllByRole("checkbox")[1]);
    expect((await screen.findByRole("timer", { name: /^Cycle rest: / })).getAttribute("aria-label")).toMatch(/1:00|0:59/);
  });
});

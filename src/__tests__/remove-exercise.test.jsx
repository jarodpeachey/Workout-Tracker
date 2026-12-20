// Taking an exercise off today's workout: the X by its fold arrow, after a confirm.
// One of the scheduled workout's own makes the day a one-time custom workout.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard } from "./startWorkout";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";
import { dayWorkout } from "../lib/dayWorkout";

const U = "55555555-5555-5555-5555-555555555555";

const fixture = (schedules) =>
  loadSandboxFixture({
    user: { id: U, email: "remove@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false } }],
      exercises: [
        { id: "b", user_id: U, name: "Bench Press", format_id: "standard", oneRM: 200, bodyweight: false, same_weight: false },
        { id: "p", user_id: U, name: "Pullups", format_id: "bodyweight", bodyweight: true, same_weight: false },
        { id: "d", user_id: U, name: "Dips", format_id: "bodyweight", bodyweight: true, same_weight: false },
      ],
      workouts: [{ id: "w", user_id: U, name: "Upper", exerciseIds: ["b", "p"], format_overrides: { b: "fivebyfive" } }],
      schedules,
    },
  });

const renderDay = () => {
  window.history.pushState({}, "", "/schedule?view=daily");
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

const day = (fields) => ({ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false, deload: false, extra_exercises: [], ...fields });
const row = () => sandboxTable("schedules").find((r) => r.date === "2026-11-30");

describe("removing an exercise from today's workout", () => {
  it("asks first, then makes the day a one-time custom workout that keeps its sets and variations", async () => {
    fixture([day()]);
    renderDay();
    await screen.findByRole("checkbox", { name: "Set 1 of Bench Press" }, { timeout: 4000 });
    await startStandard();
    fireEvent.click(screen.getByRole("checkbox", { name: "Set 1 of Bench Press" }));
    // Something checked off: no X for it
    expect(screen.queryByRole("button", { name: "Remove Bench Press from this workout" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Remove Pullups from this workout" }));
    let dialog = await screen.findByRole("dialog", { name: "Remove Pullups?" });
    expect(within(dialog).getByText(/Today becomes a one-time custom workout without it\. Your saved workout, Upper, doesn't change\./)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Remove Pullups?" })).toBeNull());
    expect(screen.getByRole("heading", { name: "Pullups", level: 5 })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Remove Pullups from this workout" }));
    dialog = await screen.findByRole("dialog", { name: "Remove Pullups?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(screen.queryByRole("heading", { name: "Pullups", level: 5 })).toBeNull());
    await waitFor(() => expect(row().workout_id).toBeNull());
    expect(row().extra_exercises).toEqual(["b@fivebyfive"]);
    expect(row().started_at).toBeTruthy(); // still going
    expect(sandboxTable("workouts")[0].exerciseIds).toEqual(["b", "p"]); // the saved workout doesn't change
    // Same sets (5x5 variation), the one checked off still checked
    expect(screen.getByRole("checkbox", { name: "Set 1 of Bench Press" }).checked).toBe(true);
    expect(screen.getByRole("checkbox", { name: "Set 5 of Bench Press" })).toBeTruthy();
    await waitFor(() => expect(sandboxTable("workout_sessions")[0]?.workout_id ?? null).toBeNull());
  });

  it("an added exercise just comes off; the last one on a custom day leaves a rest day", async () => {
    fixture([day({ extra_exercises: ["d"] })]);
    renderDay();
    fireEvent.click(await screen.findByRole("button", { name: "Remove Dips from this workout" }, { timeout: 4000 }));
    let dialog = await screen.findByRole("dialog", { name: "Remove Dips?" });
    expect(within(dialog).getByText(/added for this day only/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(row().extra_exercises).toEqual([]));
    expect(row().workout_id).toBe("w");

    cleanup();
    resetSandbox();
    fixture([day({ workout_id: null, extra_exercises: ["d"] })]);
    renderDay();
    fireEvent.click(await screen.findByRole("button", { name: "Remove Dips from this workout" }, { timeout: 4000 }));
    dialog = await screen.findByRole("dialog", { name: "Remove Dips?" });
    expect(within(dialog).getByText(/this day becomes a rest day/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(row()).toBeUndefined());
  });

  it("reads saved variations back from the day's entries", () => {
    const w = { id: "w", name: "Upper", exerciseIds: ["b"], format_overrides: { b: "standard" } };
    expect(dayWorkout({ workout_id: null, extra_exercises: ["b@fivebyfive", "p"] }, [w])).toMatchObject({
      custom: true,
      exerciseIds: ["b", "p"],
      format_overrides: { b: "fivebyfive" },
    });
    expect(dayWorkout({ workout_id: "w", extra_exercises: ["d@tensets"] }, [w])).toMatchObject({
      exerciseIds: ["b", "d"],
      extraIds: ["d"],
      format_overrides: { b: "standard", d: "tensets" },
    });
  });
});

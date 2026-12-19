// Sets count without finishing, finishing early, and pausing the workout timer.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard } from "./startWorkout";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";
import { timerState, shiftedStart, elapsedSeconds } from "../lib/workoutTimer";
import { buildPerformed, doneFromPerformed, sessionMinutes, sessionSets } from "../lib/session";
import { countSetsByCategory, getWeekStrip, timeTrainingStats, getConsistencyStats } from "../lib/stats";

const U = "55555555-5555-5555-5555-555555555555";
const DAY = "2026-11-30";
const at = (time) => new Date(`${DAY}T${time}`);
const fixture = (schedule = {}, tables = {}) =>
  loadSandboxFixture({
    user: { id: U, email: "pause@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false } }],
      exercises: [{ id: "p", user_id: U, name: "Pullups", category: "Back", format_id: "bodyweight", bodyweight: true, same_weight: false }],
      workouts: [{ id: "w", user_id: U, name: "Quick", exerciseIds: ["p"], format_overrides: {} }],
      schedules: [{ id: "s1", user_id: U, date: DAY, workout_id: "w", completed: false, extra_exercises: [], ...schedule }],
      ...tables,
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
const box = (n) => screen.getByRole("checkbox", { name: `Set ${n} of Pullups` });
const session = () => sandboxTable("workout_sessions")[0];
const doneCount = () => sessionSets(session()).done;
const row = () => sandboxTable("schedules")[0];
const button = (name) => screen.findByRole("button", { name }, { timeout: 4000 });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at("10:00:00"));
  localStorage.clear();
  sessionStorage.clear();
  resetSandbox();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("sets count without finishing", () => {
  it("each set is saved as it's checked off, and un-checking the last one clears it", async () => {
    fixture();
    renderAt("/schedule?view=daily");
    await startStandard();
    fireEvent.click(box(1));
    fireEvent.click(box(2));
    await waitFor(() => expect(doneCount()).toBe(2));
    expect(row().completed).toBe(false);
    fireEvent.click(box(2));
    fireEvent.click(box(1));
    await waitFor(() => expect(sandboxTable("workout_sessions")).toHaveLength(0));
  });

  it("another device picks up the sets already done", async () => {
    fixture();
    renderAt("/schedule?view=daily");
    await startStandard();
    fireEvent.click(box(1));
    await waitFor(() => expect(doneCount()).toBe(1));
    cleanup();
    Object.keys(localStorage).filter((k) => /^(workout-|p1k-started|p1k-timer)/.test(k)).forEach((k) => localStorage.removeItem(k));
    renderAt("/schedule?view=daily");
    await screen.findByRole("checkbox", { name: "Set 1 of Pullups" }, { timeout: 4000 });
    await waitFor(() => expect(box(1).checked).toBe(true));
    expect(box(2).checked).toBe(false);
  });

  it("Finish early asks; Finish incomplete keeps only the sets done", async () => {
    fixture();
    renderAt("/schedule?view=daily");
    await startStandard();
    fireEvent.click(box(1));
    fireEvent.click(screen.getByRole("button", { name: "Finish early" }));
    const ask = await screen.findByRole("dialog", { name: "Finish early?" });
    expect(within(ask).getByText(/1 of 3 sets/)).toBeTruthy();
    expect(within(ask).getByRole("button", { name: "Mark all sets complete" })).toBeTruthy();
    fireEvent.click(within(ask).getByRole("button", { name: "Finish incomplete" }));
    expect(await screen.findByText("Finished", {}, { timeout: 4000 })).toBeTruthy();
    await waitFor(() => expect(row().completed).toBe(true));
    await waitFor(() => expect(doneCount()).toBe(1));
    expect(screen.getAllByText(/1\/3 sets/).length).toBeGreaterThan(0);
    // Still so after a reload on another device
    cleanup();
    localStorage.removeItem(`workout-${DAY}-w`);
    renderAt("/schedule?view=daily");
    expect((await screen.findAllByText(/1\/3 sets/, {}, { timeout: 4000 })).length).toBeGreaterThan(0);
    // The week shows it as partly done, with the count
    cleanup();
    renderAt("/schedule");
    const day = (await screen.findByRole("button", { name: /Monday, Nov 30: Quick, 1 of 3 sets done/ }, { timeout: 4000 })).closest("[data-status]");
    expect(day.dataset.status).toBe("partial");
    expect(within(day).getByText("1/3 sets")).toBeTruthy();
  });

  it("Mark all sets complete finishes with every set", async () => {
    fixture();
    renderAt("/schedule?view=daily");
    await startStandard();
    fireEvent.click(box(1));
    fireEvent.click(screen.getByRole("button", { name: "Finish early" }));
    fireEvent.click(await button("Mark all sets complete"));
    await waitFor(() => expect(row().completed).toBe(true));
    await waitFor(() => expect(doneCount()).toBe(3));
    cleanup();
    renderAt("/schedule");
    expect((await screen.findByText("Done", {}, { timeout: 4000 })).closest("[data-status]").dataset.status).toBe("complete");
    cleanup();
    renderAt("/schedule?view=daily");
    await screen.findByRole("heading", { name: "Pullups", level: 5 }, { timeout: 4000 });
    expect((await screen.findAllByText("Complete")).length).toBeGreaterThan(0);
  });

  it("a past workout never finished counts in the stats, with the time to its last set", () => {
    const schedule = { "2026-11-25": { date: "2026-11-25", workout_id: "w", completed: false }, "2026-11-24": { date: "2026-11-24", workout_id: "w", completed: false } };
    const sessions = { "2026-11-25": { workout_id: "w", performed: [{ exercise_id: "p", name: "Pullups", sets: [{ done: true, kind: "work", t: 60 }, { done: true, kind: "work", t: 1500 }, { done: false, kind: "work" }] }] } };
    const workouts = [{ id: "w", name: "Quick", exerciseIds: ["p"] }];
    const today = at("10:00:00");
    const sets = countSetsByCategory({ schedule, sessions, workouts, exercises: [{ id: "p", name: "Pullups" }], categoryOf: () => "Back", today });
    expect(sets.counts).toEqual({ Back: 2 });
    expect(sets.workouts).toBe(1);
    expect(timeTrainingStats({ schedule, sessions, today })).toMatchObject({ total: 25, count: 1 });
    expect(getConsistencyStats(schedule, today, sessions).totalCompleted).toBe(1);
    expect(getWeekStrip(schedule, workouts, new Date("2026-11-27T10:00:00"), sessions).map((d) => d.status).slice(0, 3)).toEqual(["rest", "missed", "partial"]);
  });

  it("cycles and older sessions map back to the right sets", () => {
    const cycle = { id: "c", name: "C", isCycle: true, members: [{ exercise: { id: "a", name: "A" } }, { exercise: { id: "b", name: "B" } }] };
    const items = [{ exercise: cycle, format: { name: "Cycle" }, plan: ["a", "b", "a", "b"].map((memberId) => ({ memberId, reps: 5, kind: "work" })) }];
    const done = { "c-0": true, "c-1": true, "c-2": true };
    expect(doneFromPerformed(items, buildPerformed(items, done))).toEqual(done);
    // Saved back when plans had warm-ups
    const plain = [{ exercise: { id: "p", name: "P" }, format: { name: "F" }, plan: [{}, {}] }];
    const old = [{ exercise_id: "p", sets: [{ kind: "warmup", done: false }, { kind: "top", done: true }, { kind: "work", done: false }] }];
    expect(doneFromPerformed(plain, old)).toEqual({ "p-0": true });
    expect(sessionMinutes({ performed: old })).toBeNull();
  });
});

describe("pausing", () => {
  it("rules: 15 minutes without a set stops the clock at 10; resuming leaves the break out", () => {
    const start = at("10:00:00").toISOString();
    const t = (time) => at(time).getTime();
    expect(timerState(start, { activityAt: t("10:20:00") }, null, t("10:34:59")).pausedAt).toBeNull();
    const idle = timerState(start, { activityAt: t("10:20:00") }, null, t("11:00:00"));
    expect(idle).toMatchObject({ auto: true, pausedAt: t("10:30:00") });
    expect(elapsedSeconds(idle)).toBe(30 * 60);
    const resumed = { startedAt: shiftedStart(idle, t("11:00:00")), pausedAt: null };
    expect(elapsedSeconds(resumed, t("11:10:00"))).toBe(40 * 60);
  });

  it("the Start button pauses and resumes", async () => {
    fixture();
    renderAt("/schedule?view=daily");
    await startStandard();
    vi.setSystemTime(at("10:05:00"));
    fireEvent.click(screen.getByRole("button", { name: "Pause workout" }));
    expect(await button("Resume workout")).toBeTruthy();
    expect(screen.getByText(/· Paused/)).toBeTruthy();
    expect(document.querySelector("[data-paused-card]")).toBeNull(); // you just did it yourself
    vi.setSystemTime(at("10:09:00"));
    fireEvent.click(screen.getByRole("button", { name: "Resume workout" }));
    expect(await button("Pause workout")).toBeTruthy();
    await waitFor(() => expect(new Date(row().started_at).getTime()).toBe(at("10:04:00").getTime()));
  });

  it("checking off a set while paused carries on", async () => {
    fixture();
    renderAt("/schedule?view=daily");
    await startStandard();
    fireEvent.click(screen.getByRole("button", { name: "Pause workout" }));
    await button("Resume workout");
    fireEvent.click(box(1));
    expect(await button("Pause workout")).toBeTruthy();
    expect(box(1).checked).toBe(true);
    await waitFor(() => expect(doneCount()).toBe(1));
  });

  it("idle for 15 minutes: the app opens with a card, Home notes it, and Resume picks it up", async () => {
    fixture({ started_at: at("09:00:00").toISOString() });
    renderAt("/");
    const card = await screen.findByRole("dialog", { name: "Workout paused" }, { timeout: 4000 });
    expect(within(card).getByText(/Quick · 0\/3 sets · 10:00/)).toBeTruthy();
    expect(within(card).getByText(/15 minutes went by/)).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog", { name: "Workout paused" })).toBeNull();
    expect(document.querySelector("[data-paused]").textContent).toMatch(/Paused at 10:00/);
    expect(screen.getByRole("button", { name: /^Workout paused: Quick/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Resume workout" }));
    expect(await button("Pause workout")).toBeTruthy();
    await waitFor(() => expect(new Date(row().started_at).getTime()).toBe(at("09:50:00").getTime()));
  });

  it("finishing a paused workout leaves the idle time out", async () => {
    fixture({ started_at: at("09:00:00").toISOString() });
    localStorage.setItem(`workout-${DAY}-w`, JSON.stringify({ "p-0": true, "p-1": true }));
    renderAt("/schedule?view=daily");
    fireEvent.click(await button("Not now"));
    fireEvent.click(await button("Finish early"));
    fireEvent.click(await button("Finish incomplete"));
    await waitFor(() => expect(new Date(row().completed_at).getTime()).toBe(at("09:10:00").getTime()));
    expect(await screen.findByText(/Took 10 min/)).toBeTruthy();
    await waitFor(() => expect(doneCount()).toBe(2));
  });
});

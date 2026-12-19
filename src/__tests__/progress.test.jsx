// Progress: any exercise, any variation, with the dates its weight changed.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider, useWorkout } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture, simulateLegacySchema } from "../sandbox/fakeSupabase";
import { trackedWeights, big3TotalHistory, minutesByWeek } from "../lib/progress";
import { withFormatDetails } from "../lib/formats";
import { mergePlanHistory } from "../lib/planHistory";

const U = "66666666-6666-6666-6666-666666666666";
const hist = (exercise_id, field, value, day) => ({ id: `${exercise_id}-${field}-${day}`, user_id: U, exercise_id, field, value, recorded_at: `${day}T12:00:00.000Z` });
const BENCH = {
  id: "b", user_id: U, name: "Bench Press", category: "Chest", format_id: "tensets", oneRM: 230, starting_onerm: 200, sixRM: 180,
  set_overrides: { _variations: [{ id: "reverse" }, { id: "standard" }], _vdata: { reverse: { weight: 185 }, standard: { weight: 150 } } },
};
const ROW = { id: "r", user_id: U, name: "Barbell Row", category: "Back", format_id: "reverse", sixRM: 140, starting_sixrm: 120, set_overrides: {} };
const PULL = { id: "p", user_id: U, name: "Pullups", category: "Back", format_id: "bodyweight", bodyweight: true, set_overrides: {} };
const HISTORY = [
  hist("b", "oneRM", 200, "2026-09-01"), hist("b", "oneRM", 215, "2026-10-01"), hist("b", "oneRM", 230, "2026-11-01"),
  hist("b", "sixRM", 170, "2026-09-05"), hist("b", "sixRM", 180, "2026-10-05"), hist("b", "plan:reverse", 180, "2026-11-05"), hist("b", "plan:reverse", 185, "2026-11-20"),
  hist("r", "sixRM", 120, "2026-09-01"), hist("r", "sixRM", 140, "2026-11-10"),
];
const load = () =>
  loadSandboxFixture({
    user: { id: U, email: "progress@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01" } }],
      exercises: [BENCH, ROW, PULL],
      workouts: [{ id: "w", user_id: U, name: "Push", exerciseIds: ["b"], format_overrides: {} }],
      schedules: [{ id: "s1", user_id: U, date: "2026-11-27", workout_id: "w", completed: true, started_at: "2026-11-27T10:00:00", completed_at: "2026-11-27T10:50:00", extra_exercises: [] }],
      lift_history: HISTORY,
    },
  });
let ctx;
const Grab = () => ((ctx = useWorkout()), null);
const renderAt = (route) => {
  window.history.pushState({}, "", route);
  return render(
    <WorkoutProvider>
      <Grab />
      <App />
    </WorkoutProvider>
  );
};
const search = () => screen.findByRole("combobox", { name: "Choose exercise" }, { timeout: 4000 });
const changes = () => [...screen.getByRole("list", { name: "Weight changes" }).children].map((li) => li.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T10:00:00"));
  localStorage.clear();
  sessionStorage.clear();
  resetSandbox();
  load();
});
afterEach(() => {
  cleanup();
  simulateLegacySchema(false);
  vi.useRealTimers();
});

describe("tracked weights", () => {
  it("gives the 1RM and each variation its own history", () => {
    const list = trackedWeights(BENCH, { liftHistory: HISTORY });
    expect(list.map((t) => t.key)).toEqual(["oneRM", "reverse", "standard"]);
    expect(list[0]).toMatchObject({ current: 230, starting: 200, gain: 30 });
    expect(list[0].changes.map((c) => c.diff)).toEqual([15, 15]);
    // Shared 6RM history, then its own entries (the repeat of 180 isn't a change)
    expect(list[1].changes.map((c) => [c.from, c.value])).toEqual([[180, 185], [170, 180]]);
    expect(list[2]).toMatchObject({ current: 150, changes: [] });
  });

  it("doesn't give a variation the default plan's later history", () => {
    const ex = { ...ROW, set_overrides: { _variations: [{ id: "legacy:bench_reverse" }], _vdata: { "legacy:bench_reverse": { weight: 100 } } } };
    const [own, variation] = trackedWeights(ex, { liftHistory: HISTORY });
    expect(own.changes).toHaveLength(1);
    expect(variation).toMatchObject({ current: 100, changes: [] });
  });

  it("several edits in a day are one change", () => {
    const at = (t) => `2026-11-20T${t}:00`;
    const row = (value, t) => ({ ...hist("r", "sixRM", value, "2026-11-20"), recorded_at: at(t) });
    const [t] = trackedWeights({ ...ROW, sixRM: 150 }, { liftHistory: [...HISTORY, row(500, "10:00"), row(150, "10:01")] });
    expect(t.changes.map((c) => c.value)).toEqual([150, 140]);
  });

  it("bodyweight exercises have nothing to chart", () => {
    expect(trackedWeights(PULL, {})).toEqual([]);
  });

  it("adds up the big 3 from the day all three have a max", () => {
    const at = (d) => `2026-0${d}-01T00:00:00Z`;
    const lifts = [{ key: "a", history: [{ value: 100, at: at(1) }, { value: 110, at: at(4) }] }, { key: "b", history: [{ value: 200, at: at(2) }] }, { key: "c", history: [{ value: 300, at: at(3) }] }];
    expect(big3TotalHistory(lifts).map((p) => p.value)).toEqual([600, 610]);
  });

  it("groups minutes by week", () => {
    const schedule = { "2026-11-27": { date: "2026-11-27", completed: true, started_at: "2026-11-27T10:00:00", completed_at: "2026-11-27T10:50:00" } };
    expect(minutesByWeek({ schedule, weeks: 3 }).map((w) => w.minutes)).toEqual([0, 50, 0]);
  });

  it("device history stops where the database's starts", () => {
    const server = [hist("b", "plan:reverse", 185, "2026-11-10")];
    const device = [hist("b", "plan:reverse", 180, "2026-11-01"), hist("b", "plan:reverse", 185, "2026-11-12"), hist("b", "plan:standard", 150, "2026-11-12")];
    expect(mergePlanHistory(server, device).map((r) => r.value)).toEqual([185, 180, 150]);
  });
});

describe("Progress page", () => {
  it("searches for an exercise and charts each variation", async () => {
    renderAt("/stats");
    const input = await search();
    expect(input.value).toBe("Bench Press");
    const tabs = screen.getByRole("tablist", { name: "Bench Press variations" });
    expect(within(tabs).getAllByRole("tab")).toHaveLength(3);
    fireEvent.click(within(tabs).getByRole("tab", { name: /Reverse/ }));
    expect(changes()[0]).toMatch(/Nov 20, 2026.*180 → 185 lbs.*\+5/);

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "row" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.click(screen.getByRole("option", { name: /Barbell Row/ }));
    await waitFor(() => expect(input.value).toBe("Barbell Row"));
    expect(screen.queryByRole("tablist", { name: /variations/ })).toBeNull();
    expect(changes()).toHaveLength(1);

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "pull" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText(/Pullups uses your bodyweight/)).toBeTruthy();
  });

  it("More opens a page and the back arrow returns, with the same exercise and variation", async () => {
    renderAt("/stats?exercise=b&plan=reverse");
    await search();
    fireEvent.click(screen.getByRole("link", { name: "More: Exercise progress" }));
    expect(await screen.findByRole("heading", { name: "Exercise progress", level: 2 })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Reverse/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("link", { name: "Back to Progress" }));
    expect(await screen.findByRole("heading", { name: "Progress", level: 2 })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Reverse/ }).getAttribute("aria-selected")).toBe("true");
  });

  it.each([["Big 3", "Total"], ["Sets by muscle group", "Completed sets"], ["Time training", "Last 12 weeks"], ["Workout history", null]])("%s has its own page", async (title, inside) => {
    renderAt("/stats");
    fireEvent.click(await screen.findByRole("link", { name: `More: ${title}` }, { timeout: 4000 }));
    expect(await screen.findByRole("heading", { name: title, level: 2 })).toBeTruthy();
    if (inside) expect(screen.getByRole("heading", { name: inside })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Progress" }).getAttribute("href")).toBe("/stats");
  });

  const saveStandard = async (weight) => {
    const ex = ctx.exercises.find((e) => e.id === "b");
    await ctx.updateExerciseFields("b", { set_overrides: withFormatDetails(ex, "standard", { weight }) }, { silent: true });
  };

  it("a variation's new weight is logged by the database and charted right away", async () => {
    renderAt("/stats?exercise=b&plan=standard");
    await search();
    await saveStandard(155);
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0]).toMatch(/Nov 30, 2026.*150 → 155 lbs/);
    expect(sandboxTable("lift_history").filter((h) => h.field === "plan:standard").map((h) => h.value)).toEqual([155]);
  });

  it("before migration 013, changes are kept on the device and survive a reload", async () => {
    simulateLegacySchema("pre013");
    renderAt("/stats?exercise=b&plan=standard");
    await search();
    await saveStandard(155);
    expect(sandboxTable("lift_history").some((h) => h.field === "plan:standard")).toBe(false);
    cleanup();
    renderAt("/stats?exercise=b&plan=standard");
    await search();
    expect(changes()).toHaveLength(1);
    expect(changes()[0]).toMatch(/150 → 155 lbs/);
  });
});

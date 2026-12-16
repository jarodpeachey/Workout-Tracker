// An existing account on a database that hasn't been migrated, with messy rows.
// The sandbox impersonates the pre-migration schema (missing tables/columns,
// no per-user schedule constraint) and returns the same errors Supabase does.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { simulateLegacySchema, loadSandboxFixture, sandboxTable } from "../sandbox/fakeSupabase";

const U = "11111111-1111-1111-1111-111111111111";
const fixture = {
  user: { id: U, email: "old@example.com", created_at: "2025-06-01T00:00:00Z" },
  tables: {
    profiles: [{ id: U, timezone: "America/New_York", lift_total: 0 }],
    exercises: [
      { id: "e1", user_id: U, name: "Bench Press", type: "tensets", oneRM: "240", sixRM: 185, bodyweight: false, same_weight: false },
      { id: "e2", user_id: U, name: null, type: "reverse", sixRM: "abc", bodyweight: false, same_weight: false },
      { id: "e3", user_id: U, name: "Squat", type: "topset", oneRM: 245, bodyweight: false, same_weight: false },
      { id: "e4", user_id: U, name: "Pullups", type: "reverse", bodyweight: "true", same_weight: false, set_notes: "3 sets to failure" },
    ],
    workouts: [
      { id: "w1", user_id: U, name: "Monday", exerciseIds: "{e3,e1,ghost}", is_1rm: false, bench_variant: "reverse" },
      { id: "w2", user_id: U, name: "", exerciseIds: null, bench_variant: null },
    ],
    schedules: [
      { id: "2026-11-30", user_id: U, workout_id: "w1", completed: false, deload: false, date: null },
      { id: "garbage", user_id: U, workout_id: "w1", completed: false, date: null },
    ],
  },
};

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
  simulateLegacySchema(true);
  loadSandboxFixture(fixture);
});
afterEach(() => {
  cleanup();
  simulateLegacySchema(false);
  vi.useRealTimers();
});

describe("existing account on an un-migrated database", () => {
  it("loads every screen with placeholders instead of crashing", async () => {
    renderAt("/");
    const today = await screen.findByRole("region", { name: /today's workout/i }, { timeout: 4000 });
    expect(within(today).getByRole("heading", { name: "Monday", level: 3 })).toBeTruthy();
    // Existing users aren't pushed into the new-user walkthrough automatically
    expect(screen.queryByRole("dialog", { name: "Getting started" })).toBeNull();
    cleanup();

    renderAt("/exercises");
    expect(await screen.findByRole("heading", { name: "Untitled exercise", level: 4 }, { timeout: 4000 })).toBeTruthy();
    cleanup();

    renderAt("/workouts");
    expect(await screen.findByRole("heading", { name: "Untitled workout", level: 3 }, { timeout: 4000 })).toBeTruthy();
    cleanup();

    renderAt("/stats");
    expect(await screen.findByRole("heading", { name: "Exercise progress" }, { timeout: 4000 })).toBeTruthy();
    cleanup();

    renderAt("/settings");
    const notice = await screen.findByRole("region", { name: /Database update pending/ }, { timeout: 4000 });
    expect(notice.textContent).toMatch(/custom formats/);
    expect(notice.textContent).toMatch(/exercise formats, rest timers & custom %/);
    expect(document.body.textContent).not.toMatch(/Something went wrong/);
  });

  it("legacy formats still drive the workout (topset squat, Monday bench 3x6-8), deload works on date-id rows", async () => {
    renderAt("/schedule?view=daily");
    const squat = (await screen.findByRole("heading", { name: "Squat", level: 5 }, { timeout: 4000 })).closest("section");
    expect(within(squat).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(/220 lbs × 3/);
    const bench = screen.getByRole("heading", { name: "Bench Press", level: 5 }).closest("section");
    // Monday's Bench 3x6-8 at 185
    fireEvent.click(within(bench).getByRole("button", { name: "Show sets for Bench Press" }));
    expect(within(bench).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(/185 lbs × 6-8/);

    fireEvent.click(screen.getByRole("checkbox", { name: /deload/i }));
    await waitFor(() => expect(sandboxTable("schedules").find((r) => r.id === "2026-11-30").deload).toBe(true));
  });

  it("scheduling falls back to the legacy date-id layout when migration 002 hasn't run", async () => {
    renderAt("/schedule");
    fireEvent.click(await screen.findByRole("button", { name: /Tuesday, Dec 1: rest day\. Change workout/ }, { timeout: 4000 }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: /Workout for Tuesday/ })).getByRole("button", { name: /^Monday/ }));
    await waitFor(() => expect(sandboxTable("schedules").find((r) => r.id === "2026-12-01")?.workout_id).toBe("w1"));
  });

  it("changes needing new columns are kept on the device, then synced once the migration runs", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Bench Press", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    fireEvent.click(within(card).getByRole("tab", { name: "Setup" }));
    fireEvent.click(within(card).getByRole("radio", { name: /Light/ }));

    // UI reflects it; the database couldn't store it; a banner says so
    await waitFor(() => expect(within(card).getByRole("radio", { name: /Light/ }).getAttribute("aria-checked")).toBe("true"));
    expect(await screen.findByText(/1 change is saved on this device only/)).toBeTruthy();
    expect(sandboxTable("exercises").find((e) => e.id === "e1").rest_timer).toBeUndefined();
    cleanup();

    // Reload still shows the change (overlay)
    renderAt("/exercises");
    const again = (await screen.findByRole("heading", { name: "Bench Press", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(again).getByRole("button", { expanded: false }));
    fireEvent.click(within(again).getByRole("tab", { name: "Setup" }));
    expect(within(again).getByRole("radio", { name: /Light/ }).getAttribute("aria-checked")).toBe("true");
    cleanup();

    // Migration runs -> next load pushes it to Supabase and clears the banner
    simulateLegacySchema(false);
    renderAt("/");
    await waitFor(() => expect(sandboxTable("exercises").find((e) => e.id === "e1").rest_timer).toBe("light"), { timeout: 4000 });
    await waitFor(() => expect(screen.queryByText(/saved on this device only/)).toBeNull());
  });
});

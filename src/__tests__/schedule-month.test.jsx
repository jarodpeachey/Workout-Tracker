// The schedule's Month view: a calendar of days; tap one for a card with its workout,
// sets and time, which changes the workout or opens the day. Any month back, a year ahead.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";

const U = "66666666-6666-6666-6666-666666666666";

const fixture = ({ sessions = [], startedAt } = {}) =>
  loadSandboxFixture({
    user: { id: U, email: "month@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01" } }],
      exercises: [{ id: "p", user_id: U, name: "Pullups", format_id: "bodyweight", bodyweight: true, same_weight: false }],
      workouts: [
        { id: "w", user_id: U, name: "Quick", exerciseIds: ["p"], format_overrides: {} },
        { id: "l", user_id: U, name: "Legs", exerciseIds: ["p"], format_overrides: {} },
      ],
      schedules: [
        { id: "s1", user_id: U, date: "2026-11-02", workout_id: "w", completed: true, completed_at: "2026-11-02T18:00:00Z", ...(startedAt ? { started_at: startedAt } : {}), extra_exercises: [] },
        { id: "s2", user_id: U, date: "2026-11-04", workout_id: "w", completed: false, extra_exercises: [] },
        { id: "s3", user_id: U, date: "2026-12-02", workout_id: "l", completed: false, extra_exercises: [] },
      ],
      workout_sessions: sessions,
    },
  });

const renderMonth = () => {
  window.history.pushState({}, "", "/schedule?view=monthly");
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
  fixture();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the schedule's Month view", () => {
  it("is a tab beside Week and Day, showing this month Monday first", async () => {
    renderMonth();
    const tabs = await screen.findByRole("tablist", { name: "Schedule view" }, { timeout: 4000 });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Month", "Week", "Day"]);
    expect(within(tabs).getByRole("tab", { name: "Month" }).getAttribute("aria-selected")).toBe("true");
    const grid = screen.getByRole("grid", { name: "November 2026" });
    const cells = within(grid).getAllByRole("gridcell");
    expect(cells).toHaveLength(42); // Oct 26 through Dec 6: whole weeks
    expect(cells[0].getAttribute("aria-label")).toMatch(/^Monday, Oct 26/);
    // Done, missed and today
    expect(within(grid).getByRole("gridcell", { name: /^Monday, Nov 2: Quick, done$/ }).dataset.status).toBe("complete");
    expect(within(grid).getByRole("gridcell", { name: /^Wednesday, Nov 4: Quick, missed$/ }).dataset.status).toBe("missed");
    const today = within(grid).getByRole("gridcell", { name: /^Monday, Nov 30: rest day$/ });
    expect(today.getAttribute("aria-current")).toBe("date");
  });

  it("tapping a day opens its card; Add workout chooses one, like the week view", async () => {
    renderMonth();
    fireEvent.click(await screen.findByRole("button", { name: "Next month" }, { timeout: 4000 }));
    const grid = await screen.findByRole("grid", { name: "December 2026" });
    expect(within(grid).getByRole("gridcell", { name: /^Wednesday, Dec 2: Legs$/ }).dataset.status).toBe("planned");
    const cell = within(grid).getByRole("gridcell", { name: /^Friday, Dec 4: rest day/ });
    fireEvent.click(cell);
    expect(cell.getAttribute("aria-expanded")).toBe("true");
    const card = screen.getByRole("dialog", { name: "Friday, Dec 4" });
    expect(card.textContent).toMatch(/Rest day/);
    fireEvent.click(within(card).getByRole("button", { name: "Add workout" }));
    const picker = await screen.findByRole("dialog", { name: /Workout for Friday, Dec 4/ });
    fireEvent.click(within(picker).getByRole("button", { name: /^Quick/ }));
    await waitFor(() => expect(sandboxTable("schedules").find((r) => r.date === "2026-12-04")?.workout_id).toBe("w"));
    expect(await within(grid).findByRole("gridcell", { name: /^Friday, Dec 4: Quick/ })).toBeTruthy();
  });

  it("a finished day's card shows its sets and time, and opens the day view", async () => {
    resetSandbox();
    fixture({
      startedAt: "2026-11-02T17:15:00Z",
      sessions: [{ id: `${U}_2026-11-02`, user_id: U, date: "2026-11-02", performed: [{ exercise_id: "p", name: "Pullups", sets: [{ reps: 8, done: true }, { reps: 8, done: true }, { reps: 8, done: false }] }] }],
    });
    renderMonth();
    fireEvent.click(await screen.findByRole("gridcell", { name: /^Monday, Nov 2: Quick/ }, { timeout: 4000 }));
    const card = screen.getByRole("dialog", { name: "Monday, Nov 2" });
    expect(card.textContent).toMatch(/Quick/);
    expect(card.textContent).toMatch(/Sets done2 of 3/);
    expect(card.textContent).toMatch(/Took45 min/);
    expect(within(card).queryByRole("button", { name: /Change workout/ })).toBeNull();
    // Escape closes it; tapping again reopens
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Monday, Nov 2" })).toBeNull();
    fireEvent.click(screen.getByRole("gridcell", { name: /^Monday, Nov 2: Quick/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Monday, Nov 2" })).getByRole("button", { name: "Open day" }));
    expect(await screen.findByText("Monday, Nov 2")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Day" }).getAttribute("aria-selected")).toBe("true");
  });

  it("goes back any number of months and a year ahead", async () => {
    renderMonth();
    const next = await screen.findByRole("button", { name: "Next month" }, { timeout: 4000 });
    for (let i = 0; i < 12; i++) fireEvent.click(next);
    expect(next.disabled).toBe(true);
    const grid = screen.getByRole("grid", { name: "November 2027" });
    // Days after a year from today can't be planned
    expect(within(grid).getByRole("gridcell", { name: /^Wednesday, Dec 1: rest day$/ }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Back to this month" }));
    const prev = screen.getByRole("button", { name: "Previous month" });
    for (let i = 0; i < 30; i++) fireEvent.click(prev);
    expect(prev.disabled).toBe(false);
    expect(screen.getByRole("grid", { name: "May 2024" })).toBeTruthy();
  });
});

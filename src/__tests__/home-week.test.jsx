// Home page cards, the week strip's colors, Resume in the week view, no warm-ups, no bar on finished days
import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, loadSandboxFixture } from "../sandbox/fakeSupabase";

const U = "66666666-6666-6666-6666-666666666666";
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
  vi.setSystemTime(new Date("2026-12-02T10:00:00")); // Wednesday
  localStorage.clear();
  sessionStorage.clear();
  resetSandbox();
  loadSandboxFixture({
    user: { id: U, email: "home@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", tours: { setup: "done", firstWorkout: "done" } } }],
      exercises: [
        { id: "e", user_id: U, name: "Leg Extension", format_id: "reverse", type: "reverse", sixRM: 200 },
        { id: "b", user_id: U, name: "Bench Press", format_id: "tensets", type: "tensets", oneRM: 225 },
        { id: "q", user_id: U, name: "Squat", format_id: "tensets", type: "tensets", oneRM: 315 },
      ],
      workouts: [{ id: "w", user_id: U, name: "Legs", exerciseIds: ["e"], format_overrides: {} }],
      schedules: [
        { id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: true },
        { id: "s2", user_id: U, date: "2026-12-01", workout_id: "w", completed: false },
        { id: "s3", user_id: U, date: "2026-12-02", workout_id: "w", completed: false },
        { id: "s4", user_id: U, date: "2026-12-04", workout_id: "w", completed: false },
      ],
    },
  });
});

describe("home page", () => {
  it("Schedule and Progress cards fold away; the week strip colors done, missed, past rest and today", async () => {
    renderAt("/");
    const schedule = await screen.findByRole("region", { name: "Today's workout" }, { timeout: 4000 });
    expect(within(schedule).getByRole("button", { name: "Schedule" }).getAttribute("aria-expanded")).toBe("true");
    const days = within(schedule).getAllByRole("link");
    expect(days[0].className).toMatch(/fill-success/); // Monday: done
    expect(days[1].className).toMatch(/fill-error/); // Tuesday: missed
    expect(days[2].className).toMatch(/bg-primary/); // today
    expect(days[2].getAttribute("aria-current")).toBe("date");
    expect(days[3].className).not.toMatch(/(^| )bg-/); // Thursday: rest, still ahead (only a hover color)
    const progress = screen.getByRole("region", { name: "Progress" });
    fireEvent.click(within(progress).getByRole("button", { name: "Progress" }));
    expect(within(progress).queryByText(/to go|Add your big 3/)).toBeNull();
    expect(localStorage.getItem("p1k-card-progress")).toBe("0");
  });

  it("no club title or lift list text; a lift opens Progress with it charted", async () => {
    renderAt("/");
    const progress = await screen.findByRole("region", { name: "Progress" }, { timeout: 4000 });
    expect(within(progress).queryByText(/lb Club/)).toBeNull();
    expect(within(progress).queryByText(/Bench \+ Squat \+ Deadlift/)).toBeNull();
    expect(within(progress).getByRole("link", { name: /^Bench: .*See its progress/ }).getAttribute("href")).toBe("/stats?exercise=b");
    fireEvent.click(within(progress).getByRole("link", { name: /^Bench: / }));
    expect((await screen.findByRole("combobox", { name: "Choose exercise" }, { timeout: 4000 })).value).toBe("Bench Press");
  });

  it("the week view says Resume once today's workout is under way", async () => {
    localStorage.setItem("workout-2026-12-02-w", JSON.stringify({ "e-0": true }));
    renderAt("/schedule");
    await screen.findAllByRole("button", { name: /Resume/ }, { timeout: 4000 });
    expect(screen.getAllByRole("button").some((b) => b.textContent.trim() === "Resume")).toBe(true);
    expect(screen.queryByRole("button", { name: /^Start$/ })).toBeNull();
  });

  it("day view: no warm-up sets, Edit / Update weight in the card, and no progress bar on a finished day", async () => {
    renderAt("/schedule?view=daily");
    const card = (await screen.findByRole("heading", { name: "Leg Extension", level: 5 }, { timeout: 4000 })).closest("section");
    const rows = within(card).getAllByRole("listitem").map((li) => li.textContent);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/200 lbs × 6-8/);
    // Today: no format / rest text, no tip, no Update weight; Edit exercise at the bottom
    expect(within(card).queryByText(/Reverse Pyramid/)).toBeNull();
    expect(within(card).queryByText(/rest \d/i)).toBeNull();
    expect(within(card).queryByText(/💡/)).toBeNull();
    expect(within(card).queryByRole("button", { name: /Update weight/ })).toBeNull();
    const buttons = within(card).getAllByRole("button");
    expect(buttons[buttons.length - 1].getAttribute("aria-label")).toBe("Edit Leg Extension");
    // The exercise you're on can't be folded
    expect(within(card).queryByRole("button", { name: /sets for Leg Extension/ })).toBeNull();
    expect(screen.getByRole("progressbar", { name: "Sets completed" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Previous day/ }));
    fireEvent.click(screen.getByRole("button", { name: /Previous day/ }));
    expect(await screen.findByRole("heading", { name: "Legs" })).toBeTruthy();
    expect(screen.queryByRole("progressbar", { name: "Sets completed" })).toBeNull();
  });
});

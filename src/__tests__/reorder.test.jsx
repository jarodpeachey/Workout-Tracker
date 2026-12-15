// Drag-to-reorder (day view, workout editor, format builder) and weekly day states.
// The drag gesture itself is dnd-kit's job (jsdom has no layout); these cover what we own:
// grips are present and labelled, the saved day order is honoured, finished exercises
// are pinned at the top, and the weekly view's filled states.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard } from "./startWorkout";
import App from "../App";
import { resetSandbox } from "../sandbox/fakeSupabase";

const hasSeed = fs.existsSync(path.resolve(__dirname, "../sandbox/seed.local.json"));
const DAY_KEY = "workout-2026-11-30-8e024dd8-e6c9-4d78-9c78-ef1555088d9c";

const renderAt = (route) => {
  window.history.pushState({}, "", route);
  return render(
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  );
};
const cardNames = () => [...document.querySelectorAll("section[data-status] h5")].map((h) => h.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T10:00:00"));
  localStorage.clear();
  resetSandbox();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe.skipIf(!hasSeed)("reordering", () => {
  it("day view: every unfinished exercise has a grip, and today's saved order is used", async () => {
    renderAt("/schedule?view=daily");
    await screen.findByRole("heading", { name: "Squat", level: 5 }, { timeout: 4000 });
    const original = cardNames();
    expect(original.length).toBeGreaterThan(2);
    for (const name of original) expect(screen.getByRole("button", { name: `Reorder ${name}` })).toBeTruthy();
    cleanup();

    // Same day, with a dragged order saved on this device: last exercise moved to the front
    const seed = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../sandbox/seed.local.json"), "utf8")).tables;
    const workout = seed.workouts.find((w) => DAY_KEY.endsWith(w.id));
    const exIds = (workout.exercise_ids || workout.exerciseIds).filter((id) => seed.exercises.some((e) => e.id === id));
    const moved = [exIds[exIds.length - 1], ...exIds.slice(0, -1)];
    localStorage.setItem(`${DAY_KEY}-order`, JSON.stringify(moved));
    renderAt("/schedule?view=daily");
    await screen.findByRole("heading", { name: "Squat", level: 5 }, { timeout: 4000 });
    expect(cardNames()).toEqual([original[original.length - 1], ...original.slice(0, -1)]);
  });

  it("day view: finishing an exercise pins it at the top and removes its grip", async () => {
    renderAt("/schedule?view=daily");
    await screen.findByRole("heading", { name: "Squat", level: 5 }, { timeout: 4000 });
    await startStandard();
    const names = cardNames();
    const third = names[2];
    // Open the third exercise and tick every set
    const sectionOf = () => screen.getByRole("heading", { name: third, level: 5 }).closest("section");
    fireEvent.click(await screen.findByRole("button", { name: `Show sets for ${third}` }));
    // Re-query each time: the list can re-render while data settles
    const count = (await within(sectionOf()).findAllByRole("checkbox")).length;
    for (let i = 0; i < count; i++) fireEvent.click(within(sectionOf()).getAllByRole("checkbox")[i]);
    expect(cardNames()[0]).toBe(third);
    expect(screen.queryByRole("button", { name: `Reorder ${third}` })).toBeNull();
    expect(screen.getByRole("button", { name: `Reorder ${names[0]}` })).toBeTruthy();
    // The order sticks for the day
    cleanup();
    renderAt("/schedule?view=daily");
    await screen.findByRole("heading", { name: third, level: 5 }, { timeout: 4000 });
    expect(cardNames()[0]).toBe(third);
  });

  it("workout editor and format builder use grips instead of up/down arrows", async () => {
    renderAt("/workouts");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Friday" }, { timeout: 4000 }));
    const editor = await screen.findByRole("dialog", { name: "Edit Friday" });
    expect(within(editor).getAllByRole("button", { name: /^Reorder / }).length).toBeGreaterThan(1);
    expect(within(editor).queryByRole("button", { name: "Move up" })).toBeNull();
    cleanup();

    renderAt("/settings/formats");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Top Set + Back-Off Sets" }, { timeout: 4000 }));
    const builder = await screen.findByRole("dialog", { name: "Edit Top Set + Back-Off Sets" });
    expect(within(builder).getByRole("button", { name: "Reorder set 1" })).toBeTruthy();
    expect(within(builder).queryByRole("button", { name: "Move set up" })).toBeNull();
  });
});

describe.skipIf(!hasSeed)("past days in the daily view", () => {
  const goBack = async (n) => {
    await screen.findByRole("heading", { name: "Squat", level: 5 }, { timeout: 4000 });
    for (let i = 0; i < n; i++) fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
  };

  it("a completed past day is read-only and washed green, with no live mode or glow", async () => {
    renderAt("/schedule?view=daily");
    await goBack(2); // Sat Nov 28 (completed)
    const cards = await screen.findAllByRole("heading", { level: 5 });
    const sections = cards.map((h) => h.closest("section"));
    expect(sections.every((x) => x.dataset.status === "complete")).toBe(true);
    expect(sections.every((x) => x.className.includes("ex-complete"))).toBe(true);
    expect(document.querySelector("section.glow")).toBeNull();
    expect(screen.queryByRole("button", { name: /live/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Reorder / })).toBeNull();
    // Cards still expand; sets are shown as done (green) and can't be changed
    const first = sections[0];
    fireEvent.click(within(first).getByRole("button", { name: /Show sets for/ }));
    const boxes = within(first).getAllByRole("checkbox");
    expect(boxes.every((b) => b.checked && b.disabled)).toBe(true);
    expect(first.querySelectorAll('[data-set-status="done"]').length).toBe(boxes.length);
  });

  it("a missed past day is read-only and washed red, with no Log as done", async () => {
    renderAt("/schedule?view=daily");
    await goBack(4); // Thu Nov 26 (missed)
    const sections = (await screen.findAllByRole("heading", { level: 5 })).map((h) => h.closest("section"));
    expect(sections.every((x) => x.dataset.status === "missed" && x.className.includes("ex-missed"))).toBe(true);
    expect(screen.getAllByText("Missed").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Log as done/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /live/i })).toBeNull();
    fireEvent.click(within(sections[0]).getByRole("button", { name: /Show sets for/ }));
    expect(sections[0].querySelectorAll('[data-set-status="missed"]').length).toBeGreaterThan(0);
  });
});

describe.skipIf(!hasSeed)("weekly view", () => {
  it("finished days are filled green, missed days red, and there's no deload toggle", async () => {
    renderAt("/schedule");
    await screen.findByRole("button", { name: /Monday, Nov 30/ }, { timeout: 4000 });
    expect(screen.queryByRole("checkbox", { name: /deload/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Previous week" }));
    const day = (label) => screen.getByRole("button", { name: new RegExp(`^${label}:`) }).closest("[class*='rounded-lg']");
    const done = day("Tuesday, Nov 24");
    expect(done.dataset.status).toBe("complete");
    expect(done.style.background).toContain("var(--complete-bg)");
    expect(within(done).getByText("Done")).toBeTruthy();
    const missed = day("Wednesday, Nov 25");
    expect(missed.dataset.status).toBe("missed");
    expect(missed.style.background).toContain("var(--missed-bg)");
    expect(within(missed).getByText("Missed")).toBeTruthy();
  });
});

describe.skipIf(!hasSeed)("deload % and hidden completion stats", () => {
  it("a custom deload % from Settings drives the daily view", async () => {
    renderAt("/settings");
    const select = await screen.findByLabelText("Deload (% lighter)", {}, { timeout: 4000 });
    expect(select.value).toBe("25");
    fireEvent.change(select, { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    cleanup();

    renderAt("/schedule?view=daily");
    const deload = await screen.findByRole("checkbox", { name: /deload/i }, { timeout: 4000 });
    expect(screen.getByText(/lighten today's weights by 10%/)).toBeTruthy();
    fireEvent.click(deload);
    expect(await screen.findByText(/Deload \(−10%\)/)).toBeTruthy();
    const squat = screen.getByRole("heading", { name: "Squat", level: 5 }).closest("section");
    // Squat top triple is 220; 10% lighter = 198 → rounds to 200
    expect(squat.textContent).toMatch(/200 lbs × 3/);
  });

  it("workout completion counts, streaks and % are hidden", async () => {
    renderAt("/");
    await screen.findByRole("heading", { name: "Monday", level: 3 }, { timeout: 4000 });
    expect(screen.queryByText("Workouts completed")).toBeNull();
    expect(screen.queryByText("Week streak")).toBeNull();
    expect(screen.queryByText("Last 30 days")).toBeNull();
    cleanup();
    renderAt("/stats");
    await screen.findByText("Big 3 total", {}, { timeout: 4000 });
    expect(screen.queryByText("Completion")).toBeNull();
    expect(screen.queryByText("Streak")).toBeNull();
  });
});

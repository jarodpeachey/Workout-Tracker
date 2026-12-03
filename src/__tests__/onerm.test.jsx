// Per-exercise 1RM tests, 1RM test settings, and the live view's Finish flow.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";
import { getPlanFor } from "../lib/formats";

const hasSeed = fs.existsSync(path.resolve(__dirname, "../sandbox/seed.local.json"));

const renderAt = (route) => {
  window.history.pushState({}, "", route);
  return render(
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  );
};

/** z-index from a Tailwind class like z-[95] / z-50 on the element or an ancestor. */
const zOf = (el) => {
  for (let n = el; n; n = n.parentElement) {
    const m = String(n.className || "").match(/(?:^|\s)z-\[?(\d+)\]?/);
    if (m) return Number(m[1]);
  }
  return 0;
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

describe.skipIf(!hasSeed)("per-exercise 1RM tests (real account)", () => {
  it("an old whole-workout 1RM day converts to per-exercise tests with identical sets", async () => {
    const before = sandboxTable("workouts").find((w) => w.name === "Squat + Bench 1RM");
    const exercises = sandboxTable("exercises");
    const formats = sandboxTable("formats");
    const planOf = (w) => before.exerciseIds.map((id) => getPlanFor(exercises.find((e) => e.id === id), { workout: w, customFormats: formats }).plan);
    const expected = JSON.stringify(planOf(before));

    renderAt("/workouts");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Squat + Bench 1RM" }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Squat + Bench 1RM" });
    // No whole-workout checkbox / description any more
    expect(within(dialog).queryByText(/1RM test day/)).toBeNull();
    expect(within(dialog).queryByText(/Ramps up to a new max attempt/)).toBeNull();
    // Bench + Squat are tests, and so is Weighted Chinups: a same-weight format,
    // but it has a 1RM saved, so it can ramp up to a max attempt too
    expect(within(dialog).getByRole("button", { name: "1RM test for Bench Press" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(dialog).getByRole("button", { name: "1RM test for Squat" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(dialog).getByRole("button", { name: "1RM test for Weighted Chinups" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      const after = sandboxTable("workouts").find((w) => w.id === before.id);
      expect(after.is_1rm).toBe(false);
      expect(Object.values(after.format_overrides).filter((v) => v === "test:1rm")).toHaveLength(3);
      expect(JSON.stringify(planOf(after))).toBe(expected);
    });
  });

  it("can turn a 1RM test on for a single exercise in a normal workout", async () => {
    renderAt("/workouts");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Pull" }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Pull" });
    fireEvent.click(within(dialog).getByRole("button", { name: "1RM test for Deadlift" }));
    expect(within(dialog).getByText("1RM test in this workout")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => {
      const pull = sandboxTable("workouts").find((w) => w.name === "Pull");
      const deadlift = sandboxTable("exercises").find((e) => e.name === "Deadlift");
      expect(pull.format_overrides[deadlift.id]).toBe("test:1rm");
    });
    const card = screen.getByRole("heading", { name: /^Pull/, level: 3 }).closest(".card");
    expect(within(card).getAllByText("1RM test")).toHaveLength(2); // badge on the card + the Deadlift row
    expect(within(card).getAllByText("Reverse Pyramid").length).toBeGreaterThan(0); // others unchanged
  });

  it("1RM test settings change the ramp (warm-ups, attempt %, jumps)", async () => {
    renderAt("/settings#onerm");
    const section = await screen.findByRole("region", { name: /1RM test format/ }, { timeout: 4000 });
    expect(within(section).getAllByRole("listitem")).toHaveLength(7); // 6 warm-ups + attempt
    fireEvent.change(within(section).getByLabelText("Warm-up sets"), { target: { value: "4" } });
    fireEvent.change(within(section).getByLabelText(/Attempt/), { target: { value: "102.5" } });
    fireEvent.change(within(section).getByLabelText("Jump 1"), { target: { value: "2.5" } });
    expect(within(section).getAllByRole("listitem")).toHaveLength(5);
    expect(within(section).getAllByRole("listitem")[4].textContent).toMatch(/245 lbs × 1/); // 240 * 1.025
    fireEvent.click(within(section).getByRole("button", { name: "Save 1RM test" }));
    await waitFor(() => {
      const profile = sandboxTable("profiles")[0];
      expect(profile.settings.oneRMTest).toEqual({ warmups: 4, attemptPct: 102.5, jumps: [2.5, 10] });
    });
  });
});

describe("live view: finishing", () => {
  const U = "33333333-3333-3333-3333-333333333333";
  it("Finish workout opens the finish popover above the player", async () => {
    loadSandboxFixture({
      user: { id: U, email: "finish@example.com", created_at: "2026-01-01T00:00:00Z" },
      tables: {
        profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false } }],
        exercises: [{ id: "p", user_id: U, name: "Pullups", format_id: "bodyweight", bodyweight: true, same_weight: false }],
        workouts: [{ id: "w", user_id: U, name: "Quick", exerciseIds: ["p"], format_overrides: {} }],
        schedules: [{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false }],
      },
    });
    renderAt("/schedule?view=daily&live=1");
    const live = await screen.findByRole("dialog", { name: "Quick — live workout" }, { timeout: 4000 });
    for (let i = 0; i < 3; i++) fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    // Close the auto prompt, then use the player's own Finish button
    fireEvent.click(await screen.findByRole("button", { name: "Not yet" }));
    fireEvent.click(within(live).getByRole("button", { name: /Finish workout/ }));
    const prompt = await screen.findByText("Done with your workout?");
    expect(zOf(prompt)).toBeGreaterThan(zOf(live));
    fireEvent.click(within(prompt.closest(".card")).getByRole("button", { name: "Finish workout" }));
    await waitFor(() => expect(sandboxTable("schedules")[0].completed).toBe(true));
  });
});

describe("1RM test attempts in the live view", () => {
  const U = "55555555-5555-5555-5555-555555555555";
  it("asks +5 / +10, then 'go again?' after every attempt until you stop, then saves the new 1RM", async () => {
    loadSandboxFixture({
      user: { id: U, email: "attempts@example.com", created_at: "2026-01-01T00:00:00Z" },
      tables: {
        profiles: [{ id: U, settings: { onboardedAt: "2026-01-01", restTimerAuto: false } }],
        exercises: [{ id: "b", user_id: U, name: "Bench Press", format_id: "tensets", type: "tensets", oneRM: 200 }],
        workouts: [{ id: "w", user_id: U, name: "Max day", exerciseIds: ["b"], format_overrides: { b: "test:1rm" } }],
        schedules: [{ id: "s1", user_id: U, date: "2026-11-30", workout_id: "w", completed: false }],
      },
    });
    renderAt("/schedule?view=daily&live=1");
    const live = await screen.findByRole("dialog", { name: "Max day — live workout" }, { timeout: 4000 });
    // 6 warm-ups, then the first attempt asks how much over the current 1RM
    for (let i = 0; i < 6; i++) fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    expect(within(live).getByText(/how much over 200 lbs/i)).toBeTruthy();
    fireEvent.click(within(live).getByRole("button", { name: "+5 lbs" }));
    fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    // Made 205: go again
    expect(live.querySelector("[data-next-attempt]").textContent).toMatch(/205 lbs done. Go again?/);
    expect(screen.queryByText("Done with your workout?")).toBeNull();
    fireEvent.click(within(live).getByRole("button", { name: "+10 lbs" }));
    expect(within(live).getByRole("button", { name: /Set 8: 215 lbs × 1/ })).toBeTruthy();
    fireEvent.click(within(live).getByRole("button", { name: /^Set complete$/ }));
    // Made 215: stop, and the new 1RM starts at the heaviest attempt
    expect(live.querySelector("[data-next-attempt]").textContent).toMatch(/215 lbs done. Go again?/);
    fireEvent.click(within(live).getByRole("button", { name: "No, save my new 1RM" }));
    const input = await screen.findByLabelText(/1 Rep Max/);
    expect(input.value).toBe("215");
    fireEvent.click(screen.getByRole("button", { name: "Save 1RM" }));
    await waitFor(() => expect(sandboxTable("exercises").find((e) => e.id === "b").oneRM).toBe(215));
  });
});

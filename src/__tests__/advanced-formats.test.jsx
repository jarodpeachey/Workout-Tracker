// Advanced tab with several formats, and exercise variations
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, loadSandboxFixture, sandboxTable } from "../sandbox/fakeSupabase";

const U = "44444444-4444-4444-4444-444444444444";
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
  resetSandbox();
  loadSandboxFixture({
    user: { id: U, email: "formats@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01" } }],
      exercises: [
        { id: "b", user_id: U, name: "Bench Press", format_id: "tensets", type: "tensets", oneRM: 240, sixRM: 205, threeRM: 225 },
        { id: "s", user_id: U, name: "Squat", format_id: "tensets", type: "tensets", oneRM: 315 },
      ],
      workouts: [
        { id: "w1", user_id: U, name: "Monday", exerciseIds: ["b", "s"], format_overrides: {} },
        { id: "w2", user_id: U, name: "Friday", exerciseIds: ["b"], format_overrides: { b: "legacy:bench_threes" } },
        { id: "w3", user_id: U, name: "Test day", exerciseIds: ["b"], format_overrides: { b: "test:1rm" } },
      ],
      schedules: [],
    },
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const openCard = async (name) => {
  const card = (await screen.findByRole("heading", { name, level: 4 }, { timeout: 4000 })).closest(".card");
  fireEvent.click(within(card).getByRole("button", { expanded: false }));
  return card;
};
const editWorkout = async (name) => {
  fireEvent.click(await screen.findByRole("button", { name: `Edit ${name}` }, { timeout: 4000 }));
  return screen.findByRole("dialog", { name: `Edit ${name}` });
};

describe("Advanced tab with several formats", () => {
  it("switches between formats without crashing", async () => {
    renderAt("/exercises");
    const card = await openCard("Bench Press");
    fireEvent.click(within(card).getByRole("tab", { name: "Advanced" }));
    const tabList = () => within(card).getByRole("tablist", { name: "Format to customize" });
    const names = within(tabList()).getAllByRole("tab").map((t) => t.textContent.replace(" •", ""));
    expect(names.length).toBeGreaterThanOrEqual(3);
    for (const name of [...names, names[0]]) {
      fireEvent.click(within(tabList()).getByRole("tab", { name: new RegExp(name.replace(/[()+]/g, ".")) }));
      expect(within(tabList()).getByRole("tab", { selected: true }).textContent).toContain(name);
      expect(within(card).getByText(/Fine-tune the percentages/)).toBeTruthy();
    }
  });
});

describe("variations", () => {
  it("a format a workout already uses counts as a variation", async () => {
    renderAt("/exercises");
    const card = await openCard("Bench Press");
    const list = within(card).getByRole("list", { name: "Bench Press variations" });
    expect(list.textContent).toMatch(/Bench 3x3-5/);
    expect(list.textContent).toMatch(/Friday/);
  });

  it("an exercise without variations cannot be switched in a workout", async () => {
    renderAt("/workouts");
    const dialog = await editWorkout("Monday");
    fireEvent.click(within(dialog).getByRole("button", { name: "Variation of Squat in this workout" }));
    expect(within(dialog).getByText(/Squat always uses UFpwrLifter Program/)).toBeTruthy();
    expect(within(dialog).queryByLabelText("Variation in this workout")).toBeNull();
  });

  it("add a variation on the exercise, then pick it in a workout", async () => {
    renderAt("/exercises");
    const card = await openCard("Squat");
    fireEvent.change(within(card).getByRole("combobox", { name: "Add a variation to Squat" }), { target: { value: "reverse" } });
    await waitFor(() => expect(sandboxTable("exercises").find((e) => e.id === "s").set_overrides._variations).toEqual([{ id: "reverse" }]));
    cleanup();
    renderAt("/workouts");
    const dialog = await editWorkout("Monday");
    fireEvent.click(within(dialog).getByRole("button", { name: "Variation of Squat in this workout" }));
    const select = within(dialog).getByLabelText("Variation in this workout");
    expect([...select.options].map((o) => o.textContent)).toEqual(["Default (UFpwrLifter Program)", "Reverse Pyramid"]);
  });

  it("removing a variation puts workouts using it back on the default", async () => {
    renderAt("/exercises");
    const card = await openCard("Bench Press");
    fireEvent.click(within(card).getByRole("button", { name: "Remove variation Bench 3x3-5" }));
    await waitFor(
      () => {
        expect(sandboxTable("workouts").find((w) => w.id === "w2").format_overrides).toEqual({});
        expect(sandboxTable("exercises").find((e) => e.id === "b").set_overrides._variations).toEqual([]);
      },
      { timeout: 4000 }
    );
    // ...and it can be added back
    const add = within(card).getByRole("combobox", { name: "Add a variation to Bench Press" });
    expect([...add.options].map((o) => o.textContent)).toContain("Bench 3x3-5");
  });
});

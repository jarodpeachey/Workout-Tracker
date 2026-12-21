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
  fireEvent.click(within(card).getByRole("tab", { name: "Sets" })); // format, sets and variations
  return card;
};
const editWorkout = async (name) => {
  fireEvent.click(await screen.findByRole("button", { name: `Edit ${name}` }, { timeout: 4000 }));
  return screen.findByRole("dialog", { name: `Edit ${name}` });
};

const openSetup = async (name) => {
  const card = await openCard(name);
  fireEvent.click(within(card).getByRole("tab", { name: "Setup" }));
  return card;
};

describe("Sets tab: one variation at a time", () => {
  it("the variation picked above the tabs switches the table, without crashing", async () => {
    renderAt("/exercises");
    const card = await openCard("Bench Press");
    const picker = within(card).getByRole("radiogroup", { name: "Editing" });
    const names = within(picker).getAllByRole("radio").map((r) => r.textContent);
    expect(names.length).toBeGreaterThanOrEqual(3); // default, Bench 3x3-5, 1RM test days
    expect(names[0]).toContain("UFpwrLifter Program");
    expect(within(card).queryByRole("combobox", { name: "Variation" })).toBeNull();
    for (const name of [...names, names[0]]) {
      fireEvent.click(within(card).getByRole("radio", { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }));
      expect(within(card).getByRole("radio", { checked: true }).textContent).toBe(name);
      expect(within(card).getAllByRole("table")).toHaveLength(1);
    }
  });

  it("each variation has its own working weight, rep target and rest", async () => {
    renderAt("/exercises");
    const card = await openCard("Bench Press");
    // The card header lists every format
    expect(within(card).getByTestId("exercise-formats").textContent).toMatch(/UFpwrLifter Program, .*Bench 3x3-5/);
    fireEvent.click(within(card).getByRole("tab", { name: "Plan" }));
    fireEvent.click(within(card).getByRole("radio", { name: /Bench 3x3-5/ }));
    const input = await within(card).findByLabelText(/Bench 3x3-5 Weight/);
    // No notes under the weights; the plan is headed Format
    expect(within(card).queryByText(/is worked out from it|Your best single/)).toBeNull();
    expect(within(card).getByRole("heading", { name: "Format", level: 5 }).className).toMatch(/subheading/);
    fireEvent.change(input, { target: { value: "205" } });
    fireEvent.blur(input);
    await waitFor(
      () => {
        const b = sandboxTable("exercises").find((e) => e.id === "b");
        const id = Object.keys(b.set_overrides._vdata || {})[0];
        expect(b.set_overrides._vdata?.[id]?.weight).toBe(205);
      },
      { timeout: 4000 }
    );
  });

  it("one format: no dropdown, just its name and its sets", async () => {
    renderAt("/exercises");
    const card = await openCard("Squat");
    expect(within(card.querySelector("button[aria-expanded]")).queryByText(/^weight$/i)).toBeNull(); // no "WEIGHT" under the number in the header
    expect(within(card).queryByRole("combobox", { name: "Variation" })).toBeNull();
    expect(within(card).getByText("UFpwrLifter Program", { selector: "span" })).toBeTruthy();
    expect(within(card).getByRole("table")).toBeTruthy();
    // Set numbers only (no TOP / BO labels); AMRAP is a toggle
    expect(within(card).getByRole("table").textContent).not.toMatch(/\bTOP\b|\bBO\b|Back-off|Top set/);
  });

  it("the Format pencil opens Setup at its formats", async () => {
    renderAt("/exercises");
    const card = await openCard("Squat");
    fireEvent.click(within(card).getByRole("tab", { name: "Plan" }));
    fireEvent.click(within(card).getByRole("button", { name: "Change format" }));
    expect(within(card).getByRole("tab", { name: "Setup" }).getAttribute("aria-selected")).toBe("true");
    expect(within(card).getByRole("heading", { name: "Formats", level: 5 })).toBeTruthy();
  });
});

describe("formats and variations (Setup tab)", () => {
  const pillNames = (card, name) =>
    [...within(card).getByRole("list", { name: `${name} formats` }).querySelectorAll("li")].map((li) => ({
      text: li.textContent,
      kind: li.getAttribute("data-format-pill"),
    }));

  it("the default and every variation are pills; a format a workout already uses counts", async () => {
    renderAt("/exercises");
    const card = await openSetup("Bench Press");
    const pills = pillNames(card, "Bench Press");
    expect(pills[0]).toMatchObject({ kind: "default" });
    expect(pills[0].text).toMatch(/UFpwrLifter Program/);
    expect(pills.some((p) => p.kind === "variation" && /Bench 3x3-5/.test(p.text))).toBe(true);
  });

  it("in a workout, only exercises with variations get a format dropdown", async () => {
    renderAt("/workouts");
    const dialog = await editWorkout("Monday");
    expect(within(dialog).queryByRole("combobox", { name: "Variation of Squat in this workout" })).toBeNull();
    const bench = within(dialog).getByRole("combobox", { name: "Variation of Bench Press in this workout" });
    expect([...bench.options].map((o) => o.textContent)).toEqual(["UFpwrLifter Program (default)", "Bench 3x3-5"]);
  });

  it("add a variation, then pick it in a workout", async () => {
    renderAt("/exercises");
    const card = await openSetup("Squat");
    fireEvent.click(within(card).getByRole("button", { name: "Add variation" }));
    const sheet = await screen.findByRole("dialog", { name: "Add a variation" });
    fireEvent.change(within(sheet).getByLabelText("Format"), { target: { value: "reverse" } });
    // Its own numbers: weight, working sets, rest
    fireEvent.change(within(sheet).getByLabelText(/Reverse Pyramid Weight/), { target: { value: "185" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "More working sets" }));
    fireEvent.click(within(sheet).getByRole("radio", { name: /Heavy/ }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Add variation" }));
    await waitFor(() => {
      const o = sandboxTable("exercises").find((e) => e.id === "s").set_overrides;
      expect(o._variations).toEqual([{ id: "reverse" }]);
      expect(o._vdata.reverse).toMatchObject({ weight: 185 });
      expect(o["extra:reverse"]).toHaveLength(1);
    });
    // The card shows the variation's own numbers (they used to be dropped when the app reloaded the exercise)
    fireEvent.click(within(card).getByRole("tab", { name: "Plan" }));
    expect((await within(card).findByLabelText(/^Reverse Pyramid Weight/)).value).toBe("185");
    cleanup();
    renderAt("/workouts");
    const dialog = await editWorkout("Monday");
    const select = within(dialog).getByRole("combobox", { name: "Variation of Squat in this workout" });
    expect([...select.options].map((o) => o.textContent)).toEqual(["UFpwrLifter Program (default)", "Reverse Pyramid"]);
    fireEvent.change(select, { target: { value: "reverse" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sandboxTable("workouts").find((w) => w.id === "w1").format_overrides).toEqual({ s: "reverse" }));
  });

  it("removing a variation asks first, then puts workouts using it back on the default", async () => {
    renderAt("/exercises");
    const card = await openSetup("Bench Press");
    fireEvent.click(within(card).getByRole("button", { name: "Remove variation Bench 3x3-5" }));
    expect(await screen.findByText("Remove Bench 3x3-5?")).toBeTruthy();
    expect(screen.getByText(/Friday will go back to UFpwrLifter Program/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(
      () => {
        expect(sandboxTable("workouts").find((w) => w.id === "w2").format_overrides).toEqual({});
        expect(sandboxTable("exercises").find((e) => e.id === "b").set_overrides._variations).toEqual([]);
      },
      { timeout: 4000 }
    );
    expect(pillNames(card, "Bench Press")).toHaveLength(1);
  });

  it("any variation can be made the default; the old default becomes a variation", async () => {
    renderAt("/exercises");
    const card = await openSetup("Bench Press");
    fireEvent.click(within(card).getByRole("button", { name: "Make Bench 3x3-5 the default" }));
    await waitFor(() => {
      const row = sandboxTable("exercises").find((e) => e.id === "b");
      expect(row.format_id).toBe("legacy:bench_threes");
      expect(row.set_overrides._variations).toEqual([{ id: "tensets" }]);
    });
    const pills = pillNames(card, "Bench Press");
    expect(pills[0].text).toMatch(/Bench 3x3-5/);
    expect(pills.some((p) => p.kind === "variation" && /UFpwrLifter Program/.test(p.text))).toBe(true);
  });
});

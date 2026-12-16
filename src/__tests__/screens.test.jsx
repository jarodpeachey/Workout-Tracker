// Smoke tests: every screen and sheet renders without hitting the error boundary.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard } from "./startWorkout";
import App from "../App";
import { resetSandbox } from "../sandbox/fakeSupabase";
import { supabase } from "../utils/supabaseClient";

const hasSeed = fs.existsSync(path.resolve(__dirname, "../sandbox/seed.local.json"));
const CRASH = /Something went wrong on this screen/;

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
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe.skipIf(!hasSeed)("signed-in screens", () => {
  it("progress page: table, chart and workout log", async () => {
    renderAt("/stats");
    expect(await screen.findByRole("heading", { name: "Exercise progress" }, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Workout log" })).toBeTruthy();
    // Squat tracks its 1RM (its format's basis); Leg Extension tracks its 6RM
    const table = screen.getByRole("table");
    expect(within(table).getByText("Squat").closest("tr").textContent).toMatch(/1RM/);
    // Progress tracks 1RMs only: Leg Extension (6RM only) isn't listed
    expect(within(table).queryByText("Leg Extension")).toBeNull();
    expect(within(table).getByText("Bench Press").closest("tr").textContent).toMatch(/1RM/);
    expect(document.body.textContent).not.toMatch(CRASH);
  });

  it("weekly schedule renders the week and opens the picker", async () => {
    renderAt("/schedule");
    const today = await screen.findByRole("button", { name: /Monday, Nov 30: Monday\. Change workout/ }, { timeout: 4000 });
    fireEvent.click(today);
    expect(await screen.findByRole("dialog", { name: /Workout for Monday/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Repeat this week/ })).toBeTruthy();
  });

  it("add exercise sheet: search the library and set up a lift", async () => {
    renderAt("/exercises");
    fireEvent.click(await screen.findByRole("button", { name: "Add" }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "Add exercise" });
    fireEvent.change(within(dialog).getByLabelText("Search exercises"), { target: { value: "rdl" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Romanian Deadlift/ }));
    const setup = await screen.findByRole("dialog", { name: "Romanian Deadlift" });
    fireEvent.change(within(setup).getByLabelText(/Reverse Pyramid Weight/), { target: { value: "225" } });
    expect(within(setup).getByText(/Your sets/)).toBeTruthy();
    expect(within(setup).getByText(/225 lbs × 6-8/)).toBeTruthy();
    // No warm-up sets: the plan starts at the working weight
    expect(within(setup).queryByRole("group", { name: "Warm-up sets" })).toBeNull();
    fireEvent.click(within(screen.getByRole("dialog", { name: "Romanian Deadlift" })).getByRole("button", { name: "Save" }));
    await waitFor(async () => {
      const { data } = await supabase.from("exercises").select("*").eq("name", "Romanian Deadlift").single();
      expect(data).toBeTruthy();
    });
  });

  it("Sets tab: add a set; no warm-up rows", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Leg Extension", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    fireEvent.click(within(card).getByRole("tab", { name: "Sets" }));
    expect(within(card).queryByRole("group", { name: "Warm-up sets" })).toBeNull();
    expect(within(card).getAllByLabelText(/^Set \d+ reps$/)).toHaveLength(3); // 6-8, 8-10, 10-12
    expect(within(card).queryByText(/Warm-up · off|^Off$/)).toBeNull();
    expect(within(card).queryByLabelText(/Unused warm-up/)).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: "Add set" }));
    expect(card.querySelectorAll('[data-set-row="added"]')).toHaveLength(1);
    await waitFor(
      async () => {
        const { data } = await supabase.from("exercises").select("*").eq("name", "Leg Extension").single();
        expect(data.set_overrides?.["extra:reverse"]).toHaveLength(1);
      },
      { timeout: 4000 }
    );
  });

  it("Sets tab: remove a working set with its X (warm-ups have none)", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Leg Extension", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    fireEvent.click(within(card).getByRole("tab", { name: "Sets" }));
    expect(within(card).queryByRole("group", { name: "Working sets" })).toBeNull();
    const before = within(card).getAllByRole("button", { name: /^Remove set/ });
    expect(before).toHaveLength(3); // top set + 2 back-offs
    const rowsBefore = within(card).getAllByLabelText(/^Set \d+ reps$/).length;
    fireEvent.click(before[0]);
    await waitFor(() => expect(within(card).getAllByRole("button", { name: /^Remove set/ })).toHaveLength(2));
    expect(within(card).getAllByLabelText(/^Set \d+ reps$/)).toHaveLength(rowsBefore - 1);
    await waitFor(
      async () => {
        const { data } = await supabase.from("exercises").select("*").eq("name", "Leg Extension").single();
        expect(data.set_overrides?.reverse?.filter((o) => o?.skip)).toHaveLength(1);
      },
      { timeout: 4000 }
    );
  });

  it("workout editor opens with existing overrides", async () => {
    renderAt("/workouts");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Friday" }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Friday" });
    const select = within(dialog).getByRole("combobox", { name: "Variation of Bench Press in this workout" });
    expect(select.options[select.selectedIndex].textContent).toBe("Bench 3x3-5");
  });

  it("Sets tab: change a % and the workout plan follows", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Leg Extension", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    // Setup has the light/medium/heavy picker
    fireEvent.click(within(card).getByRole("tab", { name: "Setup" }));
    expect(within(card).getByRole("radiogroup", { name: "Rest timer" })).toBeTruthy();
    fireEvent.click(within(card).getByRole("radio", { name: /Light/ }));
    fireEvent.click(within(card).getByRole("tab", { name: "Sets" }));
    const pct = within(card).getByLabelText("Set 1 percent");
    expect(pct.value).toBe("100");
    fireEvent.change(pct, { target: { value: "90" } });
    // 90% of 6RM 210 = 189 -> 190, and the weight box follows
    expect(within(card).getByLabelText("Set 1 weight").value).toBe("190");
    await waitFor(
      async () => {
        const { data } = await supabase.from("exercises").select("*").eq("name", "Leg Extension").single();
        expect(data.set_overrides).toEqual({ reverse: [null, null, null, { pct: 90 }] });
        expect(data.rest_timer).toBe("light");
      },
      { timeout: 4000 }
    );
    // Typing a weight sets the % (170 / 210 = 80.95%)
    fireEvent.change(within(card).getByLabelText("Set 2 weight"), { target: { value: "170" } });
    expect(within(card).getByLabelText("Set 2 percent").value).toBe("80.95");
    // 75% of 210 = 157.5 -> 160
    fireEvent.change(within(card).getByLabelText("Set 3 percent"), { target: { value: "75" } });
    expect(within(card).getByLabelText("Set 3 weight").value).toBe("160");
    await waitFor(
      async () => {
        const { data } = await supabase.from("exercises").select("*").eq("name", "Leg Extension").single();
        expect(data.set_overrides.reverse.slice(3)).toEqual([{ pct: 90 }, { pct: 80.95 }, { pct: 75 }]);
      },
      { timeout: 4000 }
    );
  });

  it("settings: tabs, rest timers, light/dark switch and color themes", async () => {
    renderAt("/settings");
    // Training is the first tab; other tabs' sections are hidden until picked
    const trainingTab = await screen.findByRole("tab", { name: "Training" }, { timeout: 4000 });
    expect(trainingTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("region", { name: "Rest timers" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Workouts & timers" }));
    const timers = await screen.findByRole("region", { name: "Rest timers" });
    expect(within(timers).getByLabelText("Light rest")).toBeTruthy();
    expect(within(timers).getByLabelText("Heavy rest")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Display & appearance" }));
    // Light is the default; Dark and "Match my device" are explicit choices
    expect(screen.getByRole("radio", { name: "Light" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    fireEvent.click(screen.getByRole("radio", { name: "Match my device" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("system");
    expect(localStorage.getItem("p1k-theme")).toBe("system");
    // Accent color: Modern builds its gradient from the color
    fireEvent.click(screen.getByRole("radio", { name: /^Modern/ }));
    expect(screen.getByRole("radio", { name: "Default" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Orange" }));
    expect(localStorage.getItem("p1k-modern-accent")).toBe("#f97316");
    const css = document.getElementById("accent-css-glow").textContent;
    expect(css).toMatch(/--accent-1: #[0-9a-f]{6}/);
    expect(css).toMatch(/--logo-filter: hue-rotate/);
    fireEvent.click(screen.getByRole("radio", { name: "Default" }));
    expect(document.getElementById("accent-css-glow").textContent).toBe("");
    // Search looks across every tab
    fireEvent.change(screen.getByRole("searchbox", { name: "Search settings" }), { target: { value: "deload" } });
    expect(await screen.findByRole("region", { name: "Training preferences" })).toBeTruthy();
  });

  it("format builder previews against a real exercise", async () => {
    renderAt("/settings/formats");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Top Set + Back-Off Sets" }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Top Set + Back-Off Sets" });
    expect(within(dialog).getByText(/^1x3 @ 90% · 2x6 @ 82% · 1x8-10 @ 75%/)).toBeTruthy();
    expect(within(dialog).getByText("Preview")).toBeTruthy();
    // Always previews on Bench Press, with no exercise picker
    expect(within(dialog).queryByRole("combobox", { name: "Preview with exercise" })).toBeNull();
    expect(within(dialog).getByTestId("preview-basis").textContent).toBe("Bench Press · 1RM 240 lbs");
  });
});

describe("sign out from the top nav", () => {
  it("asks to confirm, then returns to the landing page", async () => {
    renderAt("/schedule");
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }, { timeout: 4000 }));
    const dialog = await screen.findByText("Sign out?");
    expect(dialog).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
    expect(screen.queryByText("Sign out?")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    const modal = (await screen.findByText("Sign out?")).closest(".card");
    fireEvent.click(within(modal).getByRole("button", { name: "Sign out" }));
    expect(await screen.findByText("Every plan gets everything.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("signed-out screens", () => {
  beforeEach(async () => {
    await supabase.auth.signOut();
  });
  it("landing page shows pricing", async () => {
    renderAt("/");
    expect(await screen.findByText("Every plan gets everything.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Start free trial" }).length).toBe(3);
    for (const plan of [/Monthly: \$2\.99/, /Annual: \$23\.99/, /Lifetime: \$74\.99/]) expect(screen.getByRole("listitem", { name: plan })).toBeTruthy();
  });
  it("landing page: hero, the 1,000 lb meter and the feature showcase with app screenshots", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: /Less app.*More lifting/i })).toBeTruthy();
    expect(screen.getByRole("img", { name: /985 of 1,000 pounds/ })).toBeTruthy();
    for (const h of ["Just the next set.", "See the number move.", "A week you can stick to.", "Set it up your way. Then forget about it."])
      expect(screen.getByRole("heading", { name: h })).toBeTruthy();
    // Every screenshot is described
    const shots = screen.getAllByRole("img").filter((i) => i.tagName === "IMG");
    expect(shots.length).toBeGreaterThanOrEqual(14);
    // Theming is shown: the same home screen in both designs
    expect(screen.getAllByRole("img", { name: /Home screen: Modern/ }).length).toBe(2);
    expect(shots.every((i) => i.getAttribute("alt"))).toBe(true);
  });
  it("demo: a real, working Push day with no account", async () => {
    renderAt("/demo");
    expect(await screen.findByRole("heading", { name: /Try a real Push Day/ })).toBeTruthy();
    for (const name of ["Bench Press", "Chest Fly", "Tricep Pushdown", "Lateral Raise"]) expect(screen.getByRole("heading", { name, level: 5 })).toBeTruthy();
    // Bench is open with its sets; Start, then ticking one opens the rest timer with the next set
    await startStandard();
    fireEvent.click(screen.getByRole("checkbox", { name: "Set 1 of Bench Press" }));
    expect(screen.getByRole("checkbox", { name: "Set 1 of Bench Press" }).checked).toBe(true);
    const rest = await screen.findByRole("dialog", { name: /rest$/ });
    expect(within(rest).getByText("Up next")).toBeTruthy();
    // ...which can shrink to a pill
    fireEvent.click(within(rest).getByRole("button", { name: "Minimize rest timer" }));
    fireEvent.click(await screen.findByRole("button", { name: "Expand rest timer" }));
    fireEvent.click(screen.getByRole("button", { name: /Skip/ }));
    // Barbell lifts show plate loading with a picture of the bar; others don't
    const benchCard = screen.getByRole("heading", { name: "Bench Press", level: 5 }).closest("section");
    fireEvent.click(within(benchCard).getAllByRole("button", { name: /show plates/ })[0]);
    expect(await screen.findByTestId("barbell-graphic")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    const fly = screen.getByRole("heading", { name: "Chest Fly", level: 5 }).closest("section");
    fireEvent.click(within(fly).getByRole("button", { name: "Show sets for Chest Fly" }));
    expect(within(fly).getAllByRole("checkbox").length).toBeGreaterThan(0);
    expect(within(fly).queryAllByRole("button", { name: /show plates/ })).toHaveLength(0);
    // Changing the 1RM recalculates every set
    const bench = screen.getByRole("heading", { name: "Bench Press", level: 5 }).closest("section");
    const lastSet = () => within(screen.getByRole("heading", { name: "Bench Press", level: 5 }).closest("section")).getAllByRole("listitem").pop().textContent;
    const before = lastSet();
    fireEvent.click(within(bench).getByRole("button", { name: /Hit it\?/ }));
    const sheet = await screen.findByRole("dialog", { name: "Update 1RM" });
    fireEvent.change(within(sheet).getByRole("spinbutton"), { target: { value: "245" } });
    fireEvent.click(within(sheet).getByRole("button", { name: /Save/ }));
    await waitFor(() => expect(lastSet()).not.toBe(before));
  });
  it("sign in shows a friendly error for a wrong account", async () => {
    renderAt("/login");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "nobody@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "whatever1" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/don't match/);
  });
  it("exercise library: every built-in exercise, filters, and custom exercises", async () => {
    const { EXERCISE_LIBRARY } = await import("../lib/exerciseLibrary");
    renderAt("/exercises");
    expect(await screen.findByRole("heading", { name: /exercise library/i, level: 1 })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Custom exercises" })).toBeTruthy();
    expect(screen.getByText(`${EXERCISE_LIBRARY.length} exercises`)).toBeTruthy();
    expect(document.querySelectorAll("[data-exercise]").length).toBe(EXERCISE_LIBRARY.length);
    // Bench is Big 3 and gets plate loading; a cable fly doesn't
    const bench = document.querySelector('[data-exercise="bench-press"]');
    expect(bench.textContent).toMatch(/Big 3/);
    expect(bench.textContent).toMatch(/Plate loading/);
    expect(document.querySelector('[data-exercise="cable-chest-fly"]').textContent).not.toMatch(/Plate loading/);
    // Filter to Chest + Barbell
    fireEvent.click(screen.getByRole("button", { name: /^Chest/ }));
    fireEvent.click(screen.getByRole("button", { name: "Barbell" }));
    const shown = [...document.querySelectorAll("[data-exercise]")];
    const expected = EXERCISE_LIBRARY.filter((x) => x.category === "Chest" && x.equipment === "Barbell");
    expect(shown.length).toBe(expected.length);
    // Search
    fireEvent.change(screen.getByRole("searchbox", { name: "Search exercises" }), { target: { value: "zzzz" } });
    expect(screen.getByText(/add it as a custom exercise/)).toBeTruthy();
  });
  it("legal pages render", async () => {
    renderAt("/privacy");
    expect(await screen.findByRole("heading", { name: "Privacy Policy" })).toBeTruthy();
  });
});

// Smoke tests: every screen and sheet renders without hitting the error boundary.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard, openSection } from "./startWorkout";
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
    for (const name of ["Exercise progress", "Big 3", "Sets by muscle group", "Time training", "Workout history"]) {
      expect(await screen.findByRole("heading", { name }, { timeout: 4000 })).toBeTruthy();
    }
    cleanup();
    renderAt("/stats/exercise");
    await screen.findByRole("heading", { name: "All exercises" }, { timeout: 4000 });
    const table = screen.getByRole("table");
    expect(within(table).getByText("Squat").closest("tr").textContent).toMatch(/1RM/);
    // Every exercise with a weight is listed, with or without a 1RM
    expect(within(table).getByText("Leg Extension").closest("tr").textContent).not.toMatch(/1RM/);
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
    // Each section is folded to its title until opened
    expect(screen.getByRole("button", { name: "Training preferences" }).getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("tab", { name: "Workouts & timers" }));
    const timers = await screen.findByRole("region", { name: "Rest timers" });
    await openSection("Rest timers");
    expect(within(timers).getByRole("button", { name: "Save timers" })).toBeTruthy();
    expect(within(timers).getByLabelText("Light rest")).toBeTruthy();
    expect(within(timers).getByLabelText("Heavy rest")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Display & appearance" }));
    await openSection("Light or dark");
    await openSection("Design");
    await openSection("Accent color");
    // Light is the default; Dark and "Match my device" are explicit choices
    expect(screen.getByRole("radio", { name: "Light" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    fireEvent.click(screen.getByRole("radio", { name: "Match my device" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("system");
    expect(localStorage.getItem("p1k-theme")).toBe("system");
    // Accent color: Modern builds its gradient from the color
    fireEvent.click(screen.getByRole("radio", { name: /^Modern/ }));
    // The nine colors; Blue is Modern's own blue -> cyan -> emerald
    expect(within(screen.getByRole("radiogroup", { name: "Accent color" })).getAllByRole("radio").map((r) => r.getAttribute("aria-label"))).toEqual(["Orange", "Yellow", "Blue", "Teal", "Green", "Pink", "Purple", "Red", "Black & white"]);
    expect(screen.queryByLabelText("Custom accent color")).toBeNull();
    // Orange until another is picked
    expect(screen.getByRole("radio", { name: "Orange" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Pink" }));
    expect(localStorage.getItem("p1k-modern-accent")).toBe("#ec4899");
    const css = document.getElementById("accent-css-glow").textContent;
    expect(css).toMatch(/--accent-1: #[0-9a-f]{6}/);
    expect(css).toMatch(/--logo-filter: hue-rotate/);
    fireEvent.click(screen.getByRole("radio", { name: "Black & white" }));
    expect(document.getElementById("accent-css-glow").textContent).toMatch(/--logo-filter: grayscale/);
    // Blue is Modern's built-in gradient, and stays picked
    fireEvent.click(screen.getByRole("radio", { name: "Blue" }));
    expect(document.getElementById("accent-css-glow").textContent).toBe("");
    expect(localStorage.getItem("p1k-modern-accent")).toBe("default");
    // Search looks across every tab
    fireEvent.change(screen.getByRole("searchbox", { name: "Search settings" }), { target: { value: "deload" } });
    expect(await screen.findByRole("region", { name: "Training preferences" })).toBeTruthy();
    // ...and opens what it finds
    expect(screen.getByRole("button", { name: "Training preferences" }).getAttribute("aria-expanded")).toBe("true");
    // Sandbox only: header switches for Modern / Retro and light / dark
    const header = document.querySelector("header");
    fireEvent.click(within(header).getByRole("button", { name: "Switch to Retro" }));
    expect(document.documentElement.getAttribute("data-design")).toBe("retro");
    fireEvent.click(within(header).getByRole("button", { name: "Switch to Modern" }));
    expect(document.documentElement.hasAttribute("data-design")).toBe(false);
    document.documentElement.setAttribute("data-theme", "dark");
    localStorage.setItem("p1k-theme", "dark");
    cleanup();
    renderAt("/settings");
    const header2 = await screen.findByRole("banner", {}, { timeout: 4000 });
    fireEvent.click(within(header2).getByRole("button", { name: "Switch to light" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    fireEvent.click(within(header2).getByRole("button", { name: "Switch to dark" }));
    expect(localStorage.getItem("p1k-theme")).toBe("dark");
    fireEvent.click(await screen.findByRole("tab", { name: "Training" }, { timeout: 4000 }));
    // The local sandbox server has its own tab for test accounts
    fireEvent.change(screen.getByRole("searchbox", { name: "Search settings" }), { target: { value: "" } });
    fireEvent.click(screen.getByRole("tab", { name: "Sandbox" }));
    expect(screen.queryByRole("button", { name: "Test accounts" })).toBeNull(); // not folded
    expect(screen.getByRole("button", { name: "New test account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reset to my data" })).toBeTruthy();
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
  it("landing page: hero, the four steps, Big 3, themes, pricing and footer, in Modern even for a Retro visitor", async () => {
    localStorage.setItem("p1k-design", "retro");
    document.documentElement.setAttribute("data-design", "retro");
    renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: /Stop tracking.*Start lifting/i })).toBeTruthy();
    expect(document.documentElement.hasAttribute("data-design")).toBe(false);
    expect(screen.getByRole("img", { name: /985 of 1,000 pounds/ })).toBeTruthy();
    for (const h of ["Four steps to your first workout.", "Add an exercise", "Build a workout", "Put it on your calendar", "Work out", "Bench + squat + deadlift.", "Make it look how you want.", "Every plan gets everything."])
      expect(screen.getByRole("heading", { name: h })).toBeTruthy();
    // Every screenshot is described
    const shots = screen.getAllByRole("img").filter((i) => i.tagName === "IMG");
    expect(shots.length).toBeGreaterThanOrEqual(25);
    expect(screen.getAllByRole("img", { name: /^Home screen: (Modern|Retro), (light|dark) mode$/ }).length).toBe(4);
    expect(screen.getAllByRole("img", { name: /^Home screen in / }).length).toBe(6);
    expect(screen.getByRole("link", { name: /Try them in the demo/ }).getAttribute("href")).toBe("/demo#looks");
    const footer = screen.getByRole("navigation", { name: "Footer" });
    expect(within(footer).getAllByRole("link").map((a) => a.textContent)).toEqual(["Exercise library", "Demo", "Privacy", "Terms"]);
    expect(shots.filter((i) => i.getAttribute("alt") !== "").every((i) => i.getAttribute("alt"))).toBe(true);
    // Leaving puts the visitor's own design back
    cleanup();
    expect(document.documentElement.getAttribute("data-design")).toBe("retro");
    document.documentElement.removeAttribute("data-design");
    localStorage.removeItem("p1k-design");
  });
  it("demo: a real, working Push day with no account", async () => {
    renderAt("/demo");
    expect(await screen.findByRole("heading", { name: /Your Push Day\s*,\s*already planned/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Follow along" })).toBeTruthy();
    // Try a look: Retro, a color, dark; nothing saved
    const looks = screen.getByRole("radiogroup", { name: "Design" });
    fireEvent.click(within(looks).getByRole("radio", { name: "Retro" }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Color" })).getByRole("radio", { name: "Pink" }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Light or dark" })).getByRole("radio", { name: /Dark/ }));
    expect(document.documentElement.getAttribute("data-design")).toBe("retro");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.getElementById("accent-css-retro").textContent).toContain("--c-primary");
    expect(localStorage.getItem("p1k-design")).toBeNull();
    expect(localStorage.getItem("p1k-retro-accent")).toBeNull();
    fireEvent.click(within(looks).getByRole("radio", { name: "Modern" }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Light or dark" })).getByRole("radio", { name: /Light/ }));
    for (const name of ["Bench Press", "Incline Dumbbell Press", "Lateral Raise", "Tricep Pushdown"]) expect(screen.getByRole("heading", { name, level: 5 })).toBeTruthy();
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
    const fly = screen.getByRole("heading", { name: "Incline Dumbbell Press", level: 5 }).closest("section");
    fireEvent.click(within(fly).getByRole("button", { name: "Show sets for Incline Dumbbell Press" }));
    expect(within(fly).getAllByRole("checkbox").length).toBeGreaterThan(0);
    expect(within(fly).queryAllByRole("button", { name: /show plates/ })).toHaveLength(0);
    // Set complete checks off the highlighted set
    const done = () => document.querySelectorAll('input[type="checkbox"]:checked').length;
    const before = done();
    fireEvent.click(screen.getByRole("button", { name: /^Set complete:/ }));
    await waitFor(() => expect(done()).toBe(before + 1));
    expect(screen.queryByRole("button", { name: /Hit it\?/ })).toBeNull();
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
    // Bench is Big 3; the tile says equipment and format only (no "Plate loading", no "Starts as")
    const bench = document.querySelector('[data-exercise="bench-press"]');
    expect(bench.textContent).toMatch(/Big 3/);
    expect(bench.textContent).toMatch(/Barbell · /);
    expect(bench.textContent).not.toMatch(/Plate loading|Starts as/);
    // Biceps and Triceps are groups of their own, so the tiles don't say it
    expect(screen.getByRole("heading", { name: /^Biceps/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /^Triceps/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /^Arms/ })).toBeNull();
    expect(document.querySelector('[data-exercise="barbell-curl"], [data-exercise="barbell-curls"]')?.querySelector("[data-muscles]") ?? null).toBeNull();
    // Filters live behind the filter button; filter to Chest + Barbell
    expect(screen.queryByRole("group", { name: "Muscle group" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Muscle group" })).getByRole("button", { name: /^Chest/ }));
    fireEvent.click(within(screen.getByRole("group", { name: "Equipment" })).getByRole("button", { name: "Barbell" }));
    expect(screen.getByRole("button", { name: "Filters (2 on)" })).toBeTruthy();
    const shown = [...document.querySelectorAll("[data-exercise]")];
    const expected = EXERCISE_LIBRARY.filter((x) => x.category === "Chest" && x.equipment === "Barbell");
    expect(shown.length).toBe(expected.length);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(document.querySelectorAll("[data-exercise]").length).toBe(EXERCISE_LIBRARY.length);
    // Search
    fireEvent.change(screen.getByRole("searchbox", { name: "Search exercises" }), { target: { value: "zzzz" } });
    expect(screen.getByText(/add it as a custom exercise/)).toBeTruthy();
  });
  it("legal pages render", async () => {
    renderAt("/privacy");
    expect(await screen.findByRole("heading", { name: "Privacy Policy" })).toBeTruthy();
  });
});

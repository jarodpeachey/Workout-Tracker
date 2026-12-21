// Full-app tests in sandbox mode (.env.test forces VITE_SANDBOX=true, so the
// app talks to the in-memory fake client — never real Supabase). When the
// real-account seed exists (npm run sandbox:seed) the "real account" suite
// checks the owner's actual numbers; the onboarding suite always runs.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
import { startStandard } from "./startWorkout";
import App from "../App";
import { IS_SANDBOX, supabase } from "../utils/supabaseClient";
import { resetSandbox, sandboxInfo, sandboxTable } from "../sandbox/fakeSupabase";

// Day-view exercise cards start collapsed (except the one you're on); open one by name.
const openExercise = async (name) => {
  const section = (await screen.findByRole("heading", { name, level: 5 }, { timeout: 4000 })).closest("section");
  const toggle = within(section).queryByRole("button", { name: `Show sets for ${name}` });
  if (toggle) fireEvent.click(toggle);
  return section;
};


const hasSeed = fs.existsSync(path.resolve(__dirname, "../sandbox/seed.local.json"));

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
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("tests never use the real Supabase client", () => {
  expect(IS_SANDBOX).toBe(true);
  expect(typeof supabase.from("exercises").then).toBe("function");
  expect(supabase.auth.admin).toBeUndefined();
});

describe.skipIf(!hasSeed)("real account (sandbox copy)", () => {
  it("seed is the owner's account", () => {
    expect(sandboxInfo().seeded).toBe(true);
  });

  it("dashboard: big 3, 1,000 lb progress and today's workout", async () => {
    renderAt("/");
    const big3 = await screen.findByRole("region", { name: /^Progress$/ }, { timeout: 4000 });
    expect(within(big3).getByText((_, el) => el.tagName === "P" && el.textContent === "925 / 1,000")).toBeTruthy();
    expect(within(big3).getByText(/75 lbs to go · 92\.5%/)).toBeTruthy();
    expect(within(big3).getByText("240 lbs")).toBeTruthy(); // bench
    expect(within(big3).getByText("245 lbs")).toBeTruthy(); // squat
    expect(within(big3).getByText("440 lbs")).toBeTruthy(); // deadlift
    const today = screen.getByRole("region", { name: /today's workout/i });
    expect(within(today).getByRole("heading", { name: "Monday", level: 3 })).toBeTruthy();
    expect(within(today).getByRole("button", { name: /view workout/i })).toBeTruthy();
  });

  it("daily view: Monday's weights match production exactly", async () => {
    renderAt("/schedule?view=daily");
    const squat = (await screen.findByRole("heading", { name: "Squat", level: 5 }, { timeout: 4000 })).closest("section");
    const squatSets = within(squat).getAllByRole("listitem").map((li) => li.textContent);
    expect(squatSets.join("|")).toMatch(/^[^|]*220 lbs × 3\|.*200 lbs × 6.*200 lbs × 6.*185 lbs × 8-10/);

    const bench = await openExercise("Bench Press");
    // Monday override: Bench 3x6-8 at 185
    expect(within(bench).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(
      /^[^|]*185 lbs × 6-8\|.*185 lbs × 6-8.*185 lbs × 6-8/
    );

    const legExt = await openExercise("Leg Extension");
    expect(within(legExt).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(
      /^[^|]*210 lbs × 6-8\|.*185 lbs × 8-10.*160 lbs × 10-12/
    );
  });

  it("daily view: checking a set persists and deload lightens weights", async () => {
    renderAt("/schedule?view=daily");
    const first = await screen.findByRole("checkbox", { name: "Set 1 of Squat" }, { timeout: 4000 });
    // Nothing can be checked off before Start
    expect(first.disabled).toBe(true);
    await startStandard();
    fireEvent.click(first);
    expect(first.checked).toBe(true);
    expect(Object.keys(JSON.parse(localStorage.getItem("workout-2026-11-30-8e024dd8-e6c9-4d78-9c78-ef1555088d9c")))).toContain(
      "e0f1e92c-fb1b-41ec-8097-f5376d641dac-0"
    );
    fireEvent.click(screen.getByRole("checkbox", { name: /deload/i }));
    // wait for the write to land so it can't leak into the next test
    await waitFor(() => expect(sandboxTable("schedules").find((r) => (r.date || r.id) === "2026-11-30").deload).toBe(true));
    const squat = (await screen.findByText(/Deload \(−25%\)/)).closest("div").parentElement.parentElement;
    await waitFor(() => expect(squat.textContent).toMatch(/165 lbs × 3/)); // 220 * 0.75
  });

  it("update the basis weight from the workout and the plan follows", async () => {
    renderAt("/schedule?view=daily");
    const legExt = await openExercise("Leg Extension");
    fireEvent.click(within(legExt).getByRole("button", { name: "Edit Leg Extension" }));
    const sheet = await screen.findByRole("dialog", { name: "Edit exercise" });
    fireEvent.change(within(sheet).getByLabelText(/^Reverse Pyramid Weight \(/), { target: { value: "220" } }); // autosaves
    await waitFor(() => expect(within(legExt).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(/220 lbs × 6-8/), { timeout: 4000 });
  });

  it("workouts page shows per-workout bench overrides", async () => {
    renderAt("/workouts");
    const monday = (await screen.findByRole("heading", { name: "Monday", level: 3 }, { timeout: 4000 })).closest(".card");
    expect(within(monday).getByText("Bench 3x6-8")).toBeTruthy();
    const friday = screen.getByRole("heading", { name: "Friday", level: 3 }).closest(".card");
    expect(within(friday).getByText("Bench 3x3-5")).toBeTruthy();
    const push = screen.getByRole("heading", { name: "Push", level: 3 }).closest(".card");
    expect(within(push).getByText("UFpwrLifter Program")).toBeTruthy();
  });

  it("settings lists the custom squat and bench formats", async () => {
    renderAt("/settings/formats");
    const formats = await screen.findByRole("region", { name: "Workout formats" }, { timeout: 4000 });
    for (const name of ["Top Set + Back-Off Sets", "Bench 3x6-8", "Bench 3x3-5"]) expect(within(formats).getByText(name)).toBeTruthy();
    for (const name of ["Reverse Pyramid", "Standard 3 Sets", "Bodyweight", "UFpwrLifter Program"]) expect(within(formats).getByText(name)).toBeTruthy();
    // Just the name and how many exercises use it: no basis or set summary in the list
    expect(within(formats).queryByText(/Based on/)).toBeNull();
    expect(within(formats).getAllByText(/^Used by \d+ exercises?$/).length).toBeGreaterThan(0);
    // A standard format's (i) shows its details and the sets, one per line
    fireEvent.click(within(formats).getByRole("button", { name: "About Pyramid" }));
    const about = within(formats).getByRole("dialog", { name: "About Pyramid" });
    expect([...about.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["1: 1x12 @ 65%", "2: 1x10 @ 70%", "3: 1x8 @ 75%", "4: 1x6 @ 80%"]);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(within(formats).queryByRole("dialog", { name: "About Pyramid" })).toBeNull();
  });

  it("the format editor has no set types, and AMRAP sits under the reps", async () => {
    renderAt("/settings/formats");
    const formats = await screen.findByRole("region", { name: "Workout formats" }, { timeout: 4000 });
    fireEvent.click(within(formats).getByRole("button", { name: /New format/ }));
    const reps = await screen.findByLabelText("Set 1 reps");
    expect(screen.queryByLabelText("Set type")).toBeNull();
    expect([...document.querySelectorAll("option")].filter((o) => /^(Top set|Back-off|Working)$/.test(o.textContent))).toEqual([]);
    const stack = reps.parentElement;
    expect(stack.className).toMatch(/flex-col/);
    expect(stack.lastElementChild.textContent).toMatch(/AMRAP/);
  });

  it("exercise card groups weights by what uses them", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Bench Press", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    // Each plan's weight is named after it and filled with what it uses; no 6RM / 3RM names
    const own = within(card).getByLabelText(/UFpwrLifter Program Weight/);
    expect(own.value).not.toBe("");
    expect(within(card).queryByText(/Other maxes/)).toBeNull();
    expect(within(card).queryByLabelText(/Rep Max/)).toBeNull();
    fireEvent.click(within(card).getByRole("radio", { name: /Bench 3x6-8/ }));
    const six = await within(card).findByLabelText(/Bench 3x6-8 Weight/);
    const b = sandboxTable("exercises").find((e) => e.name === "Bench Press");
    expect(Number(six.value)).toBe(Number(b.sixRM));
    expect(within(card).getByLabelText(/^1 Rep Max/).value).toBe(own.value);
    expect(within(card).queryByLabelText(/^6 Rep Max/)).toBeNull();
  });

  it("All lists every exercise alphabetically, without group headings", async () => {
    renderAt("/exercises");
    const all = await screen.findByRole("region", { name: "All exercises" }, { timeout: 4000 });
    const names = within(all).getAllByRole("heading", { level: 4 }).map((h) => h.textContent);
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y, undefined, { sensitivity: "base" })));
    expect(screen.queryByRole("heading", { level: 5, name: /^Chest/ })).toBeNull();
    // Same filters as the library, behind the filter button; Biceps and Triceps apart
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    const groups = within(screen.getByRole("group", { name: "Muscle group" }));
    expect(groups.queryByRole("button", { name: /^Arms/ })).toBeNull();
    expect(groups.getByRole("button", { name: /^Biceps/ })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Equipment" })).toBeTruthy();
    expect(screen.queryByLabelText(/already in my library/)).toBeNull(); // library only
    fireEvent.click(groups.getByRole("button", { name: /^Chest/, pressed: false }));
    expect(await screen.findByRole("heading", { level: 5, name: /^Chest/ })).toBeTruthy();
    // Biceps exercises don't say "Biceps" on the card
    fireEvent.click(groups.getByRole("button", { name: /^Chest/ }));
    fireEvent.click(groups.getByRole("button", { name: /^Biceps/ }));
    const biceps = await screen.findByRole("region", { name: /^Biceps/ });
    for (const p of biceps.querySelectorAll('[data-testid="exercise-formats"]')) expect(p.textContent).not.toMatch(/Biceps|Triceps/);
  });

  it("the workout editor filters exercises by group", async () => {
    renderAt("/workouts");
    fireEvent.click(await screen.findByRole("button", { name: /^New$/ }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "New workout" });
    const picker = dialog.querySelector('[data-tour="wk-picker"]');
    fireEvent.click(within(picker).getByRole("button", { name: "Legs" }));
    const picks = within(picker).getAllByRole("button", { name: /·/ });
    expect(picks.length).toBeGreaterThan(0);
    for (const b of picks) expect(b.textContent).toMatch(/· Legs/);
    expect(within(picker).queryByRole("button", { name: /Bench Press/ })).toBeNull();
  });
});

describe("new user", () => {
  it("signs up and is guided tab by tab: exercises → workouts → schedule, then the first workout", async () => {
    sessionStorage.clear();
    await supabase.auth.signOut();
    renderAt("/login?mode=signup");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "newlifter@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    const guide = () => screen.getByRole("dialog", { name: "Setup guide" });
    const step = async (title) => {
      await waitFor(() => expect(within(guide()).getByRole("heading", { name: title })).toBeTruthy(), { timeout: 4000 });
      return guide();
    };
    const tap = async (sel) => {
      const el = await waitFor(() => {
        const found = document.querySelector(sel);
        if (!found) throw new Error(`missing ${sel}`);
        return found;
      }, { timeout: 4000 });
      fireEvent.click(el);
    };
    const next = async (title) => fireEvent.click(within(await step(title)).getByRole("button", { name: "Next" }));

    // The guide starts on its own
    fireEvent.click(within(await step("Welcome to Project 1,000")).getByRole("button", { name: "Let's go" }));

    // ---- Exercise: the add sheet opens on Chest; pick Bench Press, a format, then the max
    await step("Add an exercise");
    expect(screen.getByRole("tab", { name: "Chest" }).getAttribute("aria-selected")).toBe("true");
    await tap('[data-tour="lib-Bench Press"]');
    const fmt = await step("Choose a format");
    expect(within(fmt).queryByRole("button", { name: "Next" })).toBeNull();
    // Three standard formats to pick from; nothing is picked for you, so Save waits
    const choices = screen.getByRole("radiogroup", { name: "Format" });
    expect(within(choices).getAllByRole("radio").map((r) => r.textContent)).toEqual([expect.stringMatching(/^Pyramid/), expect.stringMatching(/^Standard 3 Sets/), expect.stringMatching(/^Reverse Pyramid/)]);
    expect(document.querySelector('[data-tour="ex-save"]').disabled).toBe(true);
    fireEvent.click(within(choices).getByRole("radio", { name: /^Pyramid/ }));
    await step("Enter your max, then Save");
    expect(document.querySelector('[data-tour="ex-save"]').disabled).toBe(true); // no weight yet
    fireEvent.change(within(document.querySelector('[data-tour="ex-weight"]')).getByRole("spinbutton"), { target: { value: "185" } });
    await tap('[data-tour="ex-save"]');

    // ---- Workout: the editor opens on its own; creating it moves on
    await step("Build a workout");
    await waitFor(() => expect(document.querySelector('[data-tour="wk-save"]').disabled).toBe(true), { timeout: 4000 }); // a name and an exercise first
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Day 1" } });
    fireEvent.click(within(document.querySelector('[data-tour="wk-picker"]')).getByRole("button", { name: /Bench Press/ }));
    await tap('[data-tour="wk-save"]');

    // ---- Schedule: a workout on a day, then Next
    // Today glows first, then the first workout in the picker, then Next
    await step("Plan your week");
    expect(within(guide()).getByRole("button", { name: "Next" }).disabled).toBe(true);
    await waitFor(() => expect(document.querySelector(".tour-arrow")).toBeTruthy(), { timeout: 4000 });
    fireEvent.click(await screen.findByRole("button", { name: /^Monday, Nov 30: rest day/ }, { timeout: 4000 }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: /Workout for/ }, { timeout: 4000 })).getByRole("button", { name: /Day 1/ }));
    await waitFor(() => expect(within(guide()).getByRole("button", { name: "Next" }).disabled).toBe(false), { timeout: 4000 });
    fireEvent.click(within(guide()).getByRole("button", { name: "Next" }));
    fireEvent.click(within(await step("You're all set")).getByRole("button", { name: "Finish" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Setup guide" })).toBeNull());

    const uid = (await supabase.auth.getUser()).data.user.id;
    await waitFor(async () => {
      const { data: prof } = await supabase.from("profiles").select("*").eq("id", uid).single();
      expect(prof.settings.onboardedAt).toBeTruthy();
      expect(prof.settings.tours.setup).toBeTruthy();
    });
    const { data: ex } = await supabase.from("exercises").select("*").eq("user_id", uid);
    expect(ex.map((e) => e.name)).toEqual(["Bench Press"]);
    const bench = ex.find((e) => e.name === "Bench Press");
    expect(String(bench.oneRM)).toBe("185");
    const { data: sched } = await supabase.from("schedules").select("*").eq("user_id", uid);
    expect(sched.some((r) => r.workout_id)).toBe(true);

    // ---- First workout: its own short guide (reorder, Start, the next set)
    cleanup();
    renderAt("/schedule?view=daily");
    fireEvent.click(within(await step("Your first workout")).getByRole("button", { name: "Show me" }));
    expect(document.querySelector('[data-tour="day-grip"]')).toBeTruthy();
    await next("Change the order");
    await step("Start");
    await tap('[data-tour="start-workout"]');
    fireEvent.click(within(await step("Your next set")).getByRole("button", { name: "Let's lift" }));
    await waitFor(async () => {
      const { data: prof } = await supabase.from("profiles").select("*").eq("id", uid).single();
      expect(prof.settings.tours.firstWorkout).toBeTruthy();
    });
  }, 60000);

  it("the guide can be skipped, and doesn't come back", async () => {
    sessionStorage.clear();
    await supabase.auth.signOut();
    renderAt("/login?mode=signup");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "skipper@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    const guide = await screen.findByRole("dialog", { name: "Setup guide" }, { timeout: 4000 });
    fireEvent.click(within(guide).getByRole("button", { name: "Skip setup" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Setup guide" })).toBeNull());
    const uid = (await supabase.auth.getUser()).data.user.id;
    await waitFor(async () => {
      const { data: prof } = await supabase.from("profiles").select("*").eq("id", uid).single();
      expect(prof.settings.tours.setup).toBeTruthy();
    });
  }, 20000);
});

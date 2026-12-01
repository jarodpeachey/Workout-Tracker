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
    const big3 = await screen.findByRole("region", { name: /1,000 lb club/i }, { timeout: 4000 });
    expect(within(big3).getByText((_, el) => el.tagName === "P" && el.textContent === "925 / 1,000")).toBeTruthy();
    expect(within(big3).getByText(/75 lbs to go · 92\.5%/)).toBeTruthy();
    expect(within(big3).getByText("240 lbs")).toBeTruthy(); // bench
    expect(within(big3).getByText("245 lbs")).toBeTruthy(); // squat
    expect(within(big3).getByText("440 lbs")).toBeTruthy(); // deadlift
    const today = screen.getByRole("region", { name: /today's workout/i });
    expect(within(today).getByRole("heading", { name: "Monday", level: 3 })).toBeTruthy();
    expect(within(today).getByRole("button", { name: /start workout/i })).toBeTruthy();
  });

  it("daily view: Monday's weights match production exactly", async () => {
    renderAt("/schedule?view=daily");
    const squat = (await screen.findByRole("heading", { name: "Squat", level: 5 }, { timeout: 4000 })).closest("section");
    expect(within(squat).getByText("Top Set + Back-Off Sets · 1RM 245 lbs")).toBeTruthy();
    const squatSets = within(squat).getAllByRole("listitem").map((li) => li.textContent);
    expect(squatSets.join("|")).toMatch(/80 lbs × 10.*135 lbs × 10.*195 lbs × 5.*220 lbs × 3.*200 lbs × 6.*200 lbs × 6.*185 lbs × 8-10/);

    const bench = await openExercise("Bench Press");
    expect(within(bench).getByText(/^Bench 3x6-8 · 6RM 185 lbs$/)).toBeTruthy(); // Monday override
    expect(within(bench).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(
      /55 lbs × 5.*95 lbs × 5.*130 lbs × 3.*185 lbs × 6-8.*185 lbs × 6-8.*185 lbs × 6-8/
    );

    const legExt = await openExercise("Leg Extension");
    expect(within(legExt).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(
      /65 lbs × 5.*85 lbs × 5.*105 lbs × 5.*210 lbs × 6-8.*190 lbs × 8-10.*170 lbs × 10-12/
    );
  });

  it("daily view: checking a set persists and deload lightens weights", async () => {
    renderAt("/schedule?view=daily");
    const first = await screen.findByRole("checkbox", { name: "Set 1 of Squat" }, { timeout: 4000 });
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
    fireEvent.click(within(legExt).getByRole("button", { name: "Update weight for Leg Extension" }));
    const input = await screen.findByLabelText(/6 Rep Max/);
    fireEvent.change(input, { target: { value: "220" } });
    fireEvent.click(screen.getByRole("button", { name: "Save 6RM" }));
    await waitFor(() => expect(within(legExt).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(/220 lbs × 6-8/));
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
  });

  it("exercise card groups weights by what uses them", async () => {
    renderAt("/exercises");
    const card = (await screen.findByRole("heading", { name: "Bench Press", level: 4 }, { timeout: 4000 })).closest(".card");
    fireEvent.click(within(card).getByRole("button", { expanded: false }));
    // 1RM (own format), 6RM (Monday override), 3RM (Friday override) are all "used"
    expect(within(card).getByText(/Used by Monday \(Bench 3x6-8\)/)).toBeTruthy();
    expect(within(card).getByText(/Used by Friday \(Bench 3x3-5\)/)).toBeTruthy();
    expect(within(card).getByText(/Not used in current format/)).toBeTruthy();
  });
});

describe("new user", () => {
  it("signs up and is walked through exercise → workout → schedule → formats → timers", async () => {
    sessionStorage.clear();
    await supabase.auth.signOut();
    renderAt("/login?mode=signup");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "newlifter@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    // The walkthrough opens on its own
    const guide = await screen.findByRole("dialog", { name: "Getting started" }, { timeout: 4000 });
    expect(within(guide).getByRole("heading", { name: "Welcome to Project 1,000" })).toBeTruthy();
    fireEvent.click(await within(guide).findByRole("button", { name: /Next/ }, { timeout: 4000 }));

    // 1. Big 3 are templated
    expect(await within(guide).findByRole("heading", { name: "1. Add your exercises" })).toBeTruthy();
    fireEvent.change(within(guide).getByLabelText(/1 Rep Max/, { selector: "#guide-bench" }), { target: { value: "185" } });
    fireEvent.change(within(guide).getByLabelText(/1 Rep Max/, { selector: "#guide-squat" }), { target: { value: "225" } });
    fireEvent.change(within(guide).getByLabelText(/1 Rep Max/, { selector: "#guide-deadlift" }), { target: { value: "275" } });
    fireEvent.click(within(guide).getByRole("button", { name: "Add Big 3" }));

    // Every action step auto-advances on completion, sliding in from the right
    const slideBody = (name) => within(guide).getByRole("heading", { name }).closest("[class*='slide-in']");

    // 2. Workout (no Next needed)
    expect(await within(guide).findByRole("heading", { name: "2. Build a workout" }, { timeout: 4000 })).toBeTruthy();
    expect(slideBody("2. Build a workout").className).toMatch(/slide-in-right/);
    fireEvent.click(within(guide).getByRole("button", { name: "Create workout" }));

    // 3. Schedule
    expect(await within(guide).findByRole("heading", { name: "3. Schedule it" }, { timeout: 4000 })).toBeTruthy();
    expect(within(guide).getByLabelText("Workout").value).toBeTruthy();
    fireEvent.click(within(guide).getByRole("button", { name: "Schedule next 4 weeks" }));

    // 4. Workout types — reached automatically once all 12 days are saved
    expect(await within(guide).findByRole("heading", { name: "How workout types work" }, { timeout: 10000 })).toBeTruthy();
    expect(slideBody("How workout types work").className).toMatch(/slide-in-right/);
    // Back slides in from the left, and shows the completed schedule step
    fireEvent.click(within(guide).getByRole("button", { name: /Back/ }));
    expect(slideBody("3. Schedule it").className).toMatch(/slide-in-left/);
    expect(within(guide).getByText("Scheduled Day 1 on 12 days.")).toBeTruthy();
    fireEvent.click(within(guide).getByRole("button", { name: /Next/ }));
    expect(await within(guide).findByRole("heading", { name: "How workout types work" })).toBeTruthy();
    expect(within(guide).getByText(/UFpwrLifter Program/)).toBeTruthy();
    // Each type lists its sets vertically with reps and %
    const reverseSets = within(within(guide).getByRole("list", { name: "Reverse Pyramid sets" })).getAllByRole("listitem").map((li) => li.textContent);
    expect(reverseSets).toHaveLength(6);
    expect(reverseSets[0]).toMatch(/Set 1Warm-up5 reps · 30% of 6RM/);
    expect(reverseSets[3]).toMatch(/Set 4Top set6-8 reps · 100% of 6RM/);
    expect(within(within(guide).getByRole("list", { name: "UFpwrLifter Program sets" })).getAllByRole("listitem")).toHaveLength(10);
    expect(within(within(guide).getByRole("list", { name: "Standard 3 Sets sets" })).getAllByRole("listitem")[0].textContent).toMatch(/Your rep target · Working weight/);
    expect(within(within(guide).getByRole("list", { name: "Bodyweight sets" })).getAllByRole("listitem")[0].textContent).toMatch(/Bodyweight$/);
    fireEvent.click(await within(guide).findByRole("button", { name: /Next/ }, { timeout: 4000 }));
    expect(await within(guide).findByRole("heading", { name: "Light & heavy rest timers" })).toBeTruthy();
    fireEvent.change(within(guide).getByLabelText("Light rest length"), { target: { value: "90" } });
    fireEvent.click(await within(guide).findByRole("button", { name: /Next/ }, { timeout: 4000 }));
    fireEvent.click(await within(guide).findByRole("button", { name: "Start training" }));

    // Lands on today's workout (Mon Nov 30), Big 3 is on the books
    const squat = await openExercise("Squat");
    expect(within(squat).getByText(/Heavy rest 5:00/)).toBeTruthy();

    const uid = (await supabase.auth.getUser()).data.user.id;
    const { data: sched } = await supabase.from("schedules").select("*").eq("user_id", uid);
    expect(sched.length).toBe(12); // 3 days/week x 4 weeks
    const { data: prof } = await supabase.from("profiles").select("*").eq("id", uid).single();
    expect(prof.settings.restLightSeconds).toBe(90);
    expect(prof.settings.onboardedAt).toBeTruthy();
    expect(Object.keys(prof.settings.big3)).toEqual(["bench", "squat", "deadlift"]);
  }, 40000);
});

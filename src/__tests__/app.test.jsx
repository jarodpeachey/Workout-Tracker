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
import { resetSandbox, sandboxInfo } from "../sandbox/fakeSupabase";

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

    const bench = screen.getByRole("heading", { name: "Bench Press", level: 5 }).closest("section");
    expect(within(bench).getByText(/^Bench 3x6-8 · 6RM 185 lbs$/)).toBeTruthy(); // Monday override
    expect(within(bench).getAllByRole("listitem").map((li) => li.textContent).join("|")).toMatch(
      /55 lbs × 5.*95 lbs × 5.*130 lbs × 3.*185 lbs × 6-8.*185 lbs × 6-8.*185 lbs × 6-8/
    );

    const legExt = screen.getByRole("heading", { name: "Leg Extension", level: 5 }).closest("section");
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
    const squat = (await screen.findByText(/Deload \(−25%\)/)).closest("div").parentElement.parentElement;
    await waitFor(() => expect(squat.textContent).toMatch(/165 lbs × 3/)); // 220 * 0.75
  });

  it("update the basis weight from the workout and the plan follows", async () => {
    renderAt("/schedule?view=daily");
    const legExt = (await screen.findByRole("heading", { name: "Leg Extension", level: 5 }, { timeout: 4000 })).closest("section");
    fireEvent.click(within(legExt).getByRole("button", { name: "Update 6RM" }));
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
  it("signs up, completes onboarding and lands on a ready-to-train dashboard", async () => {
    await supabase.auth.signOut();
    renderAt("/login?mode=signup");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "newlifter@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "supersecret" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    fireEvent.click(await screen.findByRole("button", { name: "Continue" }, { timeout: 4000 }));
    fireEvent.change(await screen.findByLabelText(/Bench Press 1RM/), { target: { value: "185" } });
    fireEvent.change(screen.getByLabelText(/Squat 1RM/), { target: { value: "225" } });
    fireEvent.change(screen.getByLabelText(/Deadlift 1RM/), { target: { value: "275" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(await screen.findByRole("button", { name: /Push \/ Pull \/ Legs/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Build my program" }));

    const big3 = await screen.findByRole("region", { name: /1,000 lb club/i }, { timeout: 15000 });
    expect(within(big3).getByText((_, el) => el.tagName === "P" && el.textContent === "685 / 1,000")).toBeTruthy();
    expect(within(big3).getByText(/315 lbs to go/)).toBeTruthy();
    // Monday Nov 30 is a PPL day -> "Push" scheduled today
    const today = screen.getByRole("region", { name: /today's workout/i });
    expect(within(today).getByRole("heading", { name: "Push", level: 3 })).toBeTruthy();

    const { data: sched } = await supabase.from("schedules").select("*").eq("user_id", (await supabase.auth.getUser()).data.user.id);
    expect(sched.length).toBe(12); // 3 days/week x 4 weeks
    const { data: workouts } = await supabase.from("workouts").select("*");
    expect(workouts.filter((w) => ["Push", "Pull", "Legs"].includes(w.name)).length).toBeGreaterThanOrEqual(3);
  }, 30000);
});

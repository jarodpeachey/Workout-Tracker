// Smoke tests: every screen and sheet renders without hitting the error boundary.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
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
    expect(within(table).getByText("Leg Extension").closest("tr").textContent).toMatch(/6RM/);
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
    fireEvent.change(within(setup).getByLabelText(/6 Rep Max/), { target: { value: "225" } });
    expect(within(setup).getByText(/Your sets/)).toBeTruthy();
    expect(within(setup).getByText(/225 lbs × 6-8/)).toBeTruthy();
  });

  it("workout editor opens with existing overrides", async () => {
    renderAt("/workouts");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Friday" }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Friday" });
    expect(within(dialog).getByText("Bench 3x3-5 in this workout")).toBeTruthy();
  });

  it("format builder previews against a real exercise", async () => {
    renderAt("/settings/formats");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Top Set + Back-Off Sets" }, { timeout: 4000 }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Top Set + Back-Off Sets" });
    expect(within(dialog).getByText(/3 warm-ups · 1x3 @ 90% · 2x6 @ 82% · 1x8-10 @ 75%/)).toBeTruthy();
    expect(within(dialog).getByText("Preview")).toBeTruthy();
  });
});

describe("signed-out screens", () => {
  beforeEach(async () => {
    await supabase.auth.signOut();
  });
  it("landing page shows pricing", async () => {
    renderAt("/");
    expect(await screen.findByText("Simple pricing")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start free trial" })).toBeTruthy();
  });
  it("sign in shows a friendly error for a wrong account", async () => {
    renderAt("/login");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "nobody@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "whatever1" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/don't match/);
  });
  it("legal pages render", async () => {
    renderAt("/privacy");
    expect(await screen.findByRole("heading", { name: "Privacy Policy" })).toBeTruthy();
  });
});

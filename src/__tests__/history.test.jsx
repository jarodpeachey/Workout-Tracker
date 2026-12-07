// Settings → 1RM history (add back-dated maxes, edit, delete; migration 005)
// and muscle groups with muscles inside them (Arms: biceps / triceps; Legs: quads, hamstrings, glutes).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, simulateLegacySchema } from "../sandbox/fakeSupabase";
import { getExerciseCategory, CATEGORIES } from "../lib/exerciseLibrary";

const hasSeed = fs.existsSync(path.resolve(__dirname, "../sandbox/seed.local.json"));
const SQUAT = "e0f1e92c-fb1b-41ec-8097-f5376d641dac";

const renderAt = (route) => {
  window.history.pushState({}, "", route);
  return render(
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  );
};
const squatRows = () => sandboxTable("lift_history").filter((h) => h.exercise_id === SQUAT && h.field === "oneRM");
const localDay = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T10:00:00"));
  localStorage.clear();
  resetSandbox();
});
afterEach(() => {
  cleanup();
  simulateLegacySchema(false);
  vi.useRealTimers();
});

describe("muscle groups and muscles", () => {
  it("Biceps / Triceps are muscles in Arms, whatever was saved", async () => {
    const { getExerciseMuscles } = await import("../lib/exerciseLibrary");
    expect(CATEGORIES).toContain("Arms");
    expect(CATEGORIES).not.toContain("Biceps");
    for (const category of ["Arms", "Triceps", undefined]) {
      expect(getExerciseCategory({ name: "Tricep Pushdowns", category })).toBe("Arms");
      expect(getExerciseMuscles({ name: "Tricep Pushdowns", category })).toEqual(["Triceps"]);
    }
    expect(getExerciseMuscles({ name: "EZ Bar Curl", category: "Arms" })).toEqual(["Biceps"]);
    expect(getExerciseMuscles({ name: "Skull Crushers", category: "Arms" })).toEqual(["Triceps"]);
  });
  it("Legs exercises work quads, hamstrings and/or glutes, or legs in general", async () => {
    const { getExerciseMuscles } = await import("../lib/exerciseLibrary");
    expect(getExerciseMuscles({ name: "Squat", category: "Legs" })).toEqual(["Quads", "Glutes", "Hamstrings"]);
    expect(getExerciseMuscles({ name: "Leg Extension", category: "Legs" })).toEqual(["Quads"]);
    expect(getExerciseMuscles({ name: "Hamstring curls", category: "Legs" })).toEqual(["Hamstrings"]);
    expect(getExerciseMuscles({ name: "Calf raises", category: "Legs" })).toEqual([]);
    // Picked on the exercise: wins, and only muscles in its group count
    expect(getExerciseMuscles({ name: "Squat", category: "Legs", muscles: ["Glutes", "Biceps"] })).toEqual(["Glutes"]);
    expect(getExerciseMuscles({ name: "Bench Press", category: "Chest", muscles: ["Quads"] })).toEqual([]);
  });
});

describe.skipIf(!hasSeed)("1RM history page", () => {
  const open = async () => {
    renderAt(`/settings/1rm-history?exercise=${SQUAT}`);
    await screen.findByRole("heading", { name: "1RM history" }, { timeout: 4000 });
    await screen.findByRole("form", { name: "Add a 1RM" });
  };

  it("is linked from Settings", async () => {
    renderAt("/settings");
    const link = await screen.findByRole("link", { name: "Edit 1RM history" }, { timeout: 4000 });
    expect(link.getAttribute("href")).toBe("/settings/1rm-history");
  });

  it("adds a back-dated max without touching the current 1RM", async () => {
    await open();
    const before = squatRows().length;
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-09-15" } });
    fireEvent.change(screen.getByLabelText(/^1RM \(/), { target: { value: "235" } });
    // Older than the latest entry, so "make current" defaults off
    expect(screen.getByRole("checkbox", { name: /Also make this my current 1RM/ }).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Add 1RM" }));
    await waitFor(() => expect(squatRows().length).toBe(before + 1));
    const added = squatRows().find((h) => Number(h.value) === 235);
    expect(localDay(added.recorded_at)).toBe("2026-09-15");
    expect(sandboxTable("exercises").find((e) => e.id === SQUAT).oneRM).toBe(245);
    expect(await screen.findByRole("listitem", { name: /Sep 15, 2026: 235 lbs/ })).toBeTruthy();
  });

  it("a newer max can become the current 1RM, logged on the day it happened", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-11-28" } });
    fireEvent.change(screen.getByLabelText(/^1RM \(/), { target: { value: "255" } });
    const make = screen.getByRole("checkbox", { name: /Also make this my current 1RM/ });
    if (!make.checked) fireEvent.click(make);
    fireEvent.click(screen.getByRole("button", { name: "Add 1RM" }));
    await waitFor(() => expect(sandboxTable("exercises").find((e) => e.id === SQUAT).oneRM).toBe(255));
    await waitFor(() => expect(localDay(squatRows().find((h) => Number(h.value) === 255).recorded_at)).toBe("2026-11-28"));
    expect(squatRows().filter((h) => Number(h.value) === 255)).toHaveLength(1); // no duplicate "today" row
  });

  it("edits and deletes entries", async () => {
    await open();
    const target = squatRows()[0];
    const item = await screen.findByRole("listitem", { name: new RegExp(`: ${Number(target.value)} lbs`) });
    fireEvent.click(within(item).getByRole("button", { name: /^Edit entry/ }));
    fireEvent.change(screen.getByLabelText("1RM", { selector: `#edit-value-${target.id}` }), { target: { value: "200" } });
    fireEvent.change(screen.getByLabelText("Date", { selector: `#edit-date-${target.id}` }), { target: { value: "2026-06-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save entry" }));
    await waitFor(() => expect(Number(squatRows().find((h) => h.id === target.id).value)).toBe(200));
    expect(localDay(squatRows().find((h) => h.id === target.id).recorded_at)).toBe("2026-06-01");

    const edited = await screen.findByRole("listitem", { name: /Jun 1, 2026: 200 lbs/ });
    fireEvent.click(within(edited).getByRole("button", { name: /^Delete entry/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(squatRows().some((h) => h.id === target.id)).toBe(false));
    expect(sandboxTable("exercises").find((e) => e.id === SQUAT).oneRM).toBe(245);
  });

  it("before migration 005: adding is refused with a clear message, nothing is lost", async () => {
    simulateLegacySchema("pre005");
    await open();
    const before = squatRows().length;
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-09-15" } });
    fireEvent.change(screen.getByLabelText(/^1RM \(/), { target: { value: "235" } });
    fireEvent.click(screen.getByRole("button", { name: "Add 1RM" }));
    expect(await screen.findByText("Editing 1RM history needs database update 005")).toBeTruthy();
    expect(squatRows().length).toBe(before);
  });
});

describe.skipIf(!hasSeed)("sets by muscle group (Progress page)", () => {
  it("shows a breakdown that follows the time range, with names, counts and shares", async () => {
    renderAt("/stats");
    const card = (await screen.findByRole("heading", { name: "Sets by muscle group" }, { timeout: 4000 })).closest("section");
    const range = within(card).getByRole("radiogroup", { name: "Time range" });
    expect(within(range).getByRole("radio", { name: "Month" }).getAttribute("aria-checked")).toBe("true");

    const totalFor = async (label) => {
      fireEvent.click(within(range).getByRole("radio", { name: label }));
      const list = within(card).queryByRole("list", { name: "Sets by muscle group" });
      if (!list) return 0;
      return [...list.querySelectorAll("[data-group-row]")].reduce((n, row) => n + Number(row.getAttribute("aria-label").match(/: (\d+) sets/)[1]), 0);
    };
    const week = await totalFor("Week");
    const month = await totalFor("Month");
    const year = await totalFor("Year");
    const all = await totalFor("All time");
    expect(all).toBeGreaterThan(0);
    expect(week).toBeLessThanOrEqual(month);
    expect(month).toBeLessThanOrEqual(year);
    expect(year).toBeLessThanOrEqual(all);

    // Every row names its category and share; shares add up to ~100%
    const rows = [...within(card).getByRole("list", { name: "Sets by muscle group" }).querySelectorAll("[data-group-row]")];
    const shares = rows.map((row) => Number(row.getAttribute("aria-label").match(/([\d.]+)%$/)[1]));
    // Legs and Arms break down by muscle, and their muscles add up to the group
    for (const group of ["Legs", "Arms"]) {
      const sub = within(card).queryByRole("list", { name: `${group} by muscle` });
      if (!sub) continue;
      const groupSets = Number(card.querySelector(`[data-group-row="${group}"]`).getAttribute("aria-label").match(/: (\d+) sets/)[1]);
      const subSets = [...sub.querySelectorAll("[data-muscle-row]")].reduce((n, li) => n + Number(li.getAttribute("aria-label").match(/: (\d+) sets/)[1]), 0);
      expect(Math.abs(subSets - groupSets)).toBeLessThanOrEqual(2); // rounding of shared sets
    }
    expect(Math.abs(shares.reduce((a, b) => a + b, 0) - 100)).toBeLessThan(1);
    expect(within(card).getByText(/counted from the workout plan/)).toBeTruthy();

    // Warm-ups add sets
    fireEvent.click(within(card).getByRole("checkbox", { name: "Include warm-up sets" }));
    expect(Number(within(card).getByRole("img").getAttribute("aria-label").match(/^(\d+) sets/)[1])).toBeGreaterThan(all);
  });
});

describe("settings search matching", () => {
  it("matches every word, in any order, ignoring case and punctuation", async () => {
    const { matchesQuery } = await import("../components/SettingsSection");
    expect(matchesQuery("Appearance theme dark mode light mode", "Dark MODE")).toBe(true);
    expect(matchesQuery("Rest timers warm-up light medium heavy", "heavy rest")).toBe(true);
    expect(matchesQuery("Rest timers", "rest sound")).toBe(false);
    expect(matchesQuery("anything", "   ")).toBe(true);
  });
});

describe.skipIf(!hasSeed)("settings search", () => {
  const visibleSections = () => [...document.querySelectorAll("section.card")].filter((s) => !s.hidden).map((s) => s.id);

  it("filters sections by title, keywords and the text inside them", async () => {
    renderAt("/settings");
    const box = await screen.findByRole("searchbox", { name: "Search settings" }, { timeout: 4000 });
    const all = visibleSections();
    expect(all.length).toBeGreaterThan(6);

    fireEvent.change(box, { target: { value: "deload" } }); // a setting inside Training preferences
    await waitFor(() => expect(visibleSections()).toEqual(["training"]));
    expect(screen.getByLabelText("Deload (% lighter)")).toBeTruthy();

    fireEvent.change(box, { target: { value: "dark mode" } }); // keyword synonym
    await waitFor(() => expect(visibleSections()).toEqual(["appearance"]));

    fireEvent.change(box, { target: { value: "heavy" } }); // option/help text inside sections
    await waitFor(() => expect(visibleSections()).toContain("timers"));

    fireEvent.change(box, { target: { value: "zzzz nothing" } });
    expect(await screen.findByText(/No settings match/)).toBeTruthy();
    expect(visibleSections()).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    await waitFor(() => expect(visibleSections()).toEqual(all));
    expect(screen.queryByText(/No settings match/)).toBeNull();
  }, 15000); // renders the whole Settings page; slow under full-suite load
});

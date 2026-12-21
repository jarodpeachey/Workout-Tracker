// Exercises page: My Exercises, the built-in library (adding asks for format and weight), Cycles.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";

const U = "77777777-7777-7777-7777-777777777777";
const renderAt = (route) => {
  window.history.pushState({}, "", route);
  return render(
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  );
};
const tile = (name) => screen.getByRole("heading", { name, level: 4 }).closest("li");
const tab = (name) => screen.findByRole("tab", { name }, { timeout: 4000 });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetSandbox();
  loadSandboxFixture({
    user: { id: U, email: "library@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01" } }],
      exercises: [{ id: "b", user_id: U, name: "Bench Press", category: "Chest", format_id: "tensets", oneRM: 200, set_overrides: {} }],
    },
  });
});
afterEach(cleanup);

describe("exercise library tab", () => {
  it("marks what you already have, and asks for a format and weight when adding", async () => {
    renderAt("/exercises");
    expect((await tab("My Exercises")).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText(/Tap an exercise to edit it/)).toBeNull();
    fireEvent.click(await tab("Exercise Library"));

    expect(within(tile("Bench Press")).getByText("Added")).toBeTruthy();
    expect(tile("Squat").textContent).not.toMatch(/rest/i); // no rest timer lengths on the cards
    expect(within(tile("Bench Press")).queryByRole("button")).toBeNull();
    expect(within(tile("Squat")).queryByText("Added")).toBeNull();
    fireEvent.click(within(tile("Squat")).getByRole("button", { name: "Add to library: Squat" }));
    // Nothing is saved until the format and weight are in
    const sheet = await screen.findByRole("dialog", { name: "Squat" });
    expect(sandboxTable("exercises")).toHaveLength(1);
    expect(within(sheet).queryByText(/Back to library|add another/)).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Cancel" })).toBeTruthy();
    fireEvent.change(within(sheet).getByLabelText("Format"), { target: { value: "standard" } });
    fireEvent.change(within(sheet).getByRole("spinbutton"), { target: { value: "225" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(tile("Squat")).getByText("Added")).toBeTruthy());
    const rows = sandboxTable("exercises").filter((e) => e.name === "Squat");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: U, category: "Legs", format_id: "standard", same_weight_value: 225 });

    fireEvent.click(await tab("My Exercises"));
    expect(await screen.findByRole("heading", { name: "Squat", level: 4 })).toBeTruthy();
  });

  it("one checkbox hides what's already in your library", async () => {
    renderAt("/exercises/library");
    expect((await tab("Exercise Library")).getAttribute("aria-selected")).toBe("true");
    expect(tile("Bench Press")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByLabelText("Don't show exercises already in my library"));
    expect(screen.queryByRole("heading", { name: "Bench Press", level: 4 })).toBeNull();
    expect(tile("Squat")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1 on)" })).toBeTruthy();
  });

  it("the old library address opens the tab, and no match offers a custom exercise", async () => {
    renderAt("/exercises/library");
    expect((await tab("Exercise Library")).getAttribute("aria-selected")).toBe("true");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search exercises" }), { target: { value: "zzzz" } });
    fireEvent.click(screen.getByRole("button", { name: "Add custom exercise" }));
    expect(await screen.findByRole("dialog", { name: "zzzz" })).toBeTruthy();
  });
});

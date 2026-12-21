// Exercises store their equipment (migration 014); it replaces the Barbell switch.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, loadSandboxFixture, sandboxTable } from "../sandbox/fakeSupabase";
import { equipmentOf, guessEquipment } from "../lib/exerciseLibrary";
import { isBarbellExercise } from "../lib/barbell";

const U = "55555555-5555-5555-5555-555555555555";
const renderAt = (route) => {
  window.history.pushState({}, "", route);
  return render(
    <WorkoutProvider>
      <App />
    </WorkoutProvider>
  );
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetSandbox();
  loadSandboxFixture({
    user: { id: U, email: "equipment@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01" } }],
      // equipment: null = the database has the column (014 ran), nothing picked yet
      exercises: [{ id: "b", user_id: U, name: "Bench Press", category: "Chest", format_id: "reverse", oneRM: 200, set_overrides: {}, equipment: null }],
    },
  });
});
afterEach(cleanup);

const openSetup = async (name) => {
  const card = (await screen.findByRole("heading", { name, level: 4 }, { timeout: 4000 })).closest(".card");
  fireEvent.click(within(card).getByRole("button", { expanded: false }));
  fireEvent.click(within(card).getByRole("tab", { name: "Setup" }));
  return card;
};

describe("equipment", () => {
  it("is guessed until picked, and the saved one decides plate loading", () => {
    expect(guessEquipment("Bench Press")).toBe("Barbell");
    expect(guessEquipment("Incline Dumbbell Press")).toBe("Dumbbell");
    expect(guessEquipment("Zottman Thing")).toBe("Other");
    expect(equipmentOf({ name: "Bench Press" })).toBe("Barbell");
    expect(equipmentOf({ name: "Bench Press", equipment: "Dumbbell" })).toBe("Dumbbell");
    expect(isBarbellExercise({ id: "x", name: "Bench Press" }, {})).toBe(true);
    expect(isBarbellExercise({ id: "x", name: "Bench Press", equipment: "Dumbbell" }, {})).toBe(false);
    expect(isBarbellExercise({ id: "x", name: "Curl Thing", equipment: "Barbell" }, {})).toBe(true);
    // The old switch still counts while nothing is picked
    expect(isBarbellExercise({ id: "x", name: "Bench Press" }, { barbell: { x: false } })).toBe(false);
  });

  it("the card picks it (no Barbell switch, no rest help), and Custom takes your own word", async () => {
    renderAt("/exercises");
    const card = await openSetup("Bench Press");
    expect(within(card).queryByRole("switch", { name: /Barbell/ })).toBeNull();
    expect(card.textContent).not.toMatch(/suggested|Sets rest this long|Shows the plates/i);
    const select = within(card).getByLabelText("Equipment");
    expect(select.value).toBe("Barbell");
    expect([...select.options].map((o) => o.textContent)).toEqual(["Barbell", "Dumbbell", "Kettlebell", "Cable", "Bodyweight", "Custom…"]);
    fireEvent.change(select, { target: { value: "Dumbbell" } });
    await waitFor(() => expect(sandboxTable("exercises")[0].equipment).toBe("Dumbbell"));
    fireEvent.change(select, { target: { value: "__custom" } });
    const own = within(card).getByLabelText("Custom equipment");
    fireEvent.change(own, { target: { value: "Landmine" } });
    fireEvent.blur(own);
    await waitFor(() => expect(sandboxTable("exercises")[0].equipment).toBe("Landmine"));
    // Labels look like subheadings; Delete is red
    expect(within(card).getByText("Equipment").className).toMatch(/\bblock\b/);
    expect(within(card).getByRole("button", { name: "Delete Bench Press" }).className).toMatch(/btn-danger/);
  });

  it("adding an exercise saves its equipment, with no estimate helper", async () => {
    renderAt("/exercises/library");
    const tile = (await screen.findByRole("heading", { name: "Goblet Squat", level: 4 }, { timeout: 4000 })).closest("li");
    fireEvent.click(within(tile).getByRole("button", { name: /Add to library/ }));
    const sheet = await screen.findByRole("dialog", { name: "Goblet Squat" });
    expect(within(sheet).getByLabelText("Equipment").value).toBe("Dumbbell");
    expect(sheet.textContent).not.toMatch(/Don't know it|Estimate/);
    fireEvent.change(within(sheet).getByLabelText("Equipment"), { target: { value: "Kettlebell" } });
    fireEvent.change(within(sheet).getByRole("spinbutton"), { target: { value: "50" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sandboxTable("exercises").find((e) => e.name === "Goblet Squat")?.equipment).toBe("Kettlebell"));
  });
});

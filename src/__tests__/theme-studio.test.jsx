// Theme studio: app-wide token overrides, only for app admins (migration 009).
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";
import { cleanTokens } from "../theme/tokens";

const U = "44444444-4444-4444-4444-444444444444";
const fixture = (admin) =>
  loadSandboxFixture({
    user: { id: U, email: "studio@example.com", created_at: "2026-01-01T00:00:00Z" },
    tables: {
      profiles: [{ id: U, settings: { onboardedAt: "2026-01-01" } }],
      exercises: [],
      workouts: [],
      schedules: [],
      app_theme: [{ id: 1, tokens: {} }],
      app_admins: admin ? [{ user_id: U }] : [],
    },
  });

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
  resetSandbox();
});
afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("style");
});

describe("Theme studio", () => {
  it("is hidden from everyone who isn't an admin, even by URL", async () => {
    fixture(false);
    renderAt("/settings");
    fireEvent.click(await screen.findByRole("tab", { name: "Display & appearance" }, { timeout: 4000 }));
    expect(screen.queryByRole("link", { name: "Open Theme studio" })).toBeNull();
    cleanup();
    renderAt("/admin/theme");
    expect(await screen.findByRole("heading", { name: "Settings", level: 2 }, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Theme studio" })).toBeNull();
  });

  it("admins preview changes live and save them for everyone", async () => {
    fixture(true);
    renderAt("/settings");
    fireEvent.click(await screen.findByRole("tab", { name: "Display & appearance" }, { timeout: 4000 }));
    fireEvent.click(await screen.findByRole("link", { name: "Open Theme studio" }));
    expect(await screen.findByRole("heading", { name: "Theme studio" })).toBeTruthy();

    // Live preview: the variable changes on the page right away
    fireEvent.change(screen.getByRole("spinbutton", { name: "Card padding value" }), { target: { value: "16" } });
    expect(document.documentElement.style.getPropertyValue("--card-pad")).toBe("16px");
    fireEvent.change(screen.getByLabelText("Cards"), { target: { value: "20" } });
    expect(document.documentElement.style.getPropertyValue("--radius-card")).toBe("20px");
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: /Save for everyone/ })[0]);
    await waitFor(() => expect(sandboxTable("app_theme")[0].tokens).toEqual({ "card-pad": 16, "radius-card": 20 }));
    expect(await screen.findByText(/Everything saved/)).toBeTruthy();

    // Reset one value back to its default
    fireEvent.click(screen.getByRole("button", { name: "Reset Card padding" }));
    expect(document.documentElement.style.getPropertyValue("--card-pad")).toBe("");
  });

  it("the database refuses theme writes from non-admins", async () => {
    fixture(false);
    const { supabase } = await import("../utils/supabaseClient");
    const { error } = await supabase.from("app_theme").upsert([{ id: 1, tokens: { "radius-lg": 0 } }], { onConflict: "id" });
    expect(error?.code).toBe("42501");
    expect(sandboxTable("app_theme")[0].tokens).toEqual({});
  });

  it("Design: Retro (red accent) is the default; Modern is picked in Settings; each has its own accent color", async () => {
    fixture(false);
    renderAt("/settings");
    fireEvent.click(await screen.findByRole("tab", { name: "Display & appearance" }, { timeout: 4000 }));
    expect(screen.getByRole("radio", { name: /^Retro/ }).getAttribute("aria-checked")).toBe("true");
    // Deep teal is Retro's default accent
    expect(screen.getByRole("radio", { name: "Deep teal" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Blue" }));
    expect(localStorage.getItem("p1k-retro-accent")).toBe("#3b82f6");
    expect(document.getElementById("accent-css-retro").textContent).toContain("--c-primary: ");
    fireEvent.change(document.querySelector('input[aria-label="Custom accent color"]'), { target: { value: "#123456" } });
    expect(localStorage.getItem("p1k-retro-accent")).toBe("#123456");
    // Mono: the plain off-white / near-black look
    fireEvent.click(screen.getByRole("radio", { name: "Mono" }));
    expect(localStorage.getItem("p1k-retro-accent")).toBe("mono");
    expect(document.getElementById("accent-css-retro").textContent).toBe("");
    fireEvent.click(screen.getByRole("radio", { name: /^Modern/ }));
    expect(document.documentElement.hasAttribute("data-design")).toBe(false);
    expect(localStorage.getItem("p1k-design")).toBe("glow");
    expect(screen.getByRole("radio", { name: "Default" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: /^Retro/ }));
    expect(document.documentElement.getAttribute("data-design")).toBe("retro");
    expect(document.getElementById("retro-fonts")).toBeTruthy();
  });

  it("only known tokens within range are kept", () => {
    expect(cleanTokens({ "radius-lg": 999, "font-scale": 0.9, nope: 3, "card-pad": "x" })).toEqual({ "radius-lg": 32, "font-scale": 0.9 });
  });
});

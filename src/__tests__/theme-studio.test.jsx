// Theme studio: app-wide token overrides, only for app admins (migration 009).
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { WorkoutProvider } from "../context/WorkoutContext";
import App from "../App";
import { resetSandbox, sandboxTable, loadSandboxFixture } from "../sandbox/fakeSupabase";
import { cleanTokens } from "../theme/tokens";
import { modernAccentCss, ACCENT_PRESETS, ACCENT_CHOICES, applyDesign, applyAccentColor, homeIconFor, getRoundedPref } from "../lib/theme";
import fs from "fs";
import { openSection } from "./startWorkout";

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
    await openSection("Theme studio");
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

  it("the home-screen icon follows the design and color; every choice has one", () => {
    const link = document.createElement("link");
    link.rel = "apple-touch-icon";
    document.head.appendChild(link);
    applyDesign("glow");
    applyAccentColor("glow", null);
    expect(link.getAttribute("href")).toBe("/icons/modern-blue.png");
    applyAccentColor("glow", "#ec4899");
    expect(link.getAttribute("href")).toBe("/icons/modern-pink.png");
    applyDesign("retro");
    expect(link.getAttribute("href")).toBe("/icons/retro-mono.png");
    applyAccentColor("retro", "#004d65");
    expect(link.getAttribute("href")).toBe("/icons/retro-teal.png");
    // a color from before the nine choices: the design's default
    expect(homeIconFor("glow", "#123456")).toBe("/icons/modern-orange.png");
    for (const [id] of ACCENT_CHOICES) for (const d of ["modern", "retro"]) expect(fs.existsSync(`public/icons/${d}-${id}.png`)).toBe(true);
    link.remove();
    applyDesign("glow");
  });

  it("Modern presets: the primary color is the gradient's middle color, not its left end", () => {
    const chan = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");
    for (const [hex] of ACCENT_PRESETS.filter(([h]) => h)) {
      const css = modernAccentCss(hex); // dark mode block first
      const primary = css.match(/--c-primary: ([\d ]+);/)[1];
      expect(primary).toBe(chan(css.match(/--accent-2: (#[0-9a-f]{6});/i)[1]));
      expect(primary).not.toBe(chan(css.match(/--accent-1: (#[0-9a-f]{6});/i)[1]));
    }
  });

  it("Design: Modern is the default; Retro is picked in Settings; each has its own accent color", async () => {
    fixture(false);
    renderAt("/settings");
    fireEvent.click(await screen.findByRole("tab", { name: "Display & appearance" }, { timeout: 4000 }));
    await openSection("Design");
    await openSection("Accent color");
    expect(screen.getByRole("radio", { name: /^Modern/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: /^Retro/ }));
    expect(document.documentElement.getAttribute("data-design")).toBe("retro");
    // Retro starts black & white
    expect(screen.getByRole("radio", { name: "Black & white" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Blue" }));
    expect(localStorage.getItem("p1k-retro-accent")).toBe("#3b82f6");
    expect(document.getElementById("accent-css-retro").textContent).toContain("--c-primary: ");
    // Black & white: the plain off-white / near-black look
    fireEvent.click(screen.getByRole("radio", { name: "Black & white" }));
    expect(localStorage.getItem("p1k-retro-accent")).toBe("mono");
    expect(document.getElementById("accent-css-retro").textContent).toBe("");
    fireEvent.click(screen.getByRole("radio", { name: /^Modern/ }));
    expect(document.documentElement.hasAttribute("data-design")).toBe(false);
    expect(localStorage.getItem("p1k-design")).toBe("glow");
    expect(screen.getByRole("radio", { name: "Orange" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: /^Retro/ }));
    expect(document.documentElement.getAttribute("data-design")).toBe("retro");
    expect(document.getElementById("retro-fonts")).toBeTruthy();
  });

  it("rounded buttons, pills and tabs: on by default, with a switch on the Sandbox tab", async () => {
    expect(getRoundedPref()).toBe(true);
    fixture(false);
    renderAt("/settings");
    fireEvent.click(await screen.findByRole("tab", { name: "Sandbox" }, { timeout: 4000 }));
    const toggle = screen.getByRole("switch", { name: "Rounded buttons, pills and tabs" });
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(document.documentElement.hasAttribute("data-rounded")).toBe(false);
    expect(localStorage.getItem("p1k-rounded")).toBe("0");
    expect(getRoundedPref()).toBe(false);
    fireEvent.click(toggle);
    expect(document.documentElement.hasAttribute("data-rounded")).toBe(true);
  });

  it("only known tokens within range are kept", () => {
    expect(cleanTokens({ "radius-lg": 999, "font-scale": 0.9, nope: 3, "card-pad": "x" })).toEqual({ "radius-lg": 32, "font-scale": 0.9 });
  });
});

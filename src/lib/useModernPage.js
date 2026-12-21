import { useCallback, useLayoutEffect, useState } from "react";
import { ACCENT_CHOICES, applyAccentColor, applyDesign, applyTheme, getAccentColor, getDesignPref, getThemePref } from "./theme";

// Put the visitor's own saved look back
const restoreLook = () => {
  applyDesign(getDesignPref(), { save: false });
  applyTheme(getThemePref(), { save: false });
  applyAccentColor("glow", getAccentColor("glow"), { save: false });
  applyAccentColor("retro", getAccentColor("retro"), { save: false });
};

/**
 * Public pages (the landing page and the demo) always open in the Modern design. A
 * visitor who picked Retro gets it back as soon as they leave; nothing is saved.
 */
export default function useModernPage() {
  useLayoutEffect(() => {
    const design = getDesignPref();
    if (design === "glow") return undefined;
    applyDesign("glow", { save: false });
    return () => applyDesign(design, { save: false });
  }, []);
}

/** A color choice's hex in a design (null: the design's built-in look). */
export const choiceHex = (design, id) => {
  const c = ACCENT_CHOICES.find(([cid]) => cid === id) || ACCENT_CHOICES[0];
  return design === "retro" ? c[3] : c[2];
};

/**
 * The demo's look switcher: try Modern or Retro, any of the nine colors, light or dark.
 * Nothing is saved; leaving the page puts the visitor's own look back.
 * look = { design: "glow" | "retro", color: a choice id ("orange"...), mode: "light" | "dark" }
 */
export const useTryLook = () => {
  const [look, setLook] = useState(() => ({ design: "glow", color: "orange", mode: getThemePref() === "dark" ? "dark" : "light" }));
  useLayoutEffect(() => {
    applyDesign(look.design, { save: false });
    applyTheme(look.mode, { save: false });
    applyAccentColor(look.design, choiceHex(look.design, look.color), { save: false });
  }, [look]);
  useLayoutEffect(() => restoreLook, []);
  const change = useCallback((patch) => setLook((l) => ({ ...l, ...patch })), []);
  return [look, change];
};

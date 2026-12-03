import { useEffect, useState } from "react";
import { supabase } from "../utils/supabaseClient";
import { THEME_TOKENS, cleanTokens, cssValue } from "./tokens";

// The app-wide theme overrides (see ./tokens.js). Stored in Supabase as the one
// row of app_theme (everyone can read it; only app admins can write it) and
// cached on the device so it applies before the first paint on the next visit.
const CACHE_KEY = "p1k-app-theme";

/** Set the overridden tokens as CSS variables on <html>; clear the rest. */
export const applyTokens = (values) => {
  const clean = cleanTokens(values);
  const style = document.documentElement.style;
  for (const t of THEME_TOKENS) {
    if (clean[t.key] === undefined) style.removeProperty(`--${t.key}`);
    else style.setProperty(`--${t.key}`, cssValue(t, clean[t.key]));
  }
  return clean;
};

export const getCachedTokens = () => {
  try {
    return cleanTokens(JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"));
  } catch {
    return {};
  }
};

const cache = (values) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(values));
  } catch {
    /* storage unavailable */
  }
};

let saved = getCachedTokens();
const listeners = new Set();
const publish = (values) => {
  saved = values;
  cache(values);
  applyTokens(values);
  listeners.forEach((fn) => fn(values));
};

/** The saved overrides (what everyone sees). */
export const getSavedTokens = () => saved;

export const useSavedTokens = () => {
  const [value, setValue] = useState(saved);
  useEffect(() => {
    listeners.add(setValue);
    return () => listeners.delete(setValue);
  }, []);
  return value;
};

/** Fetch the overrides and apply them. Quietly keeps the cache if the table isn't there. */
export const loadAppTheme = async () => {
  try {
    const { data, error } = await supabase.from("app_theme").select("tokens").eq("id", 1).maybeSingle();
    if (error) return saved;
    publish(cleanTokens(data?.tokens));
  } catch {
    /* offline or not set up: keep the cached theme */
  }
  return saved;
};

/** Save overrides for everyone (admins only; the database refuses anyone else). */
export const saveAppTheme = async (values, userId) => {
  const tokens = cleanTokens(values);
  const { data, error } = await supabase
    .from("app_theme")
    .upsert([{ id: 1, tokens, updated_at: new Date().toISOString(), updated_by: userId || null }], { onConflict: "id" })
    .select("tokens");
  if (error) throw error;
  if (!data?.length) throw new Error("Not allowed to change the theme");
  publish(tokens);
  return tokens;
};

/** True when the signed-in user is in app_admins (null while checking). */
export const useIsAppAdmin = (userId) => {
  const [admin, setAdmin] = useState(userId ? null : false);
  useEffect(() => {
    if (!userId) {
      setAdmin(false);
      return undefined;
    }
    let live = true;
    supabase
      .from("app_admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle()
      .then(
        ({ data, error }) => live && setAdmin(!error && !!data),
        () => live && setAdmin(false)
      );
    return () => {
      live = false;
    };
  }, [userId]);
  return admin;
};

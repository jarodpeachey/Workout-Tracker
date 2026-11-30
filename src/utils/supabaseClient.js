import { createClient } from "@supabase/supabase-js";
import { createSandboxClient } from "../sandbox/fakeSupabase";

// Sandbox mode runs the app against an in-browser copy of the data (see
// src/sandbox/fakeSupabase.js). It is a build-time flag, so production builds
// drop the sandbox code entirely.
export const IS_SANDBOX = import.meta.env.VITE_SANDBOX === "true";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!IS_SANDBOX && (!SUPABASE_URL || !SUPABASE_ANON_KEY)) {
  console.error("Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY environment variables.");
}

export const supabase = IS_SANDBOX ? createSandboxClient() : createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/** True when a Supabase error means a table/column from a pending migration doesn't exist yet. */
export const isMissingSchemaError = (error) =>
  !!error && (error.code === "42P01" || error.code === "42703" || error.code === "PGRST204" || error.code === "PGRST205" ||
    /does not exist|Could not find/i.test(error.message || ""));

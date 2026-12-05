// Shared helpers for Netlify Functions (server-side only).
//
// Required Netlify environment variables:
//   VITE_SUPABASE_URL            (already set for the frontend)
//   SUPABASE_SERVICE_ROLE_KEY    service role key — server only, never VITE_*
//   STRIPE_SECRET_KEY            sk_live_... / sk_test_...
//   STRIPE_PRICE_ID              price_... for the monthly plan ($2.99)
//   STRIPE_WEBHOOK_SECRET        whsec_... from the webhook endpoint
// Optional:
//   STRIPE_MODE                  "subscription" (default) or "payment" (one-time purchase)
//   APP_URL                      e.g. https://project1000.app (defaults to the request origin)

import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

export const env = (name, required = true) => {
  const v = process.env[name];
  if (required && !v) throw new Error(`Missing environment variable ${name}`);
  return v;
};

export const adminClient = () =>
  createClient(env("VITE_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

export const stripeClient = () => new Stripe(env("STRIPE_SECRET_KEY"));

// The iOS app calls these functions from capacitor://localhost, a different origin
const APP_ORIGINS = new Set(["capacitor://localhost", "ionic://localhost", "http://localhost", "https://localhost"]);
const corsHeaders = (req) => {
  const origin = req.headers.get("origin");
  if (!origin || !APP_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
};

/** Wrap a function so the app can call it: answers the CORS preflight and adds CORS headers. */
export const withCors = (handler) => async (req, context) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  const res = await handler(req, context);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(corsHeaders(req))) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
};

export const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Verify the caller's Supabase access token and return the auth user. */
export const requireUser = async (req) => {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
};

export const appUrl = (req) => env("APP_URL", false) || new URL(req.url).origin;

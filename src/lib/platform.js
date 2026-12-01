import { Capacitor } from "@capacitor/core";

/**
 * Web vs. the native iOS app (Capacitor).
 *
 * In the app, pages are served from capacitor://localhost, so anything that
 * relied on "same origin as the website" needs the real site address:
 *  - Netlify Functions (billing, account deletion)
 *  - links in emails (sign-up confirmation, password reset)
 * VITE_SITE_URL sets it for the app build (see .env.app.example).
 */
export const IS_NATIVE = Capacitor.isNativePlatform();
export const PLATFORM = Capacitor.getPlatform(); // "ios" | "android" | "web"
export const IS_IOS_APP = IS_NATIVE && PLATFORM === "ios";

export const SITE_URL = String(import.meta.env?.VITE_SITE_URL || "").replace(/\/+$/, "");

/** URL for a Netlify Function or other site path, from web or app. */
export const apiUrl = (path) => {
  if (!IS_NATIVE) return path;
  if (!SITE_URL) throw new Error("This app build is missing VITE_SITE_URL (the website address).");
  return `${SITE_URL}${path}`;
};

/** Absolute website URL for links that leave the app (emails). */
export const webUrl = (path) => {
  if (IS_NATIVE) return `${SITE_URL}${path}`;
  return `${window.location.origin}${path}`;
};

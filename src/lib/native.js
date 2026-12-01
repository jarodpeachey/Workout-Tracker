// Native features for the iOS app, each with a web fallback (or a no-op).
// Plugins are imported lazily so the website doesn't download them.
import { IS_NATIVE } from "./platform";

/* ---------------------------------------------------------------- haptics */

/** Light tap: checking off a set. */
export const hapticTap = async () => {
  if (!IS_NATIVE) return;
  try {
    const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* unavailable */
  }
};

/** Countdown tick (last 3 seconds of rest). Returns false on web so callers can vibrate instead. */
export const hapticTick = () => {
  if (!IS_NATIVE) return false;
  import("@capacitor/haptics").then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Medium })).catch(() => {});
  return true;
};

/** Rest is over. Returns false on web so callers can vibrate instead. */
export const hapticSuccess = () => {
  if (!IS_NATIVE) return false;
  import("@capacitor/haptics").then(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Success })).catch(() => {});
  return true;
};

/* ------------------------------------------------------- keep screen awake */
// Native: KeepAwake plugin. Web: Screen Wake Lock API (Chrome, Safari 16.4+),
// re-acquired when the tab comes back (browsers drop it when hidden).

let awakeHolders = 0;
let wakeLock = null;
const requestWebLock = async () => {
  try {
    if (awakeHolders > 0 && document.visibilityState === "visible" && navigator.wakeLock && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener?.("release", () => {
        wakeLock = null;
      });
    }
  } catch {
    wakeLock = null;
  }
};
if (typeof document !== "undefined") document.addEventListener("visibilitychange", requestWebLock);

/** Keep the screen on until the returned function is called. */
export const keepScreenOn = () => {
  awakeHolders += 1;
  if (IS_NATIVE) import("@capacitor-community/keep-awake").then(({ KeepAwake }) => KeepAwake.keepAwake()).catch(() => {});
  else requestWebLock();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    awakeHolders = Math.max(0, awakeHolders - 1);
    if (awakeHolders > 0) return;
    if (IS_NATIVE) import("@capacitor-community/keep-awake").then(({ KeepAwake }) => KeepAwake.allowSleep()).catch(() => {});
    else {
      wakeLock?.release?.().catch?.(() => {});
      wakeLock = null;
    }
  };
};

/* --------------------------------------------------- status bar & startup */

const darkNow = () => {
  const t = document.documentElement.getAttribute("data-theme");
  if (t === "light") return false;
  if (t === "system") return !window.matchMedia?.("(prefers-color-scheme: light)").matches;
  return true;
};

/** Match the status bar text to the theme (light text on dark backgrounds). */
export const syncStatusBar = async () => {
  if (!IS_NATIVE) return;
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setStyle({ style: darkNow() ? Style.Dark : Style.Light });
  } catch {
    /* unavailable */
  }
};

/** Called once at startup: status bar, theme changes, splash screen. */
export const initNative = async () => {
  if (!IS_NATIVE) return;
  document.documentElement.classList.add("native-app");
  syncStatusBar();
  // Follow theme changes (Settings -> Display) and OS changes ("Match my device")
  new MutationObserver(syncStatusBar).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.matchMedia?.("(prefers-color-scheme: light)").addEventListener?.("change", syncStatusBar);
  try {
    const { SplashScreen } = await import("@capacitor/splash-screen");
    // Let React paint first so the splash fades straight into the app
    requestAnimationFrame(() => setTimeout(() => SplashScreen.hide({ fadeOutDuration: 250 }), 60));
  } catch {
    /* unavailable */
  }
};

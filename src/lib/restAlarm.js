// "Rest's up" notification for the iOS app.
//
// While the app is open, the in-app timer plays the sound. When you lock the
// phone or switch apps mid-rest, JavaScript stops running, so we hand the end
// time to iOS as a local notification and cancel it when you come back.
// No-op on the web.
import { IS_NATIVE } from "./platform";

const NOTIFICATION_ID = 4100;
let rest = null; // { endsAt: ms, body: string, sound: boolean }
let inBackground = false;
let listening = false;
let permission = null; // "granted" | "denied" | "prompt" ...

const plugin = () => import("@capacitor/local-notifications").then((m) => m.LocalNotifications);

const cancel = async () => {
  try {
    await (await plugin()).cancel({ notifications: [{ id: NOTIFICATION_ID }] });
  } catch {
    /* nothing scheduled */
  }
};

const schedule = async () => {
  if (!rest || permission !== "granted") return;
  const at = new Date(rest.endsAt);
  if (at.getTime() - Date.now() < 1000) return;
  try {
    const LN = await plugin();
    await LN.cancel({ notifications: [{ id: NOTIFICATION_ID }] }).catch(() => {});
    await LN.schedule({
      notifications: [
        {
          id: NOTIFICATION_ID,
          title: "Rest's up",
          body: rest.body || "Time for your next set.",
          schedule: { at, allowWhileIdle: true },
          sound: rest.sound ? "default" : undefined,
        },
      ],
    });
  } catch {
    /* scheduling failed: the in-app timer still works */
  }
};

const listen = async () => {
  if (listening) return;
  listening = true;
  try {
    const { App } = await import("@capacitor/app");
    App.addListener("appStateChange", ({ isActive }) => {
      inBackground = !isActive;
      if (inBackground) schedule();
      else cancel();
    });
  } catch {
    listening = false;
  }
};

/** Ask once, from a tap (starting a rest), so the prompt has context. */
const ensurePermission = async () => {
  if (permission === "granted" || permission === "denied") return;
  try {
    const LN = await plugin();
    let { display } = await LN.checkPermissions();
    if (display === "prompt" || display === "prompt-with-rationale") ({ display } = await LN.requestPermissions());
    permission = display;
  } catch {
    permission = "denied";
  }
};

/**
 * Tell the alarm when the current rest ends (ms timestamp), or null when it's
 * over, skipped or closed. Call again whenever the end time changes (±15s).
 */
export const setRestEnd = (endsAt, { next = null, sound = true } = {}) => {
  if (!IS_NATIVE) return;
  if (!endsAt) {
    rest = null;
    cancel();
    return;
  }
  rest = { endsAt, sound, body: next ? `Up next: ${next.exercise} · ${next.detail}` : "Time for your next set." };
  listen();
  ensurePermission().then(() => {
    if (inBackground) schedule();
  });
};

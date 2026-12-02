// Rest-timer feedback: vibration only.
//
// The timer used to play tones through Web Audio. On iPhone that grabs the
// audio session and pauses or ducks whatever music is playing, so it's gone:
// the countdown buzzes and never makes a sound. In the iOS app that's a native
// haptic; on the web, navigator.vibrate where the browser supports it.
import { hapticTick, hapticSuccess } from "./native";

const vibrate = (pattern) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
};

/** Short buzz for each of the last 3 seconds. */
export const playTick = () => {
  if (!hapticTick()) vibrate(30);
};

/** Double buzz: rest is over. */
export const playDone = () => {
  if (!hapticSuccess()) vibrate([180, 80, 180]);
};

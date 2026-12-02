// Rest-timer feedback: vibration only.
//
// The timer used to play tones through Web Audio. On iPhone that grabs the
// audio session and pauses or ducks whatever music is playing, so it's gone:
// the countdown buzzes (where the device supports it) and never makes a sound.

const vibrate = (pattern) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
};

/** Short buzz for each of the last 3 seconds. */
export const playTick = () => vibrate(30);

/** Double buzz: rest is over. */
export const playDone = () => vibrate([180, 80, 180]);

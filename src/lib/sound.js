// Rest-timer sounds, synthesized with Web Audio (no audio files to load).
// Browsers only allow audio after a user gesture, so call unlockAudio() from
// a tap (e.g. checking off a set) before the timer needs to play.

let ctx = null;

const getCtx = () => {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  return ctx;
};

export const unlockAudio = () => {
  const c = getCtx();
  if (c?.state === "suspended") c.resume().catch(() => {});
};

const tone = (freq, start, duration, volume = 0.18, type = "sine") => {
  const c = getCtx();
  if (!c) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = c.currentTime + start;
  // Short attack and exponential release so it sounds like a soft chime, not a beep
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
};

const vibrate = (pattern) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
};

/** Soft tick for the last 3 seconds. */
export const playTick = () => {
  tone(880, 0, 0.12, 0.12);
  vibrate(30);
};

/** Rising two-note chime: rest is over. */
export const playDone = () => {
  tone(660, 0, 0.25, 0.2);
  tone(990, 0.16, 0.45, 0.2);
  vibrate([180, 80, 180]);
};

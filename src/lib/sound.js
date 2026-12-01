// Rest-timer sounds, synthesized with Web Audio (no audio files to load).
// Browsers only allow audio after a user gesture, so call unlockAudio() from
// a tap (e.g. checking off a set) before the timer needs to play.
//
// iPhone notes:
// - Web Audio is muted by the ring/silent switch unless the page's audio
//   session is "playback" (navigator.audioSession, Safari 16.4+).
// - Safari can leave the context "suspended" or "interrupted" (after a call,
//   locking the phone, switching apps), so every sound resumes it first.
// - The context only truly unlocks once something plays inside the tap, so
//   unlockAudio() plays one silent sample.

let ctx = null;

const getCtx = () => {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx || ctx.state === "closed") {
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  return ctx;
};

const usePlaybackSession = () => {
  try {
    if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback";
  } catch {
    /* unsupported */
  }
};

export const unlockAudio = () => {
  usePlaybackSession();
  const c = getCtx();
  if (!c) return;
  if (c.state !== "running") c.resume().catch(() => {});
  try {
    const src = c.createBufferSource();
    src.buffer = c.createBuffer(1, 1, 22050);
    src.connect(c.destination);
    src.start(0);
  } catch {
    /* ignore */
  }
};

const schedule = (c, freq, start, duration, volume, type) => {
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

const tone = (freq, start, duration, volume = 0.3, type = "sine") => {
  const c = getCtx();
  if (!c) return;
  if (c.state === "running") return schedule(c, freq, start, duration, volume, type);
  // Suspended/interrupted: wake it up, then play (timing is relative to resume)
  c.resume()
    .then(() => schedule(c, freq, start, duration, volume, type))
    .catch(() => {});
};

import { hapticTick, hapticSuccess } from "./native";

const vibrate = (pattern) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
};

/** Soft tick for the last 3 seconds. */
export const playTick = () => {
  tone(880, 0, 0.14, 0.25);
  if (!hapticTick()) vibrate(30);
};

/** Rising two-note chime: rest is over. */
export const playDone = () => {
  tone(660, 0, 0.3, 0.4);
  tone(990, 0.16, 0.5, 0.4);
  if (!hapticSuccess()) vibrate([180, 80, 180]);
};

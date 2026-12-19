// The workout timer's pause rules.
//  - Pause / Resume by hand: resuming moves the start time forward by the length
//    of the break, so "finished - started" is always the time trained.
//  - 15 minutes without a set checked off pauses it by itself, with the last 5
//    of those taken off (the timer stops at 10 minutes after the last set).
export const IDLE_MS = 15 * 60000;
export const IDLE_CUT_MS = 5 * 60000;

const ms = (v) => (v ? new Date(v).getTime() : 0);

/**
 * { startedAt, pausedAt, auto, idleAt }; pausedAt (ms) is null while it runs,
 * idleAt is when it will pause itself.
 * saved: { pausedAt, activityAt } in ms; lastSet: ms.
 */
export const timerState = (startedAt, saved = {}, lastSet = null, now = Date.now()) => {
  if (!startedAt) return { startedAt: null, pausedAt: null, auto: false, idleAt: null };
  if (saved?.pausedAt) return { startedAt, pausedAt: saved.pausedAt, auto: false, idleAt: null };
  const active = Math.max(ms(startedAt), saved?.activityAt || 0, lastSet || 0);
  const idleAt = active + IDLE_MS;
  if (now >= idleAt) return { startedAt, pausedAt: idleAt - IDLE_CUT_MS, auto: true, idleAt: null };
  return { startedAt, pausedAt: null, auto: false, idleAt };
};

/** Seconds on the workout clock. */
export const elapsedSeconds = ({ startedAt, pausedAt }, now = Date.now()) => (startedAt ? Math.max(0, Math.round(((pausedAt ?? now) - ms(startedAt)) / 1000)) : 0);

/** The start time after a break that ends now. */
export const shiftedStart = ({ startedAt, pausedAt }, now = Date.now()) => new Date(ms(startedAt) + Math.max(0, now - pausedAt)).toISOString();

const key = (dateKey) => `p1k-timer-${dateKey}`;
export const readTimer = (dateKey) => {
  try {
    return JSON.parse(localStorage.getItem(key(dateKey))) || {};
  } catch {
    return {};
  }
};
export const writeTimer = (dateKey, value) => {
  try {
    if (value) localStorage.setItem(key(dateKey), JSON.stringify(value));
    else localStorage.removeItem(key(dateKey));
  } catch {
    /* storage unavailable */
  }
};

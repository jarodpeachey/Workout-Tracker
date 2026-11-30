import { describe, it, expect } from "vitest";
import { backfillHistory } from "../accountMigration.js";

const ACCOUNT = "2025-12-30T23:53:01Z";
const NOW = "2026-11-30T15:00:00Z";

describe("backfillHistory dates", () => {
  it("starts at the exercise's creation date and ends now when never updated", () => {
    const [start, current] = backfillHistory([{ id: "a", user_id: "u", oneRM: 245, starting_onerm: 215, created_at: "2025-12-31T00:40:25Z", updated_at: null }], { accountCreatedAt: ACCOUNT, now: NOW });
    expect(start).toMatchObject({ field: "oneRM", value: 215, recorded_at: "2025-12-31T00:40:25Z" });
    expect(current).toMatchObject({ field: "oneRM", value: 245, recorded_at: NOW });
  });

  it("falls back to the account creation date when the exercise has no date", () => {
    const [start] = backfillHistory([{ id: "a", user_id: "u", sixRM: 210, starting_sixrm: 150, created_at: null }], { accountCreatedAt: ACCOUNT, now: NOW });
    expect(start.recorded_at).toBe(ACCOUNT);
  });

  it("uses updated_at for the current point only when it's after the start", () => {
    const later = backfillHistory([{ id: "a", oneRM: 300, starting_onerm: 250, created_at: "2026-01-01", updated_at: "2026-06-01" }], { now: NOW });
    expect(later[1].recorded_at).toBe("2026-06-01");
    const same = backfillHistory([{ id: "a", oneRM: 300, starting_onerm: 250, created_at: "2026-01-01", updated_at: "2026-01-01" }], { now: NOW });
    expect(same[1].recorded_at).toBe(NOW);
  });

  it("never gives the start and current points the same timestamp", () => {
    const pts = backfillHistory(
      [
        { id: "a", oneRM: 1, starting_onerm: 0.5, created_at: "2026-01-01" },
        { id: "b", sixRM: 2, starting_sixrm: 1, created_at: null },
        { id: "c", threeRM: 3, starting_threerm: 2, created_at: "2026-02-01", updated_at: "2026-01-01" },
      ],
      { accountCreatedAt: ACCOUNT, now: NOW }
    );
    for (const id of ["a", "b", "c"]) {
      const [s, c] = pts.filter((p) => p.exercise_id === id);
      expect(new Date(c.recorded_at) > new Date(s.recorded_at), id).toBe(true);
    }
  });

  it("only one point when the weight never changed", () => {
    expect(backfillHistory([{ id: "a", oneRM: 200, starting_onerm: 200, created_at: "2026-01-01" }], { now: NOW })).toHaveLength(1);
  });
});

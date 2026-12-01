// @vitest-environment node
import { describe, it, expect } from "vitest";
import { rowForEvent, userIdsForEvent } from "../../../netlify/functions/revenuecat-webhook.mjs";

const uid = "3f2a9c1e-1234-4abc-9def-0123456789ab";
const exp = Date.UTC(2027, 0, 1);

describe("RevenueCat webhook", () => {
  it("purchases and renewals give access until the expiry", () => {
    for (const type of ["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION"])
      expect(rowForEvent({ type, expiration_at_ms: exp })).toEqual({ status: "active", current_period_end: new Date(exp).toISOString(), cancel_at_period_end: false });
  });
  it("a cancellation keeps access until it runs out; expiry ends it", () => {
    expect(rowForEvent({ type: "CANCELLATION", expiration_at_ms: exp })).toMatchObject({ status: "active", cancel_at_period_end: true });
    expect(rowForEvent({ type: "EXPIRATION", expiration_at_ms: exp })).toMatchObject({ status: "expired" });
    expect(rowForEvent({ type: "BILLING_ISSUE" })).toMatchObject({ status: "past_due" });
    expect(rowForEvent({ type: "TEST" })).toBeNull();
  });
  it("only Supabase user ids are used", () => {
    expect(userIdsForEvent({ app_user_id: uid, original_app_user_id: "$RCAnonymousID:abc", aliases: [uid, "x"] })).toEqual([uid]);
  });
});

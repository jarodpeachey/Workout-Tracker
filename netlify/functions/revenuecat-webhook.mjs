// POST /.netlify/functions/revenuecat-webhook
// RevenueCat (App Store purchases in the iOS app) -> Supabase: keeps
// public.subscriptions in sync, the same row the Stripe webhook writes, so
// access checks work the same for web and app subscribers.
//
// Configure in RevenueCat: Project -> Integrations -> Webhooks
//   URL:                  https://<site>/.netlify/functions/revenuecat-webhook
//   Authorization header: the value of REVENUECAT_WEBHOOK_AUTH (any long random string)
//
// The app logs in to RevenueCat with the Supabase user id, so event.app_user_id
// is the subscriptions.user_id.
import { adminClient, env, json } from "./_shared.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// RevenueCat event type -> what it means for our row
const ACTIVE = new Set(["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE", "SUBSCRIPTION_EXTENDED", "TEMPORARY_ENTITLEMENT_GRANT", "NON_RENEWING_PURCHASE"]);

/** Pure mapping, exported for tests: event -> partial subscriptions row, or null to ignore. */
export const rowForEvent = (event) => {
  const type = event?.type;
  const expires = event?.expiration_at_ms ? new Date(Number(event.expiration_at_ms)).toISOString() : null;
  if (ACTIVE.has(type)) return { status: "active", current_period_end: expires, cancel_at_period_end: false };
  if (type === "CANCELLATION") return { status: "active", current_period_end: expires, cancel_at_period_end: true }; // access until it expires
  if (type === "BILLING_ISSUE") return { status: "past_due", current_period_end: expires };
  if (type === "EXPIRATION") return { status: "expired", current_period_end: expires, cancel_at_period_end: false };
  return null; // TEST, TRANSFER, SUBSCRIBER_ALIAS, etc.
};

/** Every Supabase user id this event is about (aliases cover anonymous -> signed-in). */
export const userIdsForEvent = (event) => {
  const ids = [event?.app_user_id, event?.original_app_user_id, ...(event?.aliases || [])];
  return [...new Set(ids.filter((id) => typeof id === "string" && UUID.test(id)))];
};

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const expected = env("REVENUECAT_WEBHOOK_AUTH");
  const got = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (got !== expected && req.headers.get("authorization") !== expected) return json(401, { error: "Unauthorized" });

  const body = await req.json().catch(() => null);
  const event = body?.event;
  if (!event) return json(400, { error: "No event" });

  const patch = rowForEvent(event);
  const userIds = userIdsForEvent(event);
  if (!patch || !userIds.length) return json(200, { ignored: event.type || "unknown" });

  const admin = adminClient();
  for (const userId of userIds) {
    // Never downgrade someone you've given lifetime access
    const { data: current } = await admin.from("subscriptions").select("status").eq("user_id", userId).maybeSingle();
    if (current?.status === "lifetime") continue;
    const { error } = await admin
      .from("subscriptions")
      .upsert(
        { user_id: userId, ...patch, price_id: event.product_id ? `appstore:${event.product_id}` : null, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
    // 500 makes RevenueCat retry instead of the purchase silently never being recorded
    if (error) return json(500, { error: `subscriptions upsert failed: ${error.message}` });
  }
  return json(200, { received: true });
};

// POST /.netlify/functions/stripe-webhook
// Stripe -> Supabase: keeps public.subscriptions in sync. Configure in Stripe:
//   Developers -> Webhooks -> endpoint https://<site>/.netlify/functions/stripe-webhook
//   events: checkout.session.completed, customer.subscription.created,
//           customer.subscription.updated, customer.subscription.deleted
import { adminClient, stripeClient, env, json } from "./_shared.mjs";

const STATUS_MAP = {
  active: "active",
  trialing: "active", // a Stripe-side trial is still a paid plan in progress
  past_due: "past_due",
  unpaid: "past_due",
  incomplete: "past_due",
  canceled: "canceled",
  incomplete_expired: "expired",
  paused: "canceled",
};

// Throws if the write fails (e.g. the subscriptions table doesn't exist yet),
// so the handler returns 500 and Stripe retries the event for up to 3 days
// instead of the payment silently never being recorded.
const upsert = async (admin, row) => {
  const { error } = await admin.from("subscriptions").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(`subscriptions upsert failed: ${error.message}`);
};

const userIdForCustomer = async (admin, stripe, customerId, metadataUserId) => {
  if (metadataUserId) return metadataUserId;
  const { data } = await admin.from("subscriptions").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
  if (data?.user_id) return data.user_id;
  const customer = await stripe.customers.retrieve(customerId);
  return customer?.metadata?.user_id || null;
};

const syncSubscription = async (admin, stripe, subscription) => {
  const userId = await userIdForCustomer(admin, stripe, subscription.customer, subscription.metadata?.user_id);
  if (!userId) return;
  const item = subscription.items?.data?.[0];
  const periodEnd = item?.current_period_end ?? subscription.current_period_end;
  await upsert(admin, {
    user_id: userId,
    status: STATUS_MAP[subscription.status] || "expired",
    stripe_customer_id: subscription.customer,
    stripe_subscription_id: subscription.id,
    price_id: item?.price?.id || null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: !!subscription.cancel_at_period_end,
  });
};

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const stripe = stripeClient();
  const admin = adminClient();

  let event;
  try {
    const body = await req.text();
    event = stripe.webhooks.constructEvent(body, req.headers.get("stripe-signature"), env("STRIPE_WEBHOOK_SECRET"));
  } catch (err) {
    return json(400, { error: `Webhook signature verification failed: ${err.message}` });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        const userId = session.client_reference_id || session.metadata?.user_id;
        if (!userId) break;
        if (session.mode === "payment" && session.payment_status === "paid") {
          // One-time purchase model: buying once = lifetime access
          await upsert(admin, { user_id: userId, status: "lifetime", stripe_customer_id: session.customer });
        } else if (session.subscription) {
          await syncSubscription(admin, stripe, await stripe.subscriptions.retrieve(session.subscription));
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(admin, stripe, event.data.object);
        break;
      default:
        break;
    }
  } catch (err) {
    console.error(`stripe-webhook ${event.type} ${event.id}:`, err.message);
    return json(500, { error: "Couldn't record this event yet; Stripe will retry." });
  }
  return json(200, { received: true });
};

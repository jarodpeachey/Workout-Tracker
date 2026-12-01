// POST /.netlify/functions/create-checkout
// Starts a Stripe Checkout session for the signed-in user and returns { url }.
import { adminClient, stripeClient, env, json, requireUser, appUrl, withCors } from "./_shared.mjs";

export default withCors(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const user = await requireUser(req);
  if (!user) return json(401, { error: "Not signed in" });

  const stripe = stripeClient();
  const admin = adminClient();
  const mode = env("STRIPE_MODE", false) === "payment" ? "payment" : "subscription";

  const { data: sub, error: subError } = await admin.from("subscriptions").select("*").eq("user_id", user.id).maybeSingle();
  // Don't take money we can't record: billing needs migration 001's subscriptions table
  if (subError) return json(503, { error: "Billing isn't set up yet. Please try again later." });
  if (sub?.status === "active" || sub?.status === "lifetime") return json(400, { error: "You already have access." });

  // Reuse one Stripe customer per user
  let customerId = sub?.stripe_customer_id;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } });
    customerId = customer.id;
    await admin
      .from("subscriptions")
      .upsert({ user_id: user.id, stripe_customer_id: customerId, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  }

  const base = appUrl(req);
  const session = await stripe.checkout.sessions.create({
    mode,
    customer: customerId,
    client_reference_id: user.id,
    line_items: [{ price: env("STRIPE_PRICE_ID"), quantity: 1 }],
    allow_promotion_codes: true,
    success_url: `${base}/settings?billing=success`,
    cancel_url: `${base}/settings?billing=canceled`,
    ...(mode === "subscription"
      ? { subscription_data: { metadata: { user_id: user.id } } }
      : { payment_intent_data: { metadata: { user_id: user.id } } }),
    metadata: { user_id: user.id },
  });

  return json(200, { url: session.url });
});

// POST /.netlify/functions/billing-portal
// Opens the Stripe customer portal (update card, cancel, invoices). Returns { url }.
import { adminClient, stripeClient, json, requireUser, appUrl, withCors } from "./_shared.mjs";

export default withCors(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const user = await requireUser(req);
  if (!user) return json(401, { error: "Not signed in" });

  const { data: sub } = await adminClient().from("subscriptions").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (!sub?.stripe_customer_id) return json(400, { error: "No billing account yet." });

  const session = await stripeClient().billingPortal.sessions.create({
    customer: sub.stripe_customer_id,
    return_url: `${appUrl(req)}/settings`,
  });
  return json(200, { url: session.url });
});

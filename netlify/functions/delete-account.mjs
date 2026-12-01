// POST /.netlify/functions/delete-account
// Permanently deletes the signed-in user and all their data. Required by the
// App Store / Play Store once this is wrapped as an app, and good practice now.
import { adminClient, stripeClient, json, requireUser, withCors } from "./_shared.mjs";

const TABLES = ["lift_history", "workout_sessions", "schedules", "workouts", "exercises", "formats", "subscriptions", "profiles"];

export default withCors(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const user = await requireUser(req);
  if (!user) return json(401, { error: "Not signed in" });
  const admin = adminClient();

  // Cancel any live Stripe subscription first so they aren't billed again
  const { data: sub } = await admin.from("subscriptions").select("stripe_subscription_id").eq("user_id", user.id).maybeSingle();
  if (sub?.stripe_subscription_id && process.env.STRIPE_SECRET_KEY) {
    try {
      await stripeClient().subscriptions.cancel(sub.stripe_subscription_id);
    } catch {
      /* already canceled */
    }
  }

  for (const table of TABLES) {
    const col = table === "profiles" ? "id" : "user_id";
    const { error } = await admin.from(table).delete().eq(col, user.id);
    if (error && !/does not exist/i.test(error.message)) return json(500, { error: `Failed deleting ${table}` });
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json(500, { error: "Failed deleting account" });
  return json(200, { deleted: true });
});

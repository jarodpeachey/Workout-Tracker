// Subscription / trial entitlement logic.
//
// Billing is OFF unless VITE_BILLING_ENABLED=true, so deploying this code
// never locks anyone out before Stripe is configured.

export const PRICE_LABEL = import.meta.env?.VITE_PRICE_LABEL || "$3.99/month";
export const TRIAL_DAYS = Number(import.meta.env?.VITE_TRIAL_DAYS || 14);
export const BILLING_ENABLED = String(import.meta.env?.VITE_BILLING_ENABLED || "") === "true";

const DAY = 24 * 60 * 60 * 1000;

/**
 * @param subscription row from `subscriptions` (or null)
 * @param userCreatedAt ISO string of the auth user's creation
 * @returns { hasAccess, status, daysLeft, label }
 *   status: 'disabled' | 'lifetime' | 'active' | 'trialing' | 'past_due' | 'expired'
 */
export const getAccess = (subscription, userCreatedAt, { enabled = BILLING_ENABLED, now = Date.now() } = {}) => {
  if (!enabled) return { hasAccess: true, status: "disabled", daysLeft: null, label: "" };

  const status = subscription?.status;
  if (status === "lifetime") return { hasAccess: true, status, daysLeft: null, label: "Lifetime access" };
  if (status === "active") {
    return {
      hasAccess: true,
      status,
      daysLeft: null,
      label: subscription.cancel_at_period_end ? "Active — cancels at period end" : "Active",
    };
  }
  // Stripe gives a grace period on failed payments; keep access while it retries.
  if (status === "past_due") return { hasAccess: true, status, daysLeft: null, label: "Payment issue — update your card" };

  const trialEnd = subscription?.trial_ends_at
    ? new Date(subscription.trial_ends_at).getTime()
    : userCreatedAt
      ? new Date(userCreatedAt).getTime() + TRIAL_DAYS * DAY
      : now + TRIAL_DAYS * DAY;
  const daysLeft = Math.ceil((trialEnd - now) / DAY);
  if (daysLeft > 0 && status !== "canceled") {
    return { hasAccess: true, status: "trialing", daysLeft, label: `Free trial — ${daysLeft} day${daysLeft === 1 ? "" : "s"} left` };
  }
  return { hasAccess: false, status: "expired", daysLeft: 0, label: "Trial ended" };
};

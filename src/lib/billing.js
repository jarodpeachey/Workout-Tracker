// Subscription / trial entitlement logic.
//
// Billing is OFF unless VITE_BILLING_ENABLED=true, so deploying this code
// never locks anyone out before Stripe is configured.

// Plans (each price can be overridden per environment). Monthly is the base price;
// annual and lifetime are shown on the landing page.
const env = import.meta.env || {};
export const PRICE_LABEL = env.VITE_PRICE_LABEL || "$2.99/month";
export const PLANS = [
  { id: "monthly", name: "Monthly", price: env.VITE_PRICE_MONTHLY || "$2.99", per: "/month", note: "Cancel anytime" },
  { id: "annual", name: "Annual", price: env.VITE_PRICE_ANNUAL || "$23.99", per: "/year", note: env.VITE_PRICE_ANNUAL_NOTE || "$2.00/month · save 33%", best: true },
  { id: "lifetime", name: "Lifetime", price: env.VITE_PRICE_LIFETIME || "$74.99", per: "once", note: "Pay once, yours for good" },
];
export const TRIAL_DAYS = Number(env.VITE_TRIAL_DAYS || 7);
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

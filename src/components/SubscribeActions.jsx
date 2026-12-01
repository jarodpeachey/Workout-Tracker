import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { CreditCard, RotateCcw } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { PRICE_LABEL } from "../lib/billing";
import { startCheckout, openBillingPortal } from "../lib/billingApi";
import { IS_IOS_APP } from "../lib/platform";
import { IAP_ENABLED, getSubscriptionOffer, buySubscription, restoreSubscription } from "../lib/iap";

/**
 * Subscribe / manage buttons for the paywall and Settings.
 *  - Website: Stripe Checkout and the Stripe billing portal.
 *  - iOS app: Apple in-app purchase (RevenueCat) with Restore Purchases, and
 *    the auto-renew terms Apple asks for. The app never links to Stripe.
 */
const SubscribeActions = ({ variant = "settings" }) => {
  const { authUser, access, refreshSubscription } = useWorkout();
  const [busy, setBusy] = useState(false);
  const [offer, setOffer] = useState(null);
  const subscribed = ["active", "past_due"].includes(access?.status);
  const full = variant === "paywall";

  useEffect(() => {
    if (!IAP_ENABLED || !authUser?.id) return;
    getSubscriptionOffer(authUser.id)
      .then(setOffer)
      .catch(() => setOffer(null));
  }, [authUser?.id]);

  // The webhook updates our database a moment after Apple confirms the purchase
  const waitForAccess = async () => {
    for (let i = 0; i < 8; i++) {
      await refreshSubscription();
      await new Promise((r) => setTimeout(r, 1500));
    }
  };

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e?.message || "Something went wrong");
    }
    setBusy(false);
  };

  if (access?.status === "lifetime") return null;

  /* ---------------- iOS app ---------------- */
  if (IS_IOS_APP) {
    if (subscribed) {
      return <p className="text-sm text-gray-dark">Manage or cancel in your iPhone's Settings → your name → Subscriptions.</p>;
    }
    if (!IAP_ENABLED) {
      return <p className="text-sm text-gray-dark">Subscriptions aren't available in the app yet.</p>;
    }
    const price = offer?.price || PRICE_LABEL;
    return (
      <div className={full ? "space-y-3" : "flex flex-col gap-2 items-start"}>
        <button
          className={`btn ${full ? "w-full" : "btn-sm"} flex items-center justify-center gap-2`}
          disabled={busy}
          onClick={() =>
            run(async () => {
              const ok = await buySubscription(authUser?.id);
              if (ok) {
                toast.success("You're subscribed — thank you!");
                await waitForAccess();
              }
            })
          }
        >
          {busy ? "Working…" : `Subscribe · ${price}/month`}
        </button>
        <button
          type="button"
          className={`btn btn-secondary ${full ? "w-full" : "btn-sm"} flex items-center justify-center gap-2`}
          disabled={busy}
          onClick={() =>
            run(async () => {
              const ok = await restoreSubscription(authUser?.id);
              if (ok) {
                toast.success("Purchase restored");
                await waitForAccess();
              } else toast("No earlier purchase found for this Apple ID");
            })
          }
        >
          <RotateCcw className="w-4 h-4" /> Restore purchases
        </button>
        {/* Auto-renewing subscription disclosure (App Store guideline 3.1.2) */}
        <p className="text-[11px] leading-snug text-gray-dark">
          Project 1,000 Pro: {price} per month, renews automatically until cancelled. Payment is charged to your Apple ID. Cancel anytime in your iPhone's Settings at least 24 hours before the period ends.{" "}
          <Link to="/terms" className="underline">
            Terms
          </Link>{" "}
          ·{" "}
          <Link to="/privacy" className="underline">
            Privacy
          </Link>
        </p>
      </div>
    );
  }

  /* ---------------- website (Stripe) ---------------- */
  if (subscribed) {
    return (
      <button className="btn btn-secondary btn-sm flex items-center gap-2" disabled={busy} onClick={() => run(openBillingPortal)}>
        <CreditCard className="w-4 h-4" /> Manage billing
      </button>
    );
  }
  return (
    <button className={`btn ${full ? "w-full" : "btn-sm"} flex items-center justify-center gap-2`} disabled={busy} onClick={() => run(startCheckout)}>
      {full ? (busy ? "Opening checkout…" : `Continue for ${PRICE_LABEL}`) : (
        <>
          <CreditCard className="w-4 h-4" /> Subscribe
        </>
      )}
    </button>
  );
};

export default SubscribeActions;

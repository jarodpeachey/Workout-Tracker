// Apple in-app purchase for the iOS app, through RevenueCat.
//
// Apple requires its own payment system for subscriptions sold inside the app,
// so the app never shows Stripe. RevenueCat handles the purchase and tells our
// server (netlify/functions/revenuecat-webhook.mjs), which updates the same
// `subscriptions` row Stripe does. Access checks (getAccess) don't change.
//
// Off until VITE_REVENUECAT_IOS_KEY is set for the app build.
import { IS_IOS_APP } from "./platform";

const API_KEY = import.meta.env?.VITE_REVENUECAT_IOS_KEY || "";
const ENTITLEMENT = import.meta.env?.VITE_REVENUECAT_ENTITLEMENT || "pro";

export const IAP_ENABLED = IS_IOS_APP && !!API_KEY;

let configuredFor = null;

const purchases = async (userId) => {
  const { Purchases } = await import("@revenuecat/purchases-capacitor");
  if (!userId) throw new Error("Sign in first.");
  // Our Supabase user id is the RevenueCat app user id, so the webhook knows whose row to update
  if (!configuredFor) {
    await Purchases.configure({ apiKey: API_KEY, appUserID: userId });
    configuredFor = userId;
  } else if (configuredFor !== userId) {
    await Purchases.logIn({ appUserID: userId });
    configuredFor = userId;
  }
  return Purchases;
};

const hasPro = (customerInfo) => !!customerInfo?.entitlements?.active?.[ENTITLEMENT];

/** The subscription on offer (price string, period) or null if none is set up. */
export const getSubscriptionOffer = async (userId) => {
  if (!IAP_ENABLED) return null;
  const P = await purchases(userId);
  const offerings = await P.getOfferings();
  const pkg = offerings?.current?.monthly || offerings?.current?.availablePackages?.[0] || null;
  if (!pkg) return null;
  return { pkg, price: pkg.product?.priceString || "", title: pkg.product?.title || "Project 1,000 Pro" };
};

/** Buy the subscription. Resolves true when the user now has access, false if they cancelled. */
export const buySubscription = async (userId) => {
  const P = await purchases(userId);
  const offer = await getSubscriptionOffer(userId);
  if (!offer) throw new Error("Subscriptions aren't available right now. Please try again later.");
  try {
    const { customerInfo } = await P.purchasePackage({ aPackage: offer.pkg });
    return hasPro(customerInfo);
  } catch (e) {
    if (e?.userCancelled || e?.code === "1" || /cancel/i.test(e?.message || "")) return false;
    throw e;
  }
};

/** Restore an earlier App Store purchase (required by Apple). Resolves true if one was found. */
export const restoreSubscription = async (userId) => {
  const P = await purchases(userId);
  const { customerInfo } = await P.restorePurchases();
  return hasPro(customerInfo);
};

/** Forget the signed-in user (call on sign out). */
export const resetPurchasesUser = async () => {
  if (!IAP_ENABLED || !configuredFor) return;
  try {
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    await Purchases.logOut();
  } catch {
    /* already anonymous */
  }
  configuredFor = null;
};

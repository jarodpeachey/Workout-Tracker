// Browser-side calls to the Netlify Functions in netlify/functions.
import { supabase, IS_SANDBOX } from "../utils/supabaseClient";
import { apiUrl } from "./platform";

const call = async (name) => {
  if (IS_SANDBOX) {
    throw new Error("Billing and account deletion are disabled in sandbox mode.");
  }
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  const res = await fetch(apiUrl(`/.netlify/functions/${name}`), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
};

export const startCheckout = async () => {
  const { url } = await call("create-checkout");
  window.location.assign(url);
};

export const openBillingPortal = async () => {
  const { url } = await call("billing-portal");
  window.location.assign(url);
};

export const deleteAccount = () => call("delete-account");

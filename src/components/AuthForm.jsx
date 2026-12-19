import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { supabase, IS_SANDBOX } from "../utils/supabaseClient";
import { TRIAL_DAYS, BILLING_ENABLED } from "../lib/billing";
import logo from "../logo-2.png";
import { usePageMeta } from "../lib/seo";
import { webUrl } from "../lib/platform";

const friendly = (msg = "") => {
  if (/invalid login/i.test(msg)) return "That email and password don't match. Try again or reset your password.";
  if (/already registered/i.test(msg)) return "There's already an account with that email. Sign in instead.";
  if (/email not confirmed/i.test(msg)) return "Confirm your email first — check your inbox for the link.";
  if (/rate limit/i.test(msg)) return "Too many attempts. Wait a minute and try again.";
  return msg || "Something went wrong. Try again.";
};

const AuthForm = () => {
  usePageMeta({ title: "Log in", description: "Log in or create your Project 1,000 account.", noindex: true });
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get("mode") === "signup" ? "signup" : "signin"); // signin | signup | forgot
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(null); // "confirm" | "reset"
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    if (mode !== "forgot" && password.length < (mode === "signup" ? 8 : 1)) {
      return setError(mode === "signup" ? "Use at least 8 characters for your password." : "Enter your password.");
    }
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate("/", { replace: true });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: webUrl("/") },
        });
        if (error) throw error;
        if (data?.session) navigate("/", { replace: true });
        else setSent("confirm");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: webUrl("/reset-password") });
        if (error) throw error;
        setSent("reset");
      }
    } catch (err) {
      setError(friendly(err.message));
    }
    setLoading(false);
  };

  const switchMode = (m) => {
    setMode(m);
    setError("");
    setSent(null);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: "var(--page-bg)", backgroundImage: "var(--page-glow)", paddingTop: "max(1rem, env(safe-area-inset-top))" }}>
      <div className="w-full max-w-md">
        <Link to="/" className="flex justify-center mb-6">
          <img src={logo} alt="Project 1,000 home" className="h-14 logo-tint" />
        </Link>
        <div className="card glow p-6 sm:p-8">
          {sent ? (
            <div className="text-center py-4">
              <MailCheck className="w-10 h-10 mx-auto text-success mb-3" />
              <h3 className="mb-2">Check your email</h3>
              <p className="text-gray-dark text-sm">
                {sent === "confirm"
                  ? `We sent a confirmation link to ${email}. Click it to finish creating your account.`
                  : `If ${email} has an account, a password reset link is on its way.`}
              </p>
              <button className="btn btn-secondary btn-sm mt-6" onClick={() => switchMode("signin")}>
                Back to sign in
              </button>
            </div>
          ) : (
            <>
              {mode !== "forgot" ? (
                <div className="grid grid-cols-2 gap-1 p-1 bg-gray-light rounded-md mb-6" role="tablist">
                  {[
                    ["signin", "Sign in"],
                    ["signup", "Create account"],
                  ].map(([m, label]) => (
                    <button key={m} role="tab" aria-selected={mode === m} onClick={() => switchMode(m)} className={`py-2 rounded-btn text-sm font-medium ${mode === m ? "text-on-accent shadow-md" : "text-gray-dark hover:text-black"}`}
                      style={mode === m ? { background: "var(--brand-gradient)" } : undefined}>
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mb-6">
                  <h3>Reset your password</h3>
                  <p className="text-sm text-gray-dark">We'll email you a link to choose a new one.</p>
                </div>
              )}
              {mode === "signup" && BILLING_ENABLED && (
                <p className="text-sm text-gray-dark -mt-2 mb-4">Free for {TRIAL_DAYS} days. No card needed to start.</p>
              )}
              {IS_SANDBOX && <p className="text-xs bg-secondary/10 border border-secondary rounded px-2 py-1 mb-4">Sandbox: any password works; new emails get an empty account.</p>}

              <form onSubmit={submit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="email" className="block mb-1">
                    Email
                  </label>
                  <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full" autoFocus />
                </div>
                {mode !== "forgot" && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="password">Password</label>
                      {mode === "signin" && (
                        <button type="button" onClick={() => switchMode("forgot")} className="text-xs text-primary hover:underline">
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPw ? "text" : "password"}
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pr-11"
                      />
                      <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-dark">
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {mode === "signup" && <p className="text-xs text-gray-dark mt-1">At least 8 characters.</p>}
                  </div>
                )}
                {error && (
                  <p role="alert" className="text-sm text-danger">
                    {error}
                  </p>
                )}
                <button type="submit" className="btn w-full" disabled={loading}>
                  {loading ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
                </button>
                {mode === "forgot" && (
                  <button type="button" onClick={() => switchMode("signin")} className="w-full text-sm text-gray-dark hover:text-black">
                    Back to sign in
                  </button>
                )}
                {mode === "signup" && (
                  <p className="text-xs text-gray-dark text-center">
                    By creating an account you agree to the{" "}
                    <Link to="/terms" className="underline">
                      Terms
                    </Link>{" "}
                    and{" "}
                    <Link to="/privacy" className="underline">
                      Privacy Policy
                    </Link>
                    .
                  </p>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthForm;

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { supabase } from "../utils/supabaseClient";
import { useWorkout } from "../context/WorkoutContext";
import { usePageMeta } from "../lib/seo";

/** Landing page for the password-reset email link (Supabase signs the user in first). */
const ResetPasswordPage = () => {
  usePageMeta({ title: "Reset password", noindex: true });
  const navigate = useNavigate();
  const { authUser, authChecked } = useWorkout();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) return setError(error.message);
    toast.success("Password updated");
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: "var(--page-bg)", backgroundImage: "var(--page-glow)" }}>
      <form onSubmit={submit} className="card glow p-6 sm:p-8 w-full max-w-md space-y-4">
        <h3>Choose a new password</h3>
        {authChecked && !authUser ? (
          <p className="text-sm text-danger">This reset link has expired. Request a new one from the sign-in page.</p>
        ) : (
          <>
            <div>
              <label htmlFor="new-password" className="block mb-1">
                New password
              </label>
              <input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full" autoFocus />
            </div>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <button className="btn w-full" disabled={loading}>
              {loading ? "Saving…" : "Save password"}
            </button>
          </>
        )}
      </form>
    </div>
  );
};

export default ResetPasswordPage;

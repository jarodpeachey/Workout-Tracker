import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Pencil, Trash2, Plus, Copy, Download, LogOut, CreditCard, ShieldAlert, Sparkles } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { supabase, IS_SANDBOX } from "../utils/supabaseClient";
import { resetSandbox } from "../sandbox/fakeSupabase";
import { BUILT_IN_FORMATS, summarizeFormat, BASES, getExerciseFormatId } from "../lib/formats";
import { UNIT_PRESETS, unitLabel } from "../lib/settings";
import { BIG3, findBig3Exercise } from "../lib/stats";
import { BILLING_ENABLED, PRICE_LABEL } from "../lib/billing";
import { startCheckout, openBillingPortal, deleteAccount } from "../lib/billingApi";
import FormatBuilder from "../components/FormatBuilder";
import DatabaseNotice from "../components/DatabaseNotice";
import OneRMTestSettings from "../components/OneRMTestSettings";
import { THEMES, getThemePref, applyTheme } from "../lib/theme";
import { restSecondsFromSettings } from "../lib/rest";
import Sheet from "../components/Sheet";

const Section = ({ id, title, description, children }) => (
  <section id={id} className="card scroll-mt-24" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="mb-1">
      {title}
    </h3>
    {description && <p className="text-sm text-gray-dark mb-4">{description}</p>}
    {children}
  </section>
);

export const FormatsSection = () => {
  const { customFormats, exercises, workouts, deleteFormat, schemaStatus } = useWorkout();
  const [editing, setEditing] = useState(null); // null | "new" | format
  const [deleting, setDeleting] = useState(null);
  const [replacement, setReplacement] = useState("tensets");

  const usageOf = (id) => {
    const sid = String(id);
    const ex = exercises.filter((e) => String(getExerciseFormatId(e)) === sid).length;
    const wk = workouts.filter((w) => Object.values(w.format_overrides || {}).map(String).includes(sid)).length;
    return { ex, wk };
  };

  return (
    <Section id="formats" title="Workout formats" description="A format decides how an exercise's sets are built. Standard formats are available to everyone; make your own for anything else.">
      {editing && (
        <FormatBuilder
          open
          onClose={() => setEditing(null)}
          format={editing === "new" || editing.template ? null : editing}
          template={editing.template ? editing : null}
          key={editing.id || "new"}
        />
      )}
      <Sheet open={!!deleting} onClose={() => setDeleting(null)} title={deleting ? `Delete ${deleting.name}?` : ""}>
        {deleting && (
          <div className="space-y-4">
            {(() => {
              const u = usageOf(deleting.id);
              return u.ex || u.wk ? (
                <>
                  <p className="text-gray-dark">
                    Used by {u.ex} exercise{u.ex === 1 ? "" : "s"}
                    {u.wk ? ` and ${u.wk} workout override${u.wk === 1 ? "" : "s"}` : ""}. Exercises will switch to:
                  </p>
                  <select value={replacement} onChange={(e) => setReplacement(e.target.value)} className="w-full" aria-label="Replacement format">
                    {BUILT_IN_FORMATS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                    {customFormats
                      .filter((f) => f.id !== deleting.id)
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                  <p className="text-xs text-gray-dark">Workout overrides using it go back to each exercise's own format.</p>
                </>
              ) : (
                <p className="text-gray-dark">Nothing uses this format.</p>
              );
            })()}
            <button
              className="btn w-full"
              style={{ background: "linear-gradient(135deg, #a63d40 0%, #d94449 100%)" }}
              onClick={async () => {
                await deleteFormat(deleting.id, replacement);
                setDeleting(null);
              }}
            >
              Delete format
            </button>
          </div>
        )}
      </Sheet>

      {!schemaStatus.formats && (
        <p className="text-sm bg-secondary/10 border border-secondary rounded-md px-3 py-2 mb-4">
          Custom formats need the latest database update (supabase/migrations/001). Your existing custom squat and bench formats still work.
        </p>
      )}

      <h5 className="text-xs uppercase tracking-wider text-gray-dark mb-2">My formats</h5>
      {customFormats.length === 0 ? (
        <p className="text-sm text-gray-dark mb-3">None yet.</p>
      ) : (
        <ul className="divide-y divide-gray-light mb-3">
          {customFormats.map((f) => {
            const u = usageOf(f.id);
            return (
              <li key={f.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{f.name}</p>
                  <p className="text-xs text-gray-dark">
                    Based on {BASES[f.basis]?.short} · {summarizeFormat(f)}
                  </p>
                  <p className="text-xs text-gray-dark">
                    {u.ex} exercise{u.ex === 1 ? "" : "s"}
                    {u.wk ? ` · ${u.wk} workout override${u.wk === 1 ? "" : "s"}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0">
                  <button aria-label={`Edit ${f.name}`} onClick={() => setEditing(f)} className="p-2 hover:bg-gray-light rounded-md">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button aria-label={`Delete ${f.name}`} onClick={() => setDeleting(f)} className="p-2 hover:bg-gray-light rounded-md text-danger">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button className="btn btn-sm flex items-center gap-2" onClick={() => setEditing("new")} disabled={!schemaStatus.formats}>
        <Plus className="w-4 h-4" /> New format
      </button>

      <h5 className="text-xs uppercase tracking-wider text-gray-dark mt-6 mb-2">Standard formats</h5>
      <ul className="divide-y divide-gray-light">
        {BUILT_IN_FORMATS.map((f) => (
          <li key={f.id} className="py-3 flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{f.name}</p>
              <p className="text-xs text-gray-dark">{f.description}</p>
              <p className="text-xs text-gray-dark">{summarizeFormat(f)}</p>
            </div>
            {f.basis !== "none" && schemaStatus.formats && (
              <button
                aria-label={`Customize ${f.name}`}
                title="Copy and customize"
                onClick={() => setEditing({ ...f, template: true })}
                className="p-2 hover:bg-gray-light rounded-md shrink-0"
              >
                <Copy className="w-4 h-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
};

const SettingsPage = () => {
  const { authUser, settings, updateSettings, exercises, workouts, schedule, customFormats, liftHistory, access, logout, refreshSubscription } = useWorkout();
  const location = useLocation();
  const [params] = useSearchParams();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [prefs, setPrefs] = useState(settings);
  const [theme, setTheme] = useState(getThemePref());
  useEffect(() => setPrefs(settings), [settings]);

  useEffect(() => {
    const result = params.get("billing");
    if (result === "success") {
      toast.success("You're subscribed — thank you!");
      refreshSubscription();
    } else if (result === "canceled") toast("Checkout canceled");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = location.pathname.endsWith("/formats") ? "formats" : location.hash.slice(1);
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 50);
  }, [location]);

  const big3Ids = useMemo(() => Object.fromEntries(BIG3.map((l) => [l.key, findBig3Exercise(l.key, exercises, settings)?.id || ""])), [exercises, settings]);

  const savePrefs = () =>
    updateSettings({
      units: prefs.units,
      rounding: Number(prefs.rounding) || UNIT_PRESETS[prefs.units].rounding,
      goalTotal: Number(prefs.goalTotal) || UNIT_PRESETS[prefs.units].goalTotal,
      ...Object.fromEntries(
        Object.entries(restSecondsFromSettings(prefs)).map(([tier, s]) => [`rest${tier[0].toUpperCase()}${tier.slice(1)}Seconds`, Math.max(15, s)])
      ),
      restTimerAuto: !!prefs.restTimerAuto,
      restSound: prefs.restSound !== false,
      barWeight: Number(prefs.barWeight) || UNIT_PRESETS[prefs.units].barWeight,
    });

  const changePassword = async () => {
    if (password.length < 8) return toast.error("Use at least 8 characters");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Password updated");
      setPassword("");
    }
  };

  const exportData = () => {
    const blob = new Blob(
      [JSON.stringify({ exported_at: new Date().toISOString(), email: authUser?.email, settings, exercises, workouts, formats: customFormats, schedule: Object.values(schedule), lift_history: liftHistory }, null, 2)],
      { type: "application/json" }
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `project1000-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const runBilling = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await deleteAccount();
      toast.success("Account deleted");
      await logout();
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(false);
  };

  return (
    <div className="max-w-3xl mx-auto p-4 pt-6 space-y-5">
      <h2>Settings</h2>
      <DatabaseNotice />

      <Section id="billing" title="Subscription">
        {!BILLING_ENABLED ? (
          <p className="text-sm text-gray-dark">Billing isn't switched on yet — everything is unlocked.</p>
        ) : (
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="font-semibold">{access.label}</p>
              <p className="text-sm text-gray-dark">Project 1,000 Pro · {PRICE_LABEL}</p>
            </div>
            {access.status === "lifetime" ? null : ["active", "past_due"].includes(access.status) ? (
              <button className="btn btn-secondary btn-sm flex items-center gap-2" disabled={busy} onClick={() => runBilling(openBillingPortal)}>
                <CreditCard className="w-4 h-4" /> Manage billing
              </button>
            ) : (
              <button className="btn btn-sm flex items-center gap-2" disabled={busy} onClick={() => runBilling(startCheckout)}>
                <CreditCard className="w-4 h-4" /> Subscribe
              </button>
            )}
          </div>
        )}
      </Section>

      <Section id="training" title="Training preferences">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="units" className="block mb-1">
              Units
            </label>
            <select
              id="units"
              value={prefs.units}
              onChange={(e) => {
                const p = UNIT_PRESETS[e.target.value];
                setPrefs({ ...prefs, units: p.units, rounding: p.rounding, goalTotal: p.goalTotal, barWeight: p.barWeight });
              }}
              className="w-full"
            >
              <option value="lb">Pounds (lbs)</option>
              <option value="kg">Kilograms (kg)</option>
            </select>
            <p className="text-xs text-gray-dark mt-1">Changes labels and rounding. Saved weights aren't converted.</p>
          </div>
          <div>
            <label htmlFor="rounding" className="block mb-1">
              Round weights to nearest ({unitLabel(prefs)})
            </label>
            <select id="rounding" value={prefs.rounding} onChange={(e) => setPrefs({ ...prefs, rounding: Number(e.target.value) })} className="w-full">
              {[1, 1.25, 2.5, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="goal" className="block mb-1">
              Big 3 goal ({unitLabel(prefs)})
            </label>
            <input id="goal" type="number" value={prefs.goalTotal} onChange={(e) => setPrefs({ ...prefs, goalTotal: e.target.value })} className="w-full" />
          </div>
          <div>
            <label htmlFor="bar" className="block mb-1">
              Barbell weight ({unitLabel(prefs)})
            </label>
            <input id="bar" type="number" value={prefs.barWeight} onChange={(e) => setPrefs({ ...prefs, barWeight: e.target.value })} className="w-full" />
          </div>
        </div>
        <button className="btn btn-sm mt-4" onClick={savePrefs}>
          Save preferences
        </button>
      </Section>

      <Section
        id="timers"
        title="Rest timers"
        description="Warm-up sets always use the warm-up rest. Each exercise picks light, medium or heavy for its working sets (Exercises page), and any 1–3 rep set at 85%+ automatically gets heavy rest."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            ["restWarmupSeconds", "Warm-up", "After every warm-up set"],
            ["restLightSeconds", "Light", "Accessories & isolation — curls, raises, cable work"],
            ["restMediumSeconds", "Medium", "Compound lifts — bench, presses, rows, pull-ups"],
            ["restHeavySeconds", "Heavy", "CNS-taxing lifts — heavy squats & deadlifts, 1–3 rep sets"],
          ].map(([key, label, help]) => (
            <div key={key}>
              <label htmlFor={key} className="block mb-1">
                {label} rest
              </label>
              <p className="text-xs text-gray-dark mb-1">{help}</p>
              <select id={key} value={restSecondsFromSettings(prefs)[key.replace(/^rest|Seconds$/g, "").toLowerCase()]} onChange={(e) => setPrefs({ ...prefs, [key]: Number(e.target.value) })} className="w-full">
                {[15, 30, 45, 60, 75, 90, 120, 150, 180, 210, 240, 300, 360, 420, 480, 600].map((s) => (
                  <option key={s} value={s}>
                    {s < 60 ? `${s} sec` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <label className="flex items-center gap-3 cursor-pointer sm:col-span-2">
            <input type="checkbox" checked={!!prefs.restTimerAuto} onChange={(e) => setPrefs({ ...prefs, restTimerAuto: e.target.checked })} className="w-5 h-5" />
            Start the rest timer automatically when I check off a set
          </label>
          <label className="flex items-center gap-3 cursor-pointer sm:col-span-2">
            <input type="checkbox" checked={prefs.restSound !== false} onChange={(e) => setPrefs({ ...prefs, restSound: e.target.checked })} className="w-5 h-5" />
            Play a sound (and vibrate) for the last 3 seconds and when rest is over
          </label>
        </div>
        <button className="btn btn-sm mt-4" onClick={savePrefs}>
          Save timers
        </button>
      </Section>

      <OneRMTestSettings />

      <Section id="appearance" title="Appearance">
        <div className="grid grid-cols-3 gap-2 max-w-md" role="radiogroup" aria-label="Theme">
          {THEMES.map(([value, label]) => (
            <button
              key={value}
              role="radio"
              aria-checked={theme === value}
              onClick={() => {
                setTheme(value);
                applyTheme(value);
              }}
              className={`rounded-md border px-3 py-2 text-sm ${theme === value ? "border-primary bg-primary/10 font-semibold" : "border-gray hover:bg-gray-light"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-dark mt-2">Saved on this device.</p>
      </Section>

      <Section id="big3" title="Big 3 lifts" description="Which exercises count toward your total. We guess from the names; change them here.">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {BIG3.map((lift) => (
            <div key={lift.key}>
              <label htmlFor={`big3-${lift.key}`} className="block mb-1">
                {lift.fullName}
              </label>
              <select
                id={`big3-${lift.key}`}
                value={big3Ids[lift.key]}
                onChange={(e) => updateSettings({ big3: { ...settings.big3, [lift.key]: e.target.value || null } })}
                className="w-full"
              >
                <option value="">— Not tracked —</option>
                {exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
              </select>
            </div>
          ))}
        </div>
      </Section>

      <FormatsSection />

      <Section id="account" title="Account">
        <p className="text-sm mb-4">
          Signed in as <strong>{authUser?.email}</strong>
        </p>
        <div className="flex items-end gap-2 max-w-md">
          <div className="flex-1">
            <label htmlFor="newpw" className="block mb-1">
              New password
            </label>
            <input id="newpw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full" />
          </div>
          <button className="btn btn-sm btn-secondary mb-0.5" onClick={changePassword} disabled={busy || !password}>
            Update
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mt-5">
          <button className="btn btn-sm btn-secondary flex items-center gap-2" onClick={exportData}>
            <Download className="w-4 h-4" /> Export my data
          </button>
          <Link to="/?tour=1" className="btn btn-sm btn-secondary flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> Replay getting-started guide
          </Link>
          <button className="btn btn-sm btn-secondary flex items-center gap-2" onClick={logout}>
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </Section>

      {IS_SANDBOX && (
        <Section id="sandbox" title="Sandbox" description="You're running against a local copy of the data. Nothing here touches Supabase.">
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => {
              resetSandbox();
              window.location.assign("/");
            }}
          >
            Reset sandbox to seed data
          </button>
        </Section>
      )}

      <Section id="danger" title="Delete account">
        <p className="text-sm text-gray-dark mb-3 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-danger shrink-0 mt-0.5" /> Permanently deletes your account, history and subscription. This can't be undone.
        </p>
        <div className="flex items-end gap-2 max-w-md">
          <div className="flex-1">
            <label htmlFor="confirm-delete" className="block mb-1">
              Type DELETE to confirm
            </label>
            <input id="confirm-delete" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} className="w-full" />
          </div>
          <button
            className="btn btn-sm mb-0.5"
            style={{ background: "linear-gradient(135deg, #a63d40 0%, #d94449 100%)" }}
            disabled={confirmDelete !== "DELETE" || busy}
            onClick={doDelete}
          >
            Delete
          </button>
        </div>
      </Section>

      <p className="text-xs text-gray-dark text-center pb-4">
        <Link to="/privacy" className="hover:underline">
          Privacy
        </Link>{" "}
        ·{" "}
        <Link to="/terms" className="hover:underline">
          Terms
        </Link>
      </p>
    </div>
  );
};

export default SettingsPage;

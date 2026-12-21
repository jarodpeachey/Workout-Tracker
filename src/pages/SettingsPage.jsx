import React, { useEffect, useMemo, useRef, useState } from "react";
import { deloadPercent, DELOAD_OPTIONS, DEFAULT_DELOAD_PCT } from "../lib/formats";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Pencil, Trash2, Plus, Copy, Download, LogOut, CreditCard, ShieldAlert, Sparkles, Search, X, Dumbbell, Timer, Palette, UserRound, Check, FlaskConical, UserPlus, RotateCcw } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import InfoPopover from "../components/InfoPopover";
import { supabase, IS_SANDBOX } from "../utils/supabaseClient";
import { resetSandbox } from "../sandbox/fakeSupabase";
import { BUILT_IN_FORMATS, summarizeFormat, getExerciseFormatId, getVariationIds, canonicalFormatId } from "../lib/formats";
import { UNIT_PRESETS, unitLabel } from "../lib/settings";
import { BIG3, findBig3Exercise } from "../lib/stats";
import { BILLING_ENABLED, PRICE_LABEL } from "../lib/billing";
import { startCheckout, openBillingPortal, deleteAccount } from "../lib/billingApi";
import FormatBuilder from "../components/FormatBuilder";
import DatabaseNotice from "../components/DatabaseNotice";
import OneRMTestSettings from "../components/OneRMTestSettings";
import { THEMES, getThemePref, applyTheme, DESIGNS, getDesignPref, applyDesign, accentPresets, getAccentColor, applyAccentColor, modernStops, getRoundedPref, applyRounded } from "../lib/theme";
import { restSecondsFromSettings } from "../lib/rest";
import Sheet from "../components/Sheet";
import Glide from "../components/motion/Glide";
import Section, { SettingsSearchContext } from "../components/SettingsSection";
import { LOOK_EVENT } from "../components/SandboxSwitches";
import { useIsAppAdmin } from "../theme/appTheme";
import useStuck from "../lib/useStuck";
import useMedia from "../lib/useMedia";


/** App admins only: the Theme studio (corners, type, spacing, shadows for everyone). */
const ThemeStudioLink = () => {
  const { authUser } = useWorkout();
  const admin = useIsAppAdmin(authUser?.id);
  if (!admin) return null;
  return (
    <Section id="theme-studio" title="Theme studio" keywords="admin theme borders font sizes shadows radius spacing design">
      <p className="text-sm text-gray-dark">Corners, borders, text sizes, spacing and shadows for the whole app. Only admins see this.</p>
      <Link to="/admin/theme" className="btn btn-secondary inline-block mt-3">
        Open Theme studio
      </Link>
    </Section>
  );
};

// Settings tabs: [id, label, icon, section ids inside it (for #hash deep links)]
export const SETTINGS_TABS = [
  ["training", "Training", Dumbbell, ["training", "big3", "onerm", "history"]],
  ["workouts", "Workouts & timers", Timer, ["timers", "formats"]],
  ["display", "Display & appearance", Palette, ["appearance", "design", "accent-color", "theme-studio"]],
  ["account", "Account & billing", UserRound, ["account", "billing", "danger"]],
  // Only on the local sandbox server, and for app admins (app_admins) on the live site
  ["sandbox", "Sandbox", FlaskConical, ["sandbox", "rounded"]],
];

// Sandbox only: sign out and make a brand-new, empty account, so the setup guide runs from the start
const newTestAccount = async () => {
  await supabase.auth.signOut();
  await supabase.auth.signUp({ email: `tester-${Date.now()}@example.com`, password: "sandbox" });
  try {
    localStorage.removeItem("p1k-tour");
  } catch {
    /* storage unavailable */
  }
  window.location.assign("/");
};
const tabsFor = (sandbox) => SETTINGS_TABS.filter(([id]) => id !== "sandbox" || sandbox);

// One tab's sections. While searching, every tab shows and each section filters itself.
const SettingsTab = ({ id, active, searching, children }) => (
  <div role="tabpanel" id={`settings-panel-${id}`} aria-labelledby={`settings-tab-${id}`} hidden={!searching && !active} className="fade-swap space-y-3">
    {children}
  </div>
);

// Small picture of each design for its picker card
const DESIGN_SWATCH = {
  glow: { background: "linear-gradient(135deg, #3b82f6 0%, #06b6d4 55%, #10b981 100%)" },
  retro: { background: "linear-gradient(90deg, #121211 0 62%, #1d1d1c 62% 100%)", border: "1px solid rgb(255 255 255 / 0.07)" },
};

/** One accent color per design. Modern builds its gradient, glow and logo from it; Retro uses it flat. */
const AccentSection = ({ design }) => {
  const [accent, setAccent] = useState(() => getAccentColor(design));
  useEffect(() => setAccent(getAccentColor(design)), [design]);
  const pick = (hex) => {
    setAccent(hex);
    applyAccentColor(design, hex);
  };
  const modern = design !== "retro";
  // What a swatch looks like: Modern shows the gradient the color makes
  const look = (hex) => {
    if (!hex) return modern ? "linear-gradient(135deg, #3b82f6 0%, #06b6d4 55%, #10b981 100%)" : "linear-gradient(135deg, #f3f1ec 0 50%, #1d1d1c 50% 100%)";
    if (!modern) return hex;
    const [a1, a2, a3] = modernStops(hex).map((c) => `rgb(${c.map(Math.round).join(" ")})`);
    return `linear-gradient(135deg, ${a1} 0%, ${a2} 55%, ${a3} 100%)`;
  };
  const ring = "ring-2 ring-offset-2 ring-offset-white ring-black/60 border-transparent";
  const swatch = (hex, name) => {
    const on = accent === hex;
    return (
      <button key={name} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={() => pick(hex)} className={`relative w-9 h-9 rounded-btn border grid place-items-center ${on ? ring : "border-gray"}`} style={{ background: look(hex) }}>
        {on && <Check className="w-4 h-4" style={{ color: "#fff", filter: "drop-shadow(0 0 2px rgb(0 0 0 / .6))" }} aria-hidden />}
      </button>
    );
  };
  return (
    <Section
      id="accent-color"
      title="Accent color"
      keywords="accent primary color colour theme palette logo buttons glow gradient picker"
      description={modern ? "Colors buttons, highlights, the glow and the logo; the gradient is made from it. Saved on this device." : "Accent color for Retro. Saved on this device."}
    >
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Accent color">
        {accentPresets(design).map(([hex, name]) => swatch(hex, name))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3" aria-hidden>
        <span className="btn btn-sm pointer-events-none">Preview</span>
        <span className="text-gradient font-display text-3xl leading-none">1,000</span>
        <span className="h-2 w-28 rounded-full overflow-hidden bg-gray-light"><span className="block h-full w-2/3" style={{ background: "var(--brand-gradient)" }} /></span>
      </div>
    </Section>
  );
};

/** Re-read a look setting when the sandbox header switches change it (SandboxSwitches). */
const useLookChange = (fn) => {
  useEffect(() => {
    window.addEventListener(LOOK_EVENT, fn);
    return () => window.removeEventListener(LOOK_EVENT, fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};

/** Modern (default, id "glow") or Retro, each with its own accent color. */
const DesignSection = () => {
  const [design, setDesign] = useState(getDesignPref());
  useLookChange(() => setDesign(getDesignPref()));
  return (
    <>
      <Section id="design" title="Design" keywords="design style theme retro glow look font square mono" description="The app's overall look. Saved on this device.">
        <div className="grid grid-cols-2 gap-2 max-w-md" role="radiogroup" aria-label="Design">
          {DESIGNS.map(([id, label, help]) => {
            const on = design === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                data-design-option={id}
                onClick={() => {
                  setDesign(id);
                  applyDesign(id);
                }}
                className={`relative rounded-btn border p-2 text-left transition ${on ? "border-primary bg-primary/10" : "border-gray hover:bg-gray-light"}`}
              >
                <span className="relative block h-12 rounded-md overflow-hidden" style={DESIGN_SWATCH[id]} aria-hidden>
                  {id === "retro" && (
                    <>
                      <span className="absolute left-2 top-2 w-1.5 h-1.5 rounded-full" style={{ background: "#ef4444" }} />
                      <span className="absolute left-2 bottom-2 font-mono text-[11px]" style={{ color: "#f1ebdd" }}>
                        1,000
                      </span>
                    </>
                  )}
                </span>
                <span className="flex items-center justify-between mt-2 text-sm">
                  <span className={on ? "font-semibold" : ""}>{label}</span>
                  {on && <Check className="w-4 h-4 text-primary" aria-hidden />}
                </span>
                <span className="block text-xs text-gray-dark mt-0.5">{help}</span>
              </button>
            );
          })}
        </div>
      </Section>
      <AccentSection design={design} />
    </>
  );
};

/** Try fully rounded buttons, pills and tabs. Only on a local dev server; saved on this device. */
const RoundedSection = ({ collapsible = true }) => {
  const [on, setOn] = useState(getRoundedPref());
  return (
    <Section id="rounded" collapsible={collapsible} title="Rounded controls" keywords="rounded round pill buttons tabs corners shape" description="On by default in Modern; Retro stays square. Saved on this device.">
      <label className="flex items-center justify-between gap-4 max-w-md cursor-pointer">
        <span>
          <span className="block">Rounded buttons, pills and tabs</span>
          <span className="block text-xs text-gray-dark">Fully round ends instead of the design's corners.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => {
            setOn(e.target.checked);
            applyRounded(e.target.checked);
          }}
          className="switch shrink-0"
          aria-label="Rounded buttons, pills and tabs"
        />
      </label>
    </Section>
  );
};


export const FormatsSection = () => {
  const { customFormats, exercises, workouts, deleteFormat, schemaStatus } = useWorkout();
  const [editing, setEditing] = useState(null); // null | "new" | format
  const [deleting, setDeleting] = useState(null);
  const [replacement, setReplacement] = useState("tensets");

  const usageOf = (id) => {
    const sid = String(id);
    const ex = exercises.filter((e) => canonicalFormatId(getExerciseFormatId(e), customFormats) === sid).length;
    const vr = exercises.filter((e) => getVariationIds(e, workouts, customFormats).includes(sid)).length;
    const wk = workouts.filter((w) => Object.values(w.format_overrides || {}).map((v) => canonicalFormatId(v, customFormats)).includes(sid)).length;
    return { ex, vr, wk };
  };

  return (
    <Section id="formats" title="Workout formats" keywords="format formats sets reps percentages % warm-ups custom template builder" description="How an exercise's sets are built. Make your own for anything else.">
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
              className="btn btn-danger w-full"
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

      <h5 className="subheading mb-2">My formats</h5>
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
                  <UsedBy n={u.ex} />
                </div>
                <div className="flex shrink-0">
                  <button aria-label={`Edit ${f.name}`} onClick={() => setEditing(f)} className="p-2 hover:bg-gray-light rounded-btn">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button aria-label={`Delete ${f.name}`} onClick={() => setDeleting(f)} className="p-2 hover:bg-gray-light rounded-btn text-danger">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button className="btn btn-sm flex items-center" onClick={() => setEditing("new")} disabled={!schemaStatus.formats}>
        <Plus className="w-4 h-4" /> New format
      </button>

      <h5 className="subheading mt-6 mb-2">Standard formats</h5>
      <ul className="divide-y divide-gray-light">
        {BUILT_IN_FORMATS.map((f) => (
          <li key={f.id} className="relative py-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-semibold flex items-center gap-2">
                {f.name}
                <InfoPopover label={`About ${f.name}`}>
                  <p className="font-semibold">{f.name}</p>
                  {f.description && <p className="text-gray-dark mt-0.5">{f.description}</p>}
                  <ol className="mt-2 space-y-0.5 tabular-nums">
                    {summarizeFormat(f)
                      .split(" · ")
                      .map((line, i) => (
                        <li key={i}>
                          <span className="text-gray-dark">{i + 1}:</span> {line}
                        </li>
                      ))}
                  </ol>
                </InfoPopover>
              </div>
              <UsedBy n={usageOf(f.id).ex} />
            </div>
            {f.basis !== "none" && schemaStatus.formats && (
              <button
                aria-label={`Customize ${f.name}`}
                title="Copy and customize"
                onClick={() => setEditing({ ...f, template: true })}
                className="p-2 hover:bg-gray-light rounded-btn shrink-0"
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

// "Used by 3 exercises" under a format's name
const UsedBy = ({ n }) => (
  <p className="text-xs text-gray-dark">
    {n ? `Used by ${n} exercise${n === 1 ? "" : "s"}` : "Not used yet"}
  </p>
);

const SettingsPage = () => {
  const { authUser, settings, updateSettings, exercises, workouts, schedule, customFormats, liftHistory, access, logout, refreshSubscription } = useWorkout();
  const location = useLocation();
  // Settings search: each section reports whether it matches
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState({});
  const search = useMemo(
    () => ({
      query: query.trim(),
      report: (id, m) => setMatches((prev) => (prev[id] === m ? prev : { ...prev, [id]: m })),
    }),
    [query]
  );
  const noResults = !!search.query && Object.values(matches).length > 0 && Object.values(matches).every((m) => !m);
  const [params, setParams] = useSearchParams();
  const sectionFromUrl = location.pathname.endsWith("/formats") ? "formats" : location.hash.slice(1);
  // The Sandbox tab: the local sandbox server, or an app admin on the live site
  const admin = useIsAppAdmin(authUser?.id);
  const showSandbox = IS_SANDBOX || !!admin;
  const tabList = tabsFor(showSandbox);
  const TAB_IDS = tabList.map(([id]) => id);
  const tabOfSection = (sectionId) => tabList.find(([, , , ids]) => ids.includes(sectionId))?.[0];
  const tab = TAB_IDS.includes(params.get("tab")) ? params.get("tab") : tabOfSection(sectionFromUrl) || "training";
  const selectTab = (id) => {
    setQuery("");
    const next = new URLSearchParams(params);
    next.set("tab", id);
    setParams(next, { replace: true });
  };
  // The search bar and (on phones) the tab bar stick under the header as one solid,
  // full-width bar; they only get their background once stuck (.sticky-bar)
  // Phones: the search and the tabs stick as one bar. Wider: the tabs are a sidebar
  const [barRef, barStuck] = useStuck();
  const wide = useMedia("(min-width: 768px)");
  const onTabKey = (e) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const id = TAB_IDS[(TAB_IDS.indexOf(tab) + dir + TAB_IDS.length) % TAB_IDS.length];
    selectTab(id);
    document.getElementById(`settings-tab-${id}`)?.focus();
  };
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [prefs, setPrefs] = useState(settings);
  const [theme, setTheme] = useState(getThemePref());
  useLookChange(() => setTheme(getThemePref()));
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
      deloadPct: deloadPercent(prefs.deloadPct),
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

  const tabs = (
    <Glide
      as="nav"
      role="tablist"
      aria-label="Settings sections"
      aria-orientation={wide ? "vertical" : "horizontal"}
      onKeyDown={onTabKey}
      className={
        wide
          ? "sticky top-[calc(8.25rem+env(safe-area-inset-top))] retro:lg:top-[4.5rem] z-20 flex flex-col gap-1.5"
          : // inside the sticky bar, under the search. The row scrolls sideways, which clips
            // whatever spills out of it: room below for the whole glow (it reaches 20px down),
            // then pulled back up so the bar stays the same height
            "glide-flat -mx-4 px-4 pt-2 pb-5 -mb-2 flex gap-1.5 overflow-x-auto no-scrollbar"
      }
    >
      {tabList.map(([id, label, Icon]) => {
    const on = tab === id && !search.query;
    return (
      <button
        key={id}
        id={`settings-tab-${id}`}
        role="tab"
        type="button"
        aria-selected={on}
        aria-controls={`settings-panel-${id}`}
        tabIndex={tab === id ? 0 : -1}
        onClick={() => selectTab(id)}
        className={`shrink-0 flex items-center gap-2 rounded-btn px-3 py-2 text-sm whitespace-nowrap text-left border transition ${
          on ? "chip-active font-semibold" : "border-transparent text-gray-dark hover:text-black hover:bg-gray-light"
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" aria-hidden />
        {label}
      </button>
    );
      })}
    </Glide>
  );

  return (
    <div className="max-w-5xl mx-auto p-4 pt-6 space-y-4">
      <h2>Settings</h2>
      <div ref={barRef} data-stuck={barStuck || undefined} className={`sticky-bar sticky top-[calc(3.75rem+env(safe-area-inset-top))] retro:lg:top-0 z-30 -mx-4 px-4 ${wide ? "py-2" : "pt-2"}`}>
        <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark pointer-events-none" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          placeholder="Search settings — e.g. deload, dark mode, rest"
          aria-label="Search settings"
          className="w-full pl-9 pr-9"
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-btn hover:bg-gray-light text-gray-dark">
            <X className="w-4 h-4" />
          </button>
        )}
        </div>
        {!wide && tabs}
      </div>
      {noResults && (
        <p className="card text-sm text-center text-gray-dark" role="status">
          No settings match “{search.query}”.
        </p>
      )}
      <div className="md:grid md:grid-cols-[13.5rem_minmax(0,1fr)] md:gap-6 md:items-start">
        {/* Sidebar from md up; on phones the tabs are in the sticky bar above */}
        {wide && tabs}

        <div className="min-w-0 space-y-5">
      {search.query && !noResults && <p className="text-xs text-gray-dark">Showing matches from every tab.</p>}
      <DatabaseNotice />
      <SettingsSearchContext.Provider value={search}>

        <SettingsTab id="training" active={tab === "training"} searching={!!search.query}>
          <Section id="training" title="Training preferences" keywords="units kg lbs pounds kilograms rounding plates barbell bar goal 1000 deload lighter preferences">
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
              <div>
                <label htmlFor="deload-pct" className="block mb-1">
                  Deload (% lighter)
                </label>
                <select id="deload-pct" value={deloadPercent(prefs.deloadPct)} onChange={(e) => setPrefs({ ...prefs, deloadPct: Number(e.target.value) })} className="w-full">
                  {DELOAD_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}% lighter{p === DEFAULT_DELOAD_PCT ? " (default)" : ""}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-dark mt-1">Turn deload on for a day from the daily view.</p>
              </div>
            </div>
            <button className="btn btn-sm mt-4" onClick={savePrefs}>
              Save preferences
            </button>
          </Section>

          <Section id="big3" title="Big 3 lifts" keywords="bench squat deadlift total 1000 club" description="Which exercises count toward your total.">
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

          <OneRMTestSettings />

          <Section id="history" title="1RM history" keywords="1rm one rep max history chart progress dates backdate edit" description="Add past maxes or fix an entry.">
            <Link to="/settings/1rm-history" className="btn btn-sm btn-secondary inline-flex items-center">
              Edit 1RM history
            </Link>
          </Section>
        </SettingsTab>
        <SettingsTab id="workouts" active={tab === "workouts"} searching={!!search.query}>
          <Section
            id="timers"
            title="Rest timers"
            keywords="rest timer timers vibrate vibration buzz countdown light heavy break"
            description="Each exercise picks light or heavy."
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                ["restLightSeconds", "Light", "Most lifts: presses, rows, accessories"],
                ["restHeavySeconds", "Heavy", "Heavy squats & deadlifts"],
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
                Vibrate for the last 3 seconds and when rest is over (no sound, so your music keeps playing)
              </label>
            </div>
            <button className="btn btn-sm mt-4" onClick={savePrefs}>
              Save timers
            </button>
          </Section>

          <FormatsSection />
        </SettingsTab>
        <SettingsTab id="display" active={tab === "display"} searching={!!search.query}>
          <Section id="appearance" title="Light or dark" keywords="appearance theme dark mode light mode night display system device">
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
                  className={`rounded-btn border px-3 py-2 text-sm ${theme === value ? "border-primary bg-primary/10 font-semibold" : "border-gray hover:bg-gray-light"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-dark mt-2">Dark is the default. Saved on this device.</p>
          </Section>
          <DesignSection />
          <ThemeStudioLink />
        </SettingsTab>
        <SettingsTab id="account" active={tab === "account"} searching={!!search.query}>
          <Section id="account" title="Account" keywords="email password sign out log out logout export download data">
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
              <button className="btn btn-sm btn-secondary flex items-center" onClick={exportData}>
                <Download className="w-4 h-4" /> Export my data
              </button>
              <Link to="/?tour=1" className="btn btn-sm btn-secondary flex items-center">
                <Sparkles className="w-4 h-4" /> Replay getting-started guide
              </Link>
              <button className="btn btn-sm btn-secondary flex items-center" onClick={logout}>
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            </div>
          </Section>

          <Section id="billing" title="Subscription" keywords="billing payment plan price upgrade lifetime stripe card">
            {!BILLING_ENABLED ? (
              <p className="text-sm text-gray-dark">Billing isn't switched on yet — everything is unlocked.</p>
            ) : (
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <p className="font-semibold">{access.label}</p>
                  <p className="text-sm text-gray-dark">Project 1,000 Pro · {PRICE_LABEL}</p>
                </div>
                {access.status === "lifetime" ? null : ["active", "past_due"].includes(access.status) ? (
                  <button className="btn btn-secondary btn-sm flex items-center" disabled={busy} onClick={() => runBilling(openBillingPortal)}>
                    <CreditCard className="w-4 h-4" /> Manage billing
                  </button>
                ) : (
                  <button className="btn btn-sm flex items-center" disabled={busy} onClick={() => runBilling(startCheckout)}>
                    <CreditCard className="w-4 h-4" /> Subscribe
                  </button>
                )}
              </div>
            )}
          </Section>

          <Section id="danger" title="Delete account" keywords="delete remove close account erase">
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
                className="btn btn-sm btn-danger mb-0.5"
                disabled={confirmDelete !== "DELETE" || busy}
                onClick={doDelete}
              >
                Delete
              </button>
            </div>
          </Section>
        </SettingsTab>
        {showSandbox && (
          <SettingsTab id="sandbox" active={tab === "sandbox"} searching={!!search.query}>
            {/* Test accounts only exist on the sandbox server: on the live site they'd be real sign-ups */}
            {IS_SANDBOX && (
            <Section id="sandbox" collapsible={false} title="Test accounts" keywords="sandbox test new account fake reset seed guide walkthrough" description="This server runs on a copy of your data kept in this browser. Nothing here touches Supabase.">
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-sm flex items-center gap-1.5" onClick={newTestAccount}>
                  <UserPlus className="w-4 h-4" /> New test account
                </button>
                <button
                  className="btn btn-sm btn-secondary flex items-center gap-1.5"
                  onClick={() => {
                    resetSandbox();
                    window.location.assign("/");
                  }}
                >
                  <RotateCcw className="w-4 h-4" /> Reset to my data
                </button>
              </div>
              <p className="text-xs text-gray-dark mt-3">New test account starts empty, with the setup guide. Reset brings back the copy of your account.</p>
            </Section>
            )}
            <RoundedSection collapsible={false} />
          </SettingsTab>
        )}
      </SettingsSearchContext.Provider>
        </div>
      </div>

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

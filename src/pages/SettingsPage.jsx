import React, { useEffect, useMemo, useRef, useState } from "react";
import { deloadPercent, DELOAD_OPTIONS, DEFAULT_DELOAD_PCT } from "../lib/formats";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Pencil, Trash2, Plus, Copy, Download, LogOut, CreditCard, ShieldAlert, Sparkles, Search, X, Dumbbell, Timer, Palette, UserRound, Check } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { supabase, IS_SANDBOX } from "../utils/supabaseClient";
import { resetSandbox } from "../sandbox/fakeSupabase";
import { BUILT_IN_FORMATS, summarizeFormat, BASES, getExerciseFormatId, getVariationIds, canonicalFormatId } from "../lib/formats";
import { UNIT_PRESETS, unitLabel } from "../lib/settings";
import { BIG3, findBig3Exercise } from "../lib/stats";
import { BILLING_ENABLED, PRICE_LABEL } from "../lib/billing";
import { startCheckout, openBillingPortal, deleteAccount } from "../lib/billingApi";
import FormatBuilder from "../components/FormatBuilder";
import DatabaseNotice from "../components/DatabaseNotice";
import OneRMTestSettings from "../components/OneRMTestSettings";
import { THEMES, getThemePref, applyTheme, DESIGNS, getDesignPref, applyDesign, ACCENT_PRESETS, getAccentColor, applyAccentColor, modernStops } from "../lib/theme";
import { restSecondsFromSettings, FULL_REST_POLICIES, DEFAULT_FULL_REST_POLICY } from "../lib/rest";
import { MAX_WARMUPS } from "../lib/formats";
import Sheet from "../components/Sheet";
import WarmupSchemeEditor from "../components/WarmupSchemeEditor";
import Section, { SettingsSearchContext } from "../components/SettingsSection";
import { useIsAppAdmin } from "../theme/appTheme";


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
  ["workouts", "Workouts & timers", Timer, ["timers", "warmups", "formats"]],
  ["display", "Display & appearance", Palette, ["appearance", "design", "accent-color", "theme-studio"]],
  ["account", "Account & billing", UserRound, ["account", "billing", "sandbox", "danger"]],
];
const TAB_IDS = SETTINGS_TABS.map(([id]) => id);
const tabOfSection = (sectionId) => SETTINGS_TABS.find(([, , , ids]) => ids.includes(sectionId))?.[0];

// One tab's sections. While searching, every tab shows and each section filters itself.
const SettingsTab = ({ id, active, searching, children }) => (
  <div role="tabpanel" id={`settings-panel-${id}`} aria-labelledby={`settings-tab-${id}`} hidden={!searching && !active} className="space-y-5">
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
      <button key={name} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={() => pick(hex)} className={`relative w-9 h-9 rounded-md border grid place-items-center ${on ? ring : "border-gray"}`} style={{ background: look(hex) }}>
        {on && <Check className="w-4 h-4" style={{ color: "#fff", filter: "drop-shadow(0 0 2px rgb(0 0 0 / .6))" }} aria-hidden />}
      </button>
    );
  };
  const custom = accent && !ACCENT_PRESETS.some(([h]) => h === accent);
  return (
    <Section
      id="accent-color"
      title="Accent color"
      keywords="accent primary color colour theme palette logo buttons glow gradient picker"
      description={modern ? "Colors buttons, highlights, the glow and the logo; the gradient is made from it. Saved on this device." : "Colors the logo, buttons, tabs and indicators in Retro. Saved on this device."}
    >
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Accent color">
        {swatch(null, modern ? "Default" : "Mono")}
        {ACCENT_PRESETS.map(([hex, name]) => swatch(hex, name))}
        <label className={`relative w-9 h-9 rounded-md border grid place-items-center cursor-pointer overflow-hidden ${custom ? ring : "border-gray"}`} style={{ background: custom ? look(accent) : "conic-gradient(#ef4444, #f59e0b, #22c55e, #14b8a6, #3b82f6, #8b5cf6, #ec4899, #ef4444)" }} title="Pick any color">
          <Plus className="w-4 h-4 text-white" style={{ filter: "drop-shadow(0 0 2px rgb(0 0 0 / .6))" }} aria-hidden />
          <input type="color" aria-label="Custom accent color" value={accent || "#3b82f6"} onChange={(e) => pick(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3" aria-hidden>
        <span className="btn btn-sm pointer-events-none">Preview</span>
        <span className="text-gradient font-display text-3xl leading-none">1,000</span>
        <span className="h-2 w-28 rounded-full overflow-hidden bg-gray-light"><span className="block h-full w-2/3" style={{ background: "var(--brand-gradient)" }} /></span>
      </div>
    </Section>
  );
};

/** Modern (default, id "glow") or Retro, each with its own accent color. */
const DesignSection = () => {
  const [design, setDesign] = useState(getDesignPref());
  return (
    <>
      <Section id="design" title="Design" keywords="design style theme retro glow look font square mono" description="The whole look of the app: colors, fonts, corners and layout. Saved on this device.">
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
                className={`relative rounded-lg border p-2 text-left transition ${on ? "border-primary bg-primary/10" : "border-gray hover:bg-gray-light"}`}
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
    <Section id="formats" title="Workout formats" keywords="format formats sets reps percentages % warm-ups custom template builder" description="A format decides how an exercise's sets are built. Standard formats are available to everyone; make your own for anything else.">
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
              style={{ background: "var(--danger-gradient)" }}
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
                    {u.vr ? ` · a variation on ${u.vr}` : ""}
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
  const tab = TAB_IDS.includes(params.get("tab")) ? params.get("tab") : tabOfSection(sectionFromUrl) || "training";
  const selectTab = (id) => {
    setQuery("");
    const next = new URLSearchParams(params);
    next.set("tab", id);
    setParams(next, { replace: true });
  };
  // Keep the selected tab visible in the sideways-scrolling phone bar
  const navRef = useRef(null);
  // The tab bar only gets a background once it sticks under the header (before that it
  // would show as a box against the page glow)
  const [navStuck, setNavStuck] = useState(false);
  useEffect(() => {
    const check = () => {
      const el = navRef.current;
      if (!el) return;
      const top = parseFloat(getComputedStyle(el).top) || 0;
      setNavStuck(el.getBoundingClientRect().top <= top + 1 && window.scrollY > 0);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);
  useEffect(() => {
    const nav = navRef.current;
    const el = document.getElementById(`settings-tab-${tab}`);
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo?.({ left: el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [tab]);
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

  return (
    <div className="max-w-5xl mx-auto p-4 pt-6 space-y-4">
      <h2>Settings</h2>
      <div className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] retro:lg:top-2 z-30">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark pointer-events-none" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          placeholder="Search settings — e.g. deload, dark mode, rest"
          aria-label="Search settings"
          className="w-full pl-9 pr-9 shadow-md"
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-gray-light text-gray-dark">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {noResults && (
        <p className="card text-sm text-center text-gray-dark" role="status">
          No settings match “{search.query}”.
        </p>
      )}
      <div className="md:grid md:grid-cols-[13.5rem_minmax(0,1fr)] md:gap-6 md:items-start">
        {/* Top bar on phones (scrolls sideways), sidebar from md up. Extra room below the
            tabs so the selected one's glow isn't cut off; see-through so the page glow shows. */}
        <nav
          role="tablist"
          aria-label="Settings sections"
          aria-orientation="vertical"
          ref={navRef}
          onKeyDown={onTabKey}
          className={`sticky top-[calc(6.9rem+env(safe-area-inset-top))] md:top-[calc(7.5rem+env(safe-area-inset-top))] retro:lg:top-[4.5rem] z-20 -mx-4 px-4 md:mx-0 md:px-0 pt-2 pb-5 md:py-0 md:mb-0 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-visible no-scrollbar transition-colors ${navStuck ? "bg-[color-mix(in_srgb,var(--page-bg)_82%,transparent)] backdrop-blur-md" : ""} md:bg-transparent md:backdrop-blur-none`}
        >
          {SETTINGS_TABS.map(([id, label, Icon]) => {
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
                className={`shrink-0 flex items-center gap-2 rounded-lg px-3 py-2 text-sm whitespace-nowrap text-left border transition ${
                  on ? "chip-active font-semibold" : "border-transparent text-gray-dark hover:text-black hover:bg-gray-light"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden />
                {label}
              </button>
            );
          })}
        </nav>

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

          <Section id="big3" title="Big 3 lifts" keywords="bench squat deadlift total 1000 club" description="Which exercises count toward your total. We guess from the names; change them here.">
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

          <Section id="history" title="1RM history" keywords="1rm one rep max history chart progress dates backdate edit" description="Add the days you hit past maxes, or fix an entry, so your Progress charts show real progress.">
            <Link to="/settings/1rm-history" className="btn btn-sm btn-secondary inline-flex items-center gap-1">
              Edit 1RM history
            </Link>
          </Section>
        </SettingsTab>
        <SettingsTab id="workouts" active={tab === "workouts"} searching={!!search.query}>
          <Section
            id="timers"
            title="Rest timers"
            keywords="rest timer timers vibrate vibration buzz countdown warm-up light medium heavy break"
            description="Warm-up sets always use the warm-up rest. Each exercise picks light, medium or heavy for its working sets (Exercises page)."
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                ["restWarmupSeconds", "Warm-up", "After every warm-up set"],
                ["restLightSeconds", "Light", "Accessories & isolation — curls, raises, cable work"],
                ["restMediumSeconds", "Medium", "Compound lifts — bench, presses, rows, pull-ups"],
                ["restHeavySeconds", "Heavy", "CNS-taxing lifts — heavy squats & deadlifts"],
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

          <Section
            id="warmups"
            title="Warm-ups"
            keywords="warm up warmup warm-ups ramp sets default rest full rest last warm-up big 3 scheme percent reps"
            description="Defaults for every exercise. Each exercise can still change these in its Basics and Advanced tabs."
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="default-warmups" className="block mb-1">
                  Warm-up sets
                </label>
                <select
                  id="default-warmups"
                  value={settings.defaultWarmups === null || settings.defaultWarmups === undefined || settings.defaultWarmups === "" ? "" : String(settings.defaultWarmups)}
                  onChange={(e) => updateSettings({ defaultWarmups: e.target.value === "" ? null : Number(e.target.value) })}
                  className="w-full"
                >
                  <option value="">Each format's own number</option>
                  {Array.from({ length: MAX_WARMUPS + 1 }, (_, n) => (
                    <option key={n} value={n}>
                      {n === 0 ? "No warm-ups" : `${n} warm-up${n === 1 ? "" : "s"}`}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-dark mt-1">For exercises that haven't picked their own. 1-3 follow the warm-up scheme below; more adds lighter ramp-up sets.</p>
              </div>
              <div>
                <label htmlFor="full-rest-policy" className="block mb-1">
                  Full rest after the last warm-up
                </label>
                <select
                  id="full-rest-policy"
                  value={settings.fullRestAfterWarmupPolicy || DEFAULT_FULL_REST_POLICY}
                  onChange={(e) => updateSettings({ fullRestAfterWarmupPolicy: e.target.value })}
                  className="w-full"
                >
                  {FULL_REST_POLICIES.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-dark mt-1">Rest the full working rest before your first working set, instead of the short warm-up rest.</p>
              </div>
            </div>
            <div className="mt-5">
              <WarmupSchemeEditor />
            </div>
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
                  className={`rounded-md border px-3 py-2 text-sm ${theme === value ? "border-primary bg-primary/10 font-semibold" : "border-gray hover:bg-gray-light"}`}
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
                className="btn btn-sm mb-0.5"
                style={{ background: "var(--danger-gradient)" }}
                disabled={confirmDelete !== "DELETE" || busy}
                onClick={doDelete}
              >
                Delete
              </button>
            </div>
          </Section>
        </SettingsTab>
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

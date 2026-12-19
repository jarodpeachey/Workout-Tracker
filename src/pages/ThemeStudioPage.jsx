import React, { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, RotateCcw, Check, Dumbbell } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { TOKEN_GROUPS, THEME_TOKENS, TOKENS_BY_KEY, cleanTokens } from "../theme/tokens";
import { applyTokens, getSavedTokens, saveAppTheme, useIsAppAdmin, useSavedTokens } from "../theme/appTheme";

const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** What a token shows when it isn't overridden (some follow another token). */
const effective = (draft, t) => (draft[t.key] !== undefined ? draft[t.key] : t.follows ? effective(draft, TOKENS_BY_KEY[t.follows]) : t.default);

const TokenRow = ({ token: t, draft, saved, onChange }) => {
  const set = draft[t.key] !== undefined;
  const value = effective(draft, t);
  const changed = draft[t.key] !== saved[t.key];
  const id = `token-${t.key}`;
  const suffix = t.unit === "px" ? "px" : t.unit === "×" ? "×" : "";
  return (
    <div className="py-2.5" data-token={t.key}>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="flex-1 min-w-0 text-sm">
          {t.label}
          {changed && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-primary align-middle" title="Not saved yet" aria-label="not saved yet" />}
        </label>
        <span className="text-xs text-gray-dark whitespace-nowrap">
          {set ? "" : t.follows ? `Follows ${TOKENS_BY_KEY[t.follows].label.toLowerCase()} · ` : "Default · "}
        </span>
        <input
          type="number"
          aria-label={`${t.label} value`}
          value={value}
          min={t.min}
          max={t.max}
          step={t.step}
          onChange={(e) => onChange(t.key, e.target.value === "" ? undefined : Number(e.target.value))}
          className="w-[4.5rem] text-right text-sm !py-1 !px-2 tabular-nums"
        />
        <span className="w-5 text-xs text-gray-dark">{suffix}</span>
        <button
          type="button"
          onClick={() => onChange(t.key, undefined)}
          disabled={!set}
          aria-label={`Reset ${t.label}`}
          className="p-1.5 rounded-btn hover:bg-gray-light text-gray-dark disabled:opacity-20"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
      <input
        id={id}
        type="range"
        min={t.min}
        max={t.max}
        step={t.step}
        value={value}
        onChange={(e) => onChange(t.key, Number(e.target.value))}
        className="w-full !p-0 !border-0 !bg-transparent accent-[rgb(var(--c-primary))] mt-1"
      />
    </div>
  );
};

/** A bit of everything, so changes are easy to judge. The whole app updates live too. */
const Preview = () => (
  <div className="space-y-3" aria-label="Preview">
    <div className="card">
      <p className="text-[11px] uppercase tracking-[0.18em] text-gray-dark">Preview</p>
      <h3 className="mt-1">Upper A</h3>
      <p className="text-gray-dark text-sm">Bench Press, Pull-ups, Military Press</p>
      <div className="mt-3 rounded-lg border border-gray divide-y divide-gray-light">
        {[
          ["Bench Press", "UFpwrLifter · 235 lbs"],
          ["Pull-ups", "3 sets · bodyweight"],
        ].map(([name, sub]) => (
          <div key={name} className="flex items-center gap-3 px-3 py-2.5">
            <span className="w-9 h-9 rounded-md bg-gray-light flex items-center justify-center">
              <Dumbbell className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h4>{name}</h4>
              <p className="text-xs text-gray-dark">{sub}</p>
            </div>
          </div>
        ))}
      </div>
      <label className="block mt-3" htmlFor="preview-input">
        Training max
      </label>
      <input id="preview-input" className="w-full mt-1" defaultValue="235" />
      <div className="flex flex-wrap gap-2 mt-4">
        <button type="button" className="btn">
          Start workout
        </button>
        <button type="button" className="btn btn-secondary">
          Edit
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-3">
        <span className="chip-active text-xs rounded-full px-3 py-1">Active chip</span>
        <span className="text-xs rounded-full border border-gray px-3 py-1">Chip</span>
      </div>
    </div>
    <div className="card card-sm text-sm">Small card · {new Date().toLocaleDateString()}</div>
    <h1 className="text-gradient">1,000</h1>
    <h2>Heading 2</h2>
  </div>
);

/**
 * Theme studio (app admins only): tweak corners, borders, type, spacing and
 * shadows for the whole app. Changes preview live everywhere; Save makes them
 * everyone's. Leaving without saving puts the saved theme back.
 */
const ThemeStudioPage = () => {
  const { authUser } = useWorkout();
  const admin = useIsAppAdmin(authUser?.id);
  const saved = useSavedTokens();
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    applyTokens(draft);
  }, [draft]);
  // Leaving the page drops unsaved changes
  useEffect(() => () => applyTokens(getSavedTokens()), []);

  const dirty = !same(cleanTokens(draft), saved);
  const overridden = Object.keys(cleanTokens(draft)).length;
  const groups = useMemo(() => TOKEN_GROUPS.map(([id, label, hint]) => ({ id, label, hint, tokens: THEME_TOKENS.filter((t) => t.group === id) })), []);

  if (admin === null) return <p className="max-w-5xl mx-auto p-6 text-sm text-gray-dark">Checking access…</p>;
  if (!admin) return <Navigate to="/settings" replace />;

  const change = (key, value) =>
    setDraft((d) => {
      const next = { ...d };
      if (value === undefined || !Number.isFinite(value)) delete next[key];
      else next[key] = value;
      return next;
    });

  const save = async () => {
    setBusy(true);
    try {
      const tokens = await saveAppTheme(draft, authUser?.id);
      setDraft(tokens);
      toast.success("Theme saved for everyone");
    } catch (e) {
      toast.error(`Couldn't save: ${e.message}`);
    }
    setBusy(false);
  };

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-sm" onClick={save} disabled={!dirty || busy}>
        <Check className="w-4 h-4 inline -mt-0.5 mr-1" /> {busy ? "Saving…" : "Save for everyone"}
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDraft(saved)} disabled={!dirty || busy}>
        Discard changes
      </button>
      <button type="button" className="ml-auto text-sm text-gray-dark underline underline-offset-2 hover:text-black disabled:opacity-30 disabled:no-underline" onClick={() => setDraft({})} disabled={!overridden || busy}>
        Reset all to defaults
      </button>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto p-4 pt-6 space-y-4">
      <Link to="/settings#color-theme" className="text-sm text-gray-dark inline-flex items-center gap-1 hover:text-black">
        <ArrowLeft className="w-4 h-4" /> Settings
      </Link>
      <div>
        <h2>Theme studio</h2>
        <p className="text-sm text-gray-dark mt-1">
          Changes show live across the app while you're here. <strong>Save for everyone</strong> applies them to every account; leaving without saving drops them.
          Defaults live in <code className="text-xs">src/theme/tokens.js</code>.
        </p>
      </div>
      <div className="card !p-4">
        {actions}
        <p className="text-xs text-gray-dark mt-2" role="status">
          {dirty ? "Unsaved changes" : "Everything saved"} · {overridden} {overridden === 1 ? "value" : "values"} changed from the defaults
        </p>
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6 lg:items-start space-y-4 lg:space-y-0">
        <div className="space-y-4">
          {groups.map((g) => (
            <section key={g.id} className="card" aria-labelledby={`group-${g.id}`}>
              <h3 id={`group-${g.id}`}>{g.label}</h3>
              <p className="text-xs text-gray-dark mt-1 mb-1">{g.hint}</p>
              <div className="divide-y divide-gray-light">
                {g.tokens.map((t) => (
                  <TokenRow key={t.key} token={t} draft={draft} saved={saved} onChange={change} />
                ))}
              </div>
            </section>
          ))}
          <div className="card !p-4">{actions}</div>
        </div>
        <div className="lg:sticky lg:top-[calc(5rem+env(safe-area-inset-top))]">
          <Preview />
        </div>
      </div>
    </div>
  );
};

export default ThemeStudioPage;

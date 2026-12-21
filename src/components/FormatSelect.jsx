import React from "react";
import { Link } from "react-router-dom";
import { BUILT_IN_FORMATS, findFormat, summarizeFormat } from "../lib/formats";
import { useWorkout } from "../context/WorkoutContext";

/**
 * Dropdown of built-in + custom formats.
 * `allowDefault` adds a "Use exercise default" option (for per-workout overrides);
 * `placeholder` shows while nothing is picked yet (a format must be chosen).
 */
const FormatSelect = ({ value, onChange, allowDefault = false, defaultLabel = "Exercise default", placeholder = null, showSummary = true, showManage = true, id }) => {
  const { customFormats } = useWorkout();
  // A legacy (pre-migration) format id still needs to show as selected
  const legacy = value && String(value).startsWith("legacy:") ? findFormat(value) : null;
  const selected = value ? findFormat(value, customFormats) : null;

  return (
    <div>
      <select id={id} value={value || ""} onChange={(e) => onChange(e.target.value || null)} className="w-full">
        {allowDefault && <option value="">{defaultLabel}</option>}
        {!allowDefault && placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        <optgroup label="Standard formats">
          {BUILT_IN_FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </optgroup>
        {(customFormats.length > 0 || legacy) && (
          <optgroup label="My formats">
            {customFormats.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            {legacy && <option value={legacy.id}>{legacy.name}</option>}
          </optgroup>
        )}
      </select>
      {(showSummary || showManage) && (
        <div className="flex justify-between gap-3 mt-1">
          {showSummary && selected ? (
            <p className="text-xs text-gray-dark leading-snug">{summarizeFormat(selected)}</p>
          ) : (
            <span />
          )}
          {showManage && (
            <Link to="/settings/formats" className="text-xs text-primary whitespace-nowrap hover:underline">
              Custom formats
            </Link>
          )}
        </div>
      )}
    </div>
  );
};

export default FormatSelect;

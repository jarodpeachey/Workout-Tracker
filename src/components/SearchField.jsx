import React, { forwardRef } from "react";
import { Search, X } from "lucide-react";

/**
 * The one search box: a magnifier, the input, and a clear button once there's text
 * (Escape clears too). Every search in the app uses it; pass `trailing` to put
 * something else on the right (a dropdown arrow), and any input props through.
 *
 *   <SearchField value={q} onValueChange={setQ} label="Search exercises" />
 */
const SearchField = forwardRef(function SearchField(
  { value, onValueChange, label, placeholder, trailing, clearable = true, className = "", inputClassName = "", onKeyDown, ...inputProps },
  ref
) {
  const clear = () => onValueChange?.("");
  const showClear = clearable && !trailing && !!value;
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark pointer-events-none" aria-hidden />
      <input
        ref={ref}
        type={inputProps.role === "combobox" ? "text" : "search"}
        value={value}
        onChange={(e) => onValueChange?.(e.target.value)}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (!e.defaultPrevented && e.key === "Escape" && clearable && value) clear();
        }}
        placeholder={placeholder ?? label}
        aria-label={label}
        autoComplete="off"
        className={`w-full pl-9 ${showClear || trailing ? "pr-9" : ""} ${inputClassName}`}
        {...inputProps}
      />
      {showClear && (
        <button type="button" aria-label="Clear search" onClick={clear} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-btn hover:bg-gray-light text-gray-dark">
          <X className="w-4 h-4" />
        </button>
      )}
      {trailing && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-dark pointer-events-none inline-flex">{trailing}</span>}
    </div>
  );
});

export default SearchField;

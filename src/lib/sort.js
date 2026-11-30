// One place for alphabetical ordering across the app.
// Case-insensitive and number-aware ("Set 2" before "Set 10").

export const compareText = (a, b) =>
  String(a ?? "").localeCompare(String(b ?? ""), undefined, { sensitivity: "base", numeric: true });

/** New array sorted A–Z by name (or by `getName(item)`). */
export const byName = (list, getName = (x) => x?.name) =>
  [...(list || [])].sort((a, b) => compareText(getName(a), getName(b)));

/** Sort plain strings A–Z, keeping any `last` values (e.g. "Other") at the end. */
export const alphabetize = (strings, { last = [] } = {}) =>
  [...strings].sort((a, b) => (last.includes(a) - last.includes(b)) || compareText(a, b));

import React, { createContext, useContext, useLayoutEffect, useRef, useState } from "react";

/**
 * A Settings card that hides itself when it doesn't match the settings search.
 * It matches on its title, description, extra keywords (synonyms people might
 * type, e.g. "dark mode" for Appearance) and all of its own text: labels,
 * options and help copy.
 */
export const SettingsSearchContext = createContext({ query: "", report: () => {} });

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();

/** Every word of the query appears somewhere in the text (any order). */
export const matchesQuery = (text, query) => {
  const hay = ` ${norm(text)} `;
  return norm(query)
    .split(" ")
    .filter(Boolean)
    .every((w) => hay.includes(w));
};

const SettingsSection = ({ id, title, icon = null, description, keywords = "", children }) => {
  const { query, report } = useContext(SettingsSearchContext);
  const ref = useRef(null);
  const [match, setMatch] = useState(true);

  useLayoutEffect(() => {
    const m = !query || matchesQuery(`${title} ${description || ""} ${keywords} ${ref.current?.textContent || ""}`, query);
    setMatch(m);
    report(id, m);
  });

  return (
    <section ref={ref} id={id} hidden={!match} className="card scroll-mt-24" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className={`mb-1 ${icon ? "flex items-center gap-2" : ""}`}>
        {icon}
        {title}
      </h3>
      {description && <p className="text-sm text-gray-dark mb-4">{description}</p>}
      {children}
    </section>
  );
};

export default SettingsSection;

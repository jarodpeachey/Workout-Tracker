import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import Collapse from "./motion/Collapse";

/**
 * A Settings card that hides itself when it doesn't match the settings search.
 * It matches on its title, description, extra keywords (synonyms people might
 * type, e.g. "dark mode" for Appearance) and all of its own text: labels,
 * options and help copy.
 *
 * Each one folds: only its title shows until it is opened, so a tab lists all
 * its settings at a glance (collapsible={false}: always open, no arrow). A link to it (#id, /settings/formats) opens it, and
 * while searching every match opens. Closed content stays mounted (hidden), so
 * search still sees its text and unsaved edits survive folding.
 */
export const SettingsSearchContext = createContext({
  query: "",
  report: () => {},
});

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

const SettingsSection = ({
  id,
  title,
  icon = null,
  description,
  keywords = "",
  collapsible = true,
  children,
}) => {
  const { query, report } = useContext(SettingsSearchContext);
  const ref = useRef(null);
  const [match, setMatch] = useState(true);
  const location = useLocation();
  const target = location.pathname.endsWith("/formats")
    ? "formats"
    : location.hash.slice(1);
  const [open, setOpen] = useState(target === id);
  const [searchOpen, setSearchOpen] = useState(true);
  useEffect(() => {
    if (target === id) setOpen(true);
  }, [target, id]);
  useEffect(() => setSearchOpen(true), [query]);
  const shown = !collapsible || (query ? searchOpen : open);
  const toggle = () => (query ? setSearchOpen((o) => !o) : setOpen((o) => !o));

  useLayoutEffect(() => {
    const m =
      !query ||
      matchesQuery(
        `${title} ${description || ""} ${keywords} ${ref.current?.textContent || ""}`,
        query,
      );
    setMatch(m);
    report(id, m);
  });

  return (
    <section
      ref={ref}
      id={id}
      hidden={!match}
      className="card !py-3.5 scroll-mt-24"
      aria-labelledby={`${id}-title`}
    >
      {!collapsible ? (
        <>
          <h3
            id={`${id}-title`}
            className={icon ? "flex items-center gap-2" : ""}
          >
            {icon}
            {title}
          </h3>
          <div id={`${id}-body`} className="pt-2">
            {description && (
              <p className="text-sm text-gray-dark mb-4">{description}</p>
            )}
            {children}
          </div>
        </>
      ) : (
        <>
          <h3 id={`${id}-title`} className="-m-1">
            <button
              type="button"
              onClick={toggle}
              aria-expanded={shown}
              aria-controls={`${id}-body`}
              className="w-full flex items-center gap-2 p-1 text-left rounded-btn"
            >
              {icon}
              <span className="flex-1">{title}</span>
              <ChevronDown
                className={`w-5 h-5 shrink-0 text-gray-dark transition-transform duration-200 ${shown ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
          </h3>
          <Collapse open={shown} keepMounted>
            <div id={`${id}-body`} className="pt-2">
              {description && (
                <p className="text-sm text-gray-dark mb-4">{description}</p>
              )}
              {children}
            </div>
          </Collapse>
        </>
      )}
    </section>
  );
};

export default SettingsSection;

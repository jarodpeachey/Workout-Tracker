import { useEffect } from "react";

/**
 * Per-page <title>, description and robots for the public pages. index.html
 * holds the defaults (and the Open Graph tags link previews read, since
 * previewers don't run JavaScript); this only changes what search engines and
 * the browser tab see once the page renders. Restores the previous values on
 * unmount.
 */
export const SITE_NAME = "Project 1,000";

const meta = (name) => {
  let el = document.head.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  return el;
};

export const usePageMeta = ({ title, description, noindex = false } = {}) => {
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const prevTitle = document.title;
    const desc = meta("description");
    const robots = meta("robots");
    const prevDesc = desc.getAttribute("content");
    const prevRobots = robots.getAttribute("content");
    // Canonical follows the route (index.html ships "<site>/" for every path)
    const canon = document.head.querySelector('link[rel="canonical"]');
    const prevCanon = canon?.getAttribute("href");
    if (canon && /^https?:/.test(prevCanon || "")) canon.setAttribute("href", new URL(window.location.pathname, prevCanon).href);

    if (title) document.title = title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
    if (description) desc.setAttribute("content", description);
    robots.setAttribute("content", noindex ? "noindex, follow" : "index, follow");

    return () => {
      document.title = prevTitle;
      if (prevDesc != null) desc.setAttribute("content", prevDesc);
      if (prevRobots != null) robots.setAttribute("content", prevRobots);
      else robots.remove();
      if (canon && prevCanon != null) canon.setAttribute("href", prevCanon);
    };
  }, [title, description, noindex]);
};
